-- Furwards schema review
-- Apply after 202612250001_lock_votes_and_results.sql

-- 1. is_admin() безопасна для anon: без auth.uid() возвращает false.
grant execute on function public.is_admin() to anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_username text;
  v_display_name text;
begin
  v_display_name := coalesce(
    nullif(new.raw_user_meta_data->>'display_name', ''),
    nullif(new.raw_user_meta_data->>'full_name', ''),
    nullif(new.raw_user_meta_data->>'name', ''),
    new.email
  );

  v_username := lower(regexp_replace(
    coalesce(new.raw_user_meta_data->>'username', ''),
    '[^a-zA-Z0-9_.-]', '', 'g'
  ));
  v_username := left(v_username, 32);

  if v_username is null or length(v_username) < 2 then
    v_username := 'user_' || substr(replace(new.id::text, '-', ''), 1, 12);
  end if;

  begin
    insert into public.profiles(id, username, display_name)
    values (new.id, v_username, v_display_name);
  exception when unique_violation then
    insert into public.profiles(id, username, display_name)
    values (
      new.id,
      'user_' || substr(replace(new.id::text, '-', ''), 1, 12),
      v_display_name
    );
  end;

  return new;
end;
$$;

-- 3. updated_at для основных сущностей.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_updated_at_seasons on public.seasons;
create trigger set_updated_at_seasons
before update on public.seasons
for each row execute function public.set_updated_at();

drop trigger if exists set_updated_at_categories on public.categories;
create trigger set_updated_at_categories
before update on public.categories
for each row execute function public.set_updated_at();

drop trigger if exists set_updated_at_fursonas on public.fursonas;
create trigger set_updated_at_fursonas
before update on public.fursonas
for each row execute function public.set_updated_at();

-- 4. Индекс для чтения собственных голосов.
create index if not exists votes_voter_idx on public.votes(voter_id);

-- 5. Публично показываем только активные категории.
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

-- 6. Публично показываем только одобренных номинантов в активных категориях.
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

-- 7. Запрет удаления сущностей, по которым уже есть голоса.
create or replace function public.prevent_delete_with_votes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_table_name = 'seasons'
     and exists (select 1 from public.votes v where v.season_id = old.id) then
    raise exception 'Cannot delete season with votes; archive it instead'
      using errcode = '23503';
  elsif tg_table_name = 'categories'
     and exists (select 1 from public.votes v where v.category_id = old.id) then
    raise exception 'Cannot delete category with votes'
      using errcode = '23503';
  elsif tg_table_name = 'nominees'
     and exists (select 1 from public.votes v where v.nominee_id = old.id) then
    raise exception 'Cannot delete nominee with votes'
      using errcode = '23503';
  end if;

  return old;
end;
$$;

drop trigger if exists prevent_delete_season_with_votes on public.seasons;
create trigger prevent_delete_season_with_votes
before delete on public.seasons
for each row execute function public.prevent_delete_with_votes();

drop trigger if exists prevent_delete_category_with_votes on public.categories;
create trigger prevent_delete_category_with_votes
before delete on public.categories
for each row execute function public.prevent_delete_with_votes();

drop trigger if exists prevent_delete_nominee_with_votes on public.nominees;
create trigger prevent_delete_nominee_with_votes
before delete on public.nominees
for each row execute function public.prevent_delete_with_votes();

-- 8. Административная публикация результатов.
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

-- 9. Публичное view результатов: только опубликованные сезоны.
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

-- 10. Опциональный аудит административных действий.
create table if not exists public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.admin_audit_log enable row level security;

drop policy if exists "Admins read audit log" on public.admin_audit_log;
create policy "Admins read audit log"
on public.admin_audit_log for select
using (public.is_admin());

revoke all on public.admin_audit_log from anon, authenticated;
grant select on public.admin_audit_log to authenticated;