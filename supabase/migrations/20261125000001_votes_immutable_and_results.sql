-- Furwards: immutable votes, admin-only live results, post-completion publication.
--
-- Applies on top of 20261125000000_initial_schema.sql.
--
-- * cast_vote() becomes insert-only: the first vote wins, a duplicate
--   attempt raises 23505 instead of silently replacing the nominee.
-- * Locks the season row (FOR SHARE) while validating, so an admin cannot
--   close the season concurrently between the check and the vote insert.
-- * Rejects inactive categories and unapproved nominees with 22023.
-- * Live aggregates move behind admin_vote_results() (admin-checked).
-- * Public aggregates are exposed via public_vote_results only after
--   completion + publication, with security_barrier to prevent predicate
--   leaks through the view.

-- -----------------------------------------------------------------------------
-- cast_vote: immutable, one-vote-per-category
-- -----------------------------------------------------------------------------

create or replace function public.cast_vote(
  p_season_id uuid,
  p_category_id uuid,
  p_nominee_id uuid
)
returns public.votes
language plpgsql
security definer
set search_path = public
as $$
declare
  v_season public.seasons;
  v_vote public.votes;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  select * into v_season
  from public.seasons
  where id = p_season_id
  for share;

  if not found then
    raise exception 'Season not found' using errcode = 'P0002';
  end if;

  if v_season.status <> 'voting' then
    raise exception 'Voting is not open' using errcode = '55000';
  end if;

  if v_season.voting_starts_at is not null and now() < v_season.voting_starts_at then
    raise exception 'Voting has not started' using errcode = '55000';
  end if;

  if v_season.voting_ends_at is not null and now() >= v_season.voting_ends_at then
    raise exception 'Voting has ended' using errcode = '55000';
  end if;

  if not exists (
    select 1
    from public.categories c
    where c.id = p_category_id
      and c.season_id = p_season_id
      and c.is_active = true
  ) then
    raise exception 'Category is not active in this season' using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.nominees n
    where n.id = p_nominee_id
      and n.season_id = p_season_id
      and n.category_id = p_category_id
      and n.is_approved = true
  ) then
    raise exception 'Nominee is not available in this category' using errcode = '22023';
  end if;

  insert into public.votes(season_id, category_id, nominee_id, voter_id)
  values (p_season_id, p_category_id, p_nominee_id, auth.uid())
  on conflict (season_id, category_id, voter_id) do nothing
  returning * into v_vote;

  if v_vote.id is null then
    raise exception 'You have already voted in this category' using errcode = '23505';
  end if;

  return v_vote;
end;
$$;

revoke all on function public.cast_vote(uuid, uuid, uuid) from public;
revoke all on function public.cast_vote(uuid, uuid, uuid) from anon;
grant execute on function public.cast_vote(uuid, uuid, uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- admin_vote_results: live aggregates behind an admin check
-- -----------------------------------------------------------------------------

create or replace function public.admin_vote_results(p_season_id uuid default null)
returns table (
  season_id uuid,
  category_id uuid,
  nominee_id uuid,
  vote_count bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  return query
  select v.season_id, v.category_id, v.nominee_id, count(*)::bigint
  from public.votes v
  where p_season_id is null or v.season_id = p_season_id
  group by v.season_id, v.category_id, v.nominee_id
  order by v.season_id, v.category_id, count(*) desc;
end;
$$;

revoke all on function public.admin_vote_results(uuid) from public;
revoke all on function public.admin_vote_results(uuid) from anon;
grant execute on function public.admin_vote_results(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- public_vote_results: aggregated results, only after completion + publication
-- -----------------------------------------------------------------------------

create or replace view public.public_vote_results
with (security_barrier = true) as
select
  v.season_id,
  v.category_id,
  v.nominee_id,
  count(*)::bigint as vote_count
from public.votes v
join public.seasons s on s.id = v.season_id
where s.status in ('completed', 'archived')
  and s.results_published_at is not null
group by v.season_id, v.category_id, v.nominee_id;

revoke all on public.public_vote_results from public;
grant select on public.public_vote_results to anon, authenticated;