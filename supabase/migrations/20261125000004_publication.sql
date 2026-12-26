-- Furwards: admin-triggered publication of season results.
--
-- Applies on top of 20261125000003_delete_protection.sql.
--
-- Transitions a season into 'completed' and stamps results_published_at
-- (idempotent: coalesce keeps the first timestamp). Once published,
-- public_vote_results starts returning aggregates for this season.

create or replace function public.publish_season_results(p_season_id uuid)
returns public.seasons
language plpgsql
security definer
set search_path = public
as $$
declare
  v_season public.seasons;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  update public.seasons
  set status = 'completed',
      results_published_at = coalesce(results_published_at, now()),
      updated_at = now()
  where id = p_season_id
    and status in ('voting', 'completed')
  returning * into v_season;

  if not found then
    raise exception 'Season not found or cannot be published'
      using errcode = 'P0002';
  end if;

  return v_season;
end;
$$;

revoke all on function public.publish_season_results(uuid) from public;
revoke all on function public.publish_season_results(uuid) from anon;
grant execute on function public.publish_season_results(uuid) to authenticated;