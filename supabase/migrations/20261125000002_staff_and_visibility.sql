-- Furwards: single-role staff model + public visibility restrictions.
--
-- Applies on top of 20261125000001_votes_immutable_and_results.sql.
--
-- * is_staff() delegates to is_admin(): the enum value 'moderator' stays
--   for migration compatibility but no longer grants any privileges.
-- * is_admin() is executable by anon (returns false without auth.uid()),
--   so storage/RLS policies that call it work for anonymous viewers.
-- * Public sees only active categories and approved nominees in active
--   categories.
-- * Adds an index for reading own votes (used by "my votes" UI).

-- -----------------------------------------------------------------------------
-- Role model: staff == admin
-- -----------------------------------------------------------------------------

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin();
$$;

grant execute on function public.is_admin() to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Read-own-votes index
-- -----------------------------------------------------------------------------

create index if not exists votes_voter_idx on public.votes(voter_id);

-- -----------------------------------------------------------------------------
-- Visibility: only active categories are public
-- -----------------------------------------------------------------------------

drop policy if exists "Public read categories of visible seasons" on public.categories;
create policy "Public read categories of visible seasons"
on public.categories for select
using (
  is_active = true
  and exists (
    select 1
    from public.seasons s
    where s.id = categories.season_id
      and s.status <> 'draft'
  )
);

-- -----------------------------------------------------------------------------
-- Visibility: only approved nominees in active categories are public
-- -----------------------------------------------------------------------------

drop policy if exists "Public read approved nominees" on public.nominees;
create policy "Public read approved nominees"
on public.nominees for select
using (
  is_approved = true
  and exists (
    select 1
    from public.seasons s
    where s.id = nominees.season_id
      and s.status <> 'draft'
  )
  and exists (
    select 1
    from public.categories c
    where c.id = nominees.category_id
      and c.is_active = true
  )
);