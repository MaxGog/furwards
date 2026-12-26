-- =============================================================================
-- Furwards: admin RPCs
-- =============================================================================
-- Apply after: 20261226000000_venue_and_banner.sql
--
-- Motivation
-- ----------
-- Admin panel needs to create/update seasons, categories, nominees, fursonas.
-- Previously these were direct INSERT/UPDATE via PostgREST — worked because
-- "Staff manage *" RLS allows admin full access, but did NOT write to
-- admin_audit_log and had no server-side validation.
--
-- Design
-- ------
-- * Every write goes through admin_* RPC:
--   - checks auth.uid() and public.is_admin() — raises 42501 otherwise
--   - validates inputs — raises 22023 for business-rule violations
--   - writes a row to admin_audit_log
--   - returns the created/updated row
-- * Every RPC is revoked from public/anon, granted to authenticated only.
-- * Reads (admin_list_seasons, admin_get_season, admin_list_fursonas) check
--   is_admin() and return data bypassing RLS via security definer.
-- * publish_season_results is redefined to add audit logging (it was
--   admin-only already but missed the audit row).
-- * admin_update_season requires voting_ends_at when status = 'voting' —
--   otherwise voting never closes (cast_vote only checks `now() >= ends_at`
--   when non-null).
-- * admin_add_nominee sets is_approved = false — admin must explicitly
--   approve via admin_set_nominee_approved.
--
-- Rollback
-- --------
--   drop function if exists public.admin_list_seasons();
--   drop function if exists public.admin_get_season(uuid);
--   drop function if exists public.admin_list_fursonas(text);
--   drop function if exists public.admin_create_season(integer, text, text, text, public.season_status);
--   drop function if exists public.admin_update_season(uuid, text, text, public.season_status, timestamptz, timestamptz, public.venue_kind, text, text, text, text, text, timestamptz, timestamptz);
--   drop function if exists public.admin_create_category(uuid, text, text, text, text, text, integer);
--   drop function if exists public.admin_update_category(uuid, text, text, text, text, integer, boolean);
--   drop function if exists public.admin_add_nominee(uuid, uuid, uuid, integer, text);
--   drop function if exists public.admin_set_nominee_approved(uuid, boolean);
--   drop function if exists public.admin_delete_nominee(uuid);
--   drop function if exists public.admin_create_fursona(text, text, text, text, text, text, text, text);
--   drop function if exists public.admin_update_fursona(uuid, text, text, text, text, text, text, text);
--   -- publish_season_results: restore previous definition from
--   -- 20261125000004_publication.sql (без audit insert).

-- -----------------------------------------------------------------------------
-- READ: admin_list_seasons — all seasons including draft/archived
-- -----------------------------------------------------------------------------

create or replace function public.admin_list_seasons()
returns table (
  id uuid,
  year integer,
  title text,
  slug text,
  description text,
  status public.season_status,
  voting_starts_at timestamptz,
  voting_ends_at timestamptz,
  results_published_at timestamptz,
  categories_count bigint,
  nominees_count bigint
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
  select
    s.id, s.year, s.title, s.slug, s.description, s.status,
    s.voting_starts_at, s.voting_ends_at, s.results_published_at,
    (select count(*) from public.categories c where c.season_id = s.id),
    (select count(*) from public.nominees n where n.season_id = s.id)
  from public.seasons s
  order by s.year desc;
end;
$$;

revoke all on function public.admin_list_seasons() from public, anon;
grant execute on function public.admin_list_seasons() to authenticated;

-- -----------------------------------------------------------------------------
-- READ: admin_get_season — full nested JSON (season + categories + nominees + fursonas)
-- -----------------------------------------------------------------------------

create or replace function public.admin_get_season(p_season_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'id', s.id,
    'year', s.year,
    'title', s.title,
    'slug', s.slug,
    'description', s.description,
    'status', s.status,
    'voting_starts_at', s.voting_starts_at,
    'voting_ends_at', s.voting_ends_at,
    'results_published_at', s.results_published_at,
    'venue_kind', s.venue_kind,
    'venue_name', s.venue_name,
    'venue_address', s.venue_address,
    'venue_city', s.venue_city,
    'venue_country_code', s.venue_country_code,
    'venue_url', s.venue_url,
    'ceremony_starts_at', s.ceremony_starts_at,
    'ceremony_ends_at', s.ceremony_ends_at,
    'categories', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', c.id,
          'title', c.title,
          'slug', c.slug,
          'description', c.description,
          'icon', c.icon,
          'banner_url', c.banner_url,
          'sort_order', c.sort_order,
          'is_active', c.is_active,
          'nominees', coalesce((
            select jsonb_agg(
              jsonb_build_object(
                'id', n.id,
                'sort_order', n.sort_order,
                'is_approved', n.is_approved,
                'nomination_note', n.nomination_note,
                'fursona', jsonb_build_object(
                  'id', f.id,
                  'slug', f.slug,
                  'display_name', f.display_name,
                  'owner_name', f.owner_name,
                  'short_bio', f.short_bio,
                  'avatar_url', f.avatar_url
                )
              ) order by n.sort_order, n.created_at
            )
            from public.nominees n
            join public.fursonas f on f.id = n.fursona_id
            where n.category_id = c.id
          ), '[]'::jsonb)
        ) order by c.sort_order, c.created_at
      )
      from public.categories c
      where c.season_id = s.id
    ), '[]'::jsonb)
  )
  into v_result
  from public.seasons s
  where s.id = p_season_id;

  if v_result is null then
    raise exception 'Season not found' using errcode = 'P0002';
  end if;

  return v_result;
end;
$$;

revoke all on function public.admin_get_season(uuid) from public, anon;
grant execute on function public.admin_get_season(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- READ: admin_list_fursonas — autocomplete for nominee picker
-- -----------------------------------------------------------------------------

create or replace function public.admin_list_fursonas(p_search text default null)
returns setof public.fursonas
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
  select * from public.fursonas f
  where p_search is null
     or f.display_name ilike '%' || p_search || '%'
     or f.slug ilike '%' || p_search || '%'
     or f.owner_name ilike '%' || p_search || '%'
  order by f.display_name;
end;
$$;

revoke all on function public.admin_list_fursonas(text) from public, anon;
grant execute on function public.admin_list_fursonas(text) to authenticated;

-- -----------------------------------------------------------------------------
-- WRITE: admin_create_season
-- -----------------------------------------------------------------------------

create or replace function public.admin_create_season(
  p_year integer,
  p_title text,
  p_slug text,
  p_description text default null,
  p_status public.season_status default 'draft'
)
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

  insert into public.seasons (year, title, slug, description, status)
  values (p_year, p_title, p_slug, p_description, p_status)
  returning * into v_season;

  insert into public.admin_audit_log (actor_id, action, entity_type, entity_id, payload)
  values (
    auth.uid(),
    'season.create',
    'season',
    v_season.id,
    jsonb_build_object(
      'year', v_season.year,
      'slug', v_season.slug,
      'status', v_season.status
    )
  );

  return v_season;
end;
$$;

revoke all on function public.admin_create_season(integer, text, text, text, public.season_status) from public, anon;
grant execute on function public.admin_create_season(integer, text, text, text, public.season_status) to authenticated;

-- -----------------------------------------------------------------------------
-- WRITE: admin_update_season — full update (caller sends complete state)
-- -----------------------------------------------------------------------------

create or replace function public.admin_update_season(
  p_season_id uuid,
  p_title text,
  p_description text,
  p_status public.season_status,
  p_voting_starts_at timestamptz,
  p_voting_ends_at timestamptz,
  p_venue_kind public.venue_kind,
  p_venue_name text,
  p_venue_address text,
  p_venue_city text,
  p_venue_country_code text,
  p_venue_url text,
  p_ceremony_starts_at timestamptz,
  p_ceremony_ends_at timestamptz
)
returns public.seasons
language plpgsql
security definer
set search_path = public
as $$
declare
  v_season public.seasons;
  v_old public.seasons;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  select * into v_old from public.seasons where id = p_season_id for update;
  if not found then
    raise exception 'Season not found' using errcode = 'P0002';
  end if;

  if p_status = 'voting' and p_voting_ends_at is null then
    raise exception 'voting_ends_at is required when status = voting' using errcode = '22023';
  end if;

  update public.seasons
  set title = p_title,
      description = p_description,
      status = p_status,
      voting_starts_at = p_voting_starts_at,
      voting_ends_at = p_voting_ends_at,
      venue_kind = p_venue_kind,
      venue_name = p_venue_name,
      venue_address = p_venue_address,
      venue_city = p_venue_city,
      venue_country_code = p_venue_country_code,
      venue_url = p_venue_url,
      ceremony_starts_at = p_ceremony_starts_at,
      ceremony_ends_at = p_ceremony_ends_at
  where id = p_season_id
  returning * into v_season;

  insert into public.admin_audit_log (actor_id, action, entity_type, entity_id, payload)
  values (
    auth.uid(),
    'season.update',
    'season',
    v_season.id,
    jsonb_build_object(
      'old_status', v_old.status,
      'new_status', v_season.status,
      'title_changed', v_old.title is distinct from v_season.title
    )
  );

  return v_season;
end;
$$;

revoke all on function public.admin_update_season(
  uuid, text, text, public.season_status, timestamptz, timestamptz,
  public.venue_kind, text, text, text, text, text, timestamptz, timestamptz
) from public, anon;

grant execute on function public.admin_update_season(
  uuid, text, text, public.season_status, timestamptz, timestamptz,
  public.venue_kind, text, text, text, text, text, timestamptz, timestamptz
) to authenticated;

-- -----------------------------------------------------------------------------
-- WRITE: admin_create_category
-- -----------------------------------------------------------------------------

create or replace function public.admin_create_category(
  p_season_id uuid,
  p_title text,
  p_slug text,
  p_description text default null,
  p_icon text default null,
  p_banner_url text default null,
  p_sort_order integer default 0
)
returns public.categories
language plpgsql
security definer
set search_path = public
as $$
declare
  v_category public.categories;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  if not exists (select 1 from public.seasons where id = p_season_id) then
    raise exception 'Season not found' using errcode = 'P0002';
  end if;

  insert into public.categories (season_id, title, slug, description, icon, banner_url, sort_order)
  values (p_season_id, p_title, p_slug, p_description, p_icon, p_banner_url, p_sort_order)
  returning * into v_category;

  insert into public.admin_audit_log (actor_id, action, entity_type, entity_id, payload)
  values (
    auth.uid(),
    'category.create',
    'category',
    v_category.id,
    jsonb_build_object(
      'season_id', v_category.season_id,
      'slug', v_category.slug,
      'is_active', v_category.is_active
    )
  );

  return v_category;
end;
$$;

revoke all on function public.admin_create_category(uuid, text, text, text, text, text, integer) from public, anon;
grant execute on function public.admin_create_category(uuid, text, text, text, text, text, integer) to authenticated;

-- -----------------------------------------------------------------------------
-- WRITE: admin_update_category
-- -----------------------------------------------------------------------------

create or replace function public.admin_update_category(
  p_category_id uuid,
  p_title text,
  p_description text,
  p_icon text,
  p_banner_url text,
  p_sort_order integer,
  p_is_active boolean
)
returns public.categories
language plpgsql
security definer
set search_path = public
as $$
declare
  v_category public.categories;
  v_old public.categories;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  select * into v_old from public.categories where id = p_category_id for update;
  if not found then
    raise exception 'Category not found' using errcode = 'P0002';
  end if;

  update public.categories
  set title = p_title,
      description = p_description,
      icon = p_icon,
      banner_url = p_banner_url,
      sort_order = p_sort_order,
      is_active = p_is_active
  where id = p_category_id
  returning * into v_category;

  insert into public.admin_audit_log (actor_id, action, entity_type, entity_id, payload)
  values (
    auth.uid(),
    'category.update',
    'category',
    v_category.id,
    jsonb_build_object(
      'is_active_changed', v_old.is_active is distinct from v_category.is_active,
      'is_active', v_category.is_active
    )
  );

  return v_category;
end;
$$;

revoke all on function public.admin_update_category(uuid, text, text, text, text, integer, boolean) from public, anon;
grant execute on function public.admin_update_category(uuid, text, text, text, text, integer, boolean) to authenticated;

-- -----------------------------------------------------------------------------
-- WRITE: admin_add_nominee — creates with is_approved = false
-- -----------------------------------------------------------------------------

create or replace function public.admin_add_nominee(
  p_season_id uuid,
  p_category_id uuid,
  p_fursona_id uuid,
  p_sort_order integer default 0,
  p_nomination_note text default null
)
returns public.nominees
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nominee public.nominees;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.categories
    where id = p_category_id and season_id = p_season_id
  ) then
    raise exception 'Category does not belong to this season' using errcode = '22023';
  end if;

  if not exists (select 1 from public.fursonas where id = p_fursona_id) then
    raise exception 'Fursona not found' using errcode = 'P0002';
  end if;

  insert into public.nominees (season_id, category_id, fursona_id, sort_order, nomination_note, is_approved)
  values (p_season_id, p_category_id, p_fursona_id, p_sort_order, p_nomination_note, false)
  returning * into v_nominee;

  insert into public.admin_audit_log (actor_id, action, entity_type, entity_id, payload)
  values (
    auth.uid(),
    'nominee.create',
    'nominee',
    v_nominee.id,
    jsonb_build_object(
      'season_id', v_nominee.season_id,
      'category_id', v_nominee.category_id,
      'fursona_id', v_nominee.fursona_id
    )
  );

  return v_nominee;
end;
$$;

revoke all on function public.admin_add_nominee(uuid, uuid, uuid, integer, text) from public, anon;
grant execute on function public.admin_add_nominee(uuid, uuid, uuid, integer, text) to authenticated;

-- -----------------------------------------------------------------------------
-- WRITE: admin_set_nominee_approved
-- -----------------------------------------------------------------------------

create or replace function public.admin_set_nominee_approved(
  p_nominee_id uuid,
  p_approved boolean
)
returns public.nominees
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nominee public.nominees;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  update public.nominees
  set is_approved = p_approved
  where id = p_nominee_id
  returning * into v_nominee;

  if not found then
    raise exception 'Nominee not found' using errcode = 'P0002';
  end if;

  insert into public.admin_audit_log (actor_id, action, entity_type, entity_id, payload)
  values (
    auth.uid(),
    case when p_approved then 'nominee.approve' else 'nominee.unapprove' end,
    'nominee',
    v_nominee.id,
    jsonb_build_object('is_approved', v_nominee.is_approved)
  );

  return v_nominee;
end;
$$;

revoke all on function public.admin_set_nominee_approved(uuid, boolean) from public, anon;
grant execute on function public.admin_set_nominee_approved(uuid, boolean) to authenticated;

-- -----------------------------------------------------------------------------
-- WRITE: admin_delete_nominee — blocked by prevent_delete_with_votes if votes exist
-- -----------------------------------------------------------------------------

create or replace function public.admin_delete_nominee(p_nominee_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  delete from public.nominees where id = p_nominee_id;

  if not found then
    raise exception 'Nominee not found' using errcode = 'P0002';
  end if;

  insert into public.admin_audit_log (actor_id, action, entity_type, entity_id, payload)
  values (
    auth.uid(),
    'nominee.delete',
    'nominee',
    p_nominee_id,
    jsonb_build_object('deleted', true)
  );
end;
$$;

revoke all on function public.admin_delete_nominee(uuid) from public, anon;
grant execute on function public.admin_delete_nominee(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- WRITE: admin_create_fursona
-- -----------------------------------------------------------------------------

create or replace function public.admin_create_fursona(
  p_slug text,
  p_display_name text,
  p_owner_name text default null,
  p_short_bio text default null,
  p_full_bio text default null,
  p_avatar_url text default null,
  p_banner_url text default null,
  p_profile_url text default null
)
returns public.fursonas
language plpgsql
security definer
set search_path = public
as $$
declare
  v_fursona public.fursonas;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  insert into public.fursonas (slug, display_name, owner_name, short_bio, full_bio, avatar_url, banner_url, profile_url)
  values (p_slug, p_display_name, p_owner_name, p_short_bio, p_full_bio, p_avatar_url, p_banner_url, p_profile_url)
  returning * into v_fursona;

  insert into public.admin_audit_log (actor_id, action, entity_type, entity_id, payload)
  values (
    auth.uid(),
    'fursona.create',
    'fursona',
    v_fursona.id,
    jsonb_build_object('slug', v_fursona.slug, 'display_name', v_fursona.display_name)
  );

  return v_fursona;
end;
$$;

revoke all on function public.admin_create_fursona(text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.admin_create_fursona(text, text, text, text, text, text, text, text) to authenticated;

-- -----------------------------------------------------------------------------
-- WRITE: admin_update_fursona
-- -----------------------------------------------------------------------------

create or replace function public.admin_update_fursona(
  p_fursona_id uuid,
  p_display_name text,
  p_owner_name text,
  p_short_bio text,
  p_full_bio text,
  p_avatar_url text,
  p_banner_url text,
  p_profile_url text
)
returns public.fursonas
language plpgsql
security definer
set search_path = public
as $$
declare
  v_fursona public.fursonas;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  update public.fursonas
  set display_name = p_display_name,
      owner_name = p_owner_name,
      short_bio = p_short_bio,
      full_bio = p_full_bio,
      avatar_url = p_avatar_url,
      banner_url = p_banner_url,
      profile_url = p_profile_url
  where id = p_fursona_id
  returning * into v_fursona;

  if not found then
    raise exception 'Fursona not found' using errcode = 'P0002';
  end if;

  insert into public.admin_audit_log (actor_id, action, entity_type, entity_id, payload)
  values (
    auth.uid(),
    'fursona.update',
    'fursona',
    v_fursona.id,
    jsonb_build_object('slug', v_fursona.slug)
  );

  return v_fursona;
end;
$$;

revoke all on function public.admin_update_fursona(uuid, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.admin_update_fursona(uuid, text, text, text, text, text, text, text) to authenticated;

-- -----------------------------------------------------------------------------
-- WRITE: publish_season_results — redefined to add audit logging
-- -----------------------------------------------------------------------------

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

  insert into public.admin_audit_log (actor_id, action, entity_type, entity_id, payload)
  values (
    auth.uid(),
    'season.publish',
    'season',
    v_season.id,
    jsonb_build_object('results_published_at', v_season.results_published_at)
  );

  return v_season;
end;
$$;

revoke all on function public.publish_season_results(uuid) from public, anon;
grant execute on function public.publish_season_results(uuid) to authenticated;