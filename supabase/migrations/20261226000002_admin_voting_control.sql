-- =============================================================================
-- Furwards: admin voting control + fursona participation
-- =============================================================================
-- Apply after: 20261226000001_admin_rpc.sql
--
-- Adds:
--   * admin_open_voting         — start voting window, auto-close others
--   * admin_close_voting        — voting → completed
--   * admin_archive_season      — voting/completed → archived
--   * admin_unpublish_results   — reset results_published_at (mistake escape)
--   * admin_get_fursona_participation — nominations across seasons for one fursona
--
-- Rationale:
--   * Only one season should be in 'voting' at a time — public site picks the
--     latest via getActiveSeason(), cast_vote checks the season row. Opening
--     voting on a new season auto-closes the currently-voting one and logs
--     both actions to admin_audit_log.
--   * close_voting does NOT publish — publish_season_results stays a separate
--     decision. That way "close" and "publish" are two distinct events in
--     admin_audit_log.
--   * archive_season only from voting/completed. From voting it implicitly
--     closes voting (status jump). Results stay visible if already published.
--   * unpublish_results is the escape hatch for mistakes: resets
--     results_published_at so public_vote_results stops returning rows.
--   * participation query is a join — no new tables, no data migration.

-- -----------------------------------------------------------------------------
-- admin_open_voting
-- -----------------------------------------------------------------------------

create or replace function public.admin_open_voting(
  p_season_id uuid,
  p_duration_days integer default 7
)
returns public.seasons
language plpgsql
security definer
set search_path = public
as $$
declare
  v_season public.seasons;
  v_other public.seasons;
  v_closed uuid[] := array[]::uuid[];
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  if p_duration_days is null or p_duration_days <= 0 or p_duration_days > 365 then
    raise exception 'duration_days must be between 1 and 365' using errcode = '22023';
  end if;

  select * into v_season from public.seasons where id = p_season_id for update;
  if not found then
    raise exception 'Season not found' using errcode = 'P0002';
  end if;

  -- auto-close any other season in 'voting'
  for v_other in
    select * from public.seasons
    where status = 'voting' and id <> p_season_id
    for update
  loop
    update public.seasons
    set status = 'completed'
    where id = v_other.id;

    insert into public.admin_audit_log (actor_id, action, entity_type, entity_id, payload)
    values (
      auth.uid(),
      'season.auto_closed',
      'season',
      v_other.id,
      jsonb_build_object(
        'reason', 'opening another season for voting',
        'opened_season_id', p_season_id,
        'previous_status', 'voting',
        'new_status', 'completed'
      )
    );

    v_closed := array_append(v_closed, v_other.id);
  end loop;

  update public.seasons
  set status = 'voting',
      voting_starts_at = now(),
      voting_ends_at = now() + make_interval(days => p_duration_days),
      results_published_at = null
  where id = p_season_id
  returning * into v_season;

  insert into public.admin_audit_log (actor_id, action, entity_type, entity_id, payload)
  values (
    auth.uid(),
    'season.open_voting',
    'season',
    v_season.id,
    jsonb_build_object(
      'duration_days', p_duration_days,
      'voting_starts_at', v_season.voting_starts_at,
      'voting_ends_at', v_season.voting_ends_at,
      'auto_closed', v_closed
    )
  );

  return v_season;
end;
$$;

revoke all on function public.admin_open_voting(uuid, integer) from public, anon;
grant execute on function public.admin_open_voting(uuid, integer) to authenticated;

-- -----------------------------------------------------------------------------
-- admin_close_voting
-- -----------------------------------------------------------------------------

create or replace function public.admin_close_voting(p_season_id uuid)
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

  select * into v_season from public.seasons where id = p_season_id for update;
  if not found then
    raise exception 'Season not found' using errcode = 'P0002';
  end if;

  if v_season.status <> 'voting' then
    raise exception 'Only a voting season can be closed' using errcode = '22023';
  end if;

  update public.seasons
  set status = 'completed'
  where id = p_season_id
  returning * into v_season;

  insert into public.admin_audit_log (actor_id, action, entity_type, entity_id, payload)
  values (
    auth.uid(),
    'season.close_voting',
    'season',
    v_season.id,
    jsonb_build_object('previous_status', 'voting', 'new_status', 'completed')
  );

  return v_season;
end;
$$;

revoke all on function public.admin_close_voting(uuid) from public, anon;
grant execute on function public.admin_close_voting(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- admin_archive_season
-- -----------------------------------------------------------------------------

create or replace function public.admin_archive_season(p_season_id uuid)
returns public.seasons
language plpgsql
security definer
set search_path = public
as $$
declare
  v_season public.seasons;
  v_prev public.season_status;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  select * into v_season from public.seasons where id = p_season_id for update;
  if not found then
    raise exception 'Season not found' using errcode = 'P0002';
  end if;

  v_prev := v_season.status;

  if v_prev not in ('voting', 'completed') then
    raise exception 'Only a voting or completed season can be archived' using errcode = '22023';
  end if;

  update public.seasons
  set status = 'archived'
  where id = p_season_id
  returning * into v_season;

  insert into public.admin_audit_log (actor_id, action, entity_type, entity_id, payload)
  values (
    auth.uid(),
    'season.archive',
    'season',
    v_season.id,
    jsonb_build_object('previous_status', v_prev, 'new_status', 'archived')
  );

  return v_season;
end;
$$;

revoke all on function public.admin_archive_season(uuid) from public, anon;
grant execute on function public.admin_archive_season(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- admin_unpublish_results
-- -----------------------------------------------------------------------------

create or replace function public.admin_unpublish_results(p_season_id uuid)
returns public.seasons
language plpgsql
security definer
set search_path = public
as $$
declare
  v_season public.seasons;
  v_prev_published timestamptz;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  select * into v_season from public.seasons where id = p_season_id for update;
  if not found then
    raise exception 'Season not found' using errcode = 'P0002';
  end if;

  if v_season.results_published_at is null then
    raise exception 'Results are not published' using errcode = '22023';
  end if;

  v_prev_published := v_season.results_published_at;

  update public.seasons
  set results_published_at = null
  where id = p_season_id
  returning * into v_season;

  insert into public.admin_audit_log (actor_id, action, entity_type, entity_id, payload)
  values (
    auth.uid(),
    'season.unpublish',
    'season',
    v_season.id,
    jsonb_build_object('previous_published_at', v_prev_published)
  );

  return v_season;
end;
$$;

revoke all on function public.admin_unpublish_results(uuid) from public, anon;
grant execute on function public.admin_unpublish_results(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- admin_get_fursona_participation
-- -----------------------------------------------------------------------------

create or replace function public.admin_get_fursona_participation(p_fursona_id uuid)
returns table (
  season_id uuid,
  season_year integer,
  season_title text,
  season_status public.season_status,
  season_results_published_at timestamptz,
  category_id uuid,
  category_title text,
  category_is_active boolean,
  nominee_id uuid,
  is_approved boolean,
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
  select
    s.id, s.year, s.title, s.status, s.results_published_at,
    c.id, c.title, c.is_active,
    n.id, n.is_approved,
    (select count(*) from public.votes v where v.nominee_id = n.id)::bigint
  from public.nominees n
  join public.categories c on c.id = n.category_id
  join public.seasons s on s.id = n.season_id
  where n.fursona_id = p_fursona_id
  order by s.year desc, c.sort_order, n.sort_order;
end;
$$;

revoke all on function public.admin_get_fursona_participation(uuid) from public, anon;
grant execute on function public.admin_get_fursona_participation(uuid) to authenticated;