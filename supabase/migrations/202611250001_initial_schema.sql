-- Furwards initial schema (PostgreSQL / Supabase)
create extension if not exists pgcrypto;

create type public.user_role as enum ('voter', 'moderator', 'admin');
create type public.season_status as enum ('draft', 'nominations', 'voting', 'completed', 'archived');
create type public.gallery_media_type as enum ('image', 'video', 'link');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  display_name text,
  avatar_url text,
  role public.user_role not null default 'voter',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint username_format check (username is null or username ~ '^[a-zA-Z0-9_.-]{2,32}$')
);

create table public.seasons (
  id uuid primary key default gen_random_uuid(),
  year integer not null unique check (year between 2000 and 2200),
  title text not null,
  slug text not null unique,
  description text,
  status public.season_status not null default 'draft',
  nominations_open_at timestamptz,
  voting_starts_at timestamptz,
  voting_ends_at timestamptz,
  results_published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint voting_window_valid check (voting_ends_at is null or voting_starts_at is null or voting_ends_at > voting_starts_at)
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons(id) on delete cascade,
  title text not null,
  slug text not null,
  description text,
  icon text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (season_id, slug),
  unique (id, season_id)
);

-- A fursona/creator profile is reusable across years and categories.
create table public.fursonas (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  display_name text not null,
  owner_name text,
  short_bio text,
  full_bio text,
  avatar_url text,
  banner_url text,
  profile_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.social_links (
  id uuid primary key default gen_random_uuid(),
  fursona_id uuid not null references public.fursonas(id) on delete cascade,
  platform text not null,
  label text,
  url text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (fursona_id, platform, url)
);

create table public.gallery_items (
  id uuid primary key default gen_random_uuid(),
  fursona_id uuid not null references public.fursonas(id) on delete cascade,
  media_type public.gallery_media_type not null default 'image',
  title text,
  description text,
  media_url text not null,
  thumbnail_url text,
  alt_text text,
  sort_order integer not null default 0,
  is_featured boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.nominees (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null,
  category_id uuid not null,
  fursona_id uuid not null references public.fursonas(id) on delete restrict,
  nomination_note text,
  sort_order integer not null default 0,
  is_approved boolean not null default false,
  created_at timestamptz not null default now(),
  constraint nominees_category_season_fk foreign key (category_id, season_id)
    references public.categories(id, season_id) on delete cascade,
  unique (season_id, category_id, fursona_id),
  unique (id, season_id, category_id)
);

create table public.votes (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null,
  category_id uuid not null,
  nominee_id uuid not null,
  voter_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint votes_nominee_fk foreign key (nominee_id, season_id, category_id)
    references public.nominees(id, season_id, category_id) on delete cascade,
  unique (season_id, category_id, voter_id)
);

create index categories_season_order_idx on public.categories(season_id, sort_order);
create index nominees_category_order_idx on public.nominees(category_id, sort_order) where is_approved = true;
create index gallery_fursona_order_idx on public.gallery_items(fursona_id, sort_order);
create index votes_results_idx on public.votes(season_id, category_id, nominee_id);

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','moderator')); $$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'); $$;

-- The only supported vote-write path. It enforces login, season window and one vote per category.
create or replace function public.cast_vote(p_season_id uuid, p_category_id uuid, p_nominee_id uuid)
returns public.votes
language plpgsql
security definer
set search_path = public
as $$
declare
  v_season public.seasons;
  v_vote public.votes;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_season from public.seasons where id = p_season_id;
  if not found then raise exception 'Season not found'; end if;
  if v_season.status <> 'voting' then raise exception 'Voting is not open'; end if;
  if v_season.voting_starts_at is not null and now() < v_season.voting_starts_at then raise exception 'Voting has not started'; end if;
  if v_season.voting_ends_at is not null and now() >= v_season.voting_ends_at then raise exception 'Voting has ended'; end if;
  if not exists (select 1 from public.nominees n where n.id = p_nominee_id and n.season_id = p_season_id and n.category_id = p_category_id and n.is_approved = true) then
    raise exception 'Nominee is not available in this category';
  end if;
  insert into public.votes(season_id, category_id, nominee_id, voter_id)
  values (p_season_id, p_category_id, p_nominee_id, auth.uid())
  on conflict (season_id, category_id, voter_id)
  do update set nominee_id = excluded.nominee_id, created_at = now()
  returning * into v_vote;
  return v_vote;
end;
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles(id, username, display_name)
  values (new.id, new.raw_user_meta_data->>'username', coalesce(new.raw_user_meta_data->>'display_name', new.email));
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.seasons enable row level security;
alter table public.categories enable row level security;
alter table public.fursonas enable row level security;
alter table public.social_links enable row level security;
alter table public.gallery_items enable row level security;
alter table public.nominees enable row level security;
alter table public.votes enable row level security;

create policy "Profiles are viewable by owner or staff" on public.profiles for select
using (id = auth.uid() or public.is_staff());
create policy "Admins manage profiles" on public.profiles for all
using (public.is_admin()) with check (public.is_admin());
create policy "Users update own basic profile" on public.profiles for update
using (id = auth.uid()) with check (id = auth.uid() and role = (select p.role from public.profiles p where p.id = auth.uid()));
create policy "Staff manage seasons" on public.seasons for all using (public.is_staff()) with check (public.is_staff());
create policy "Public read visible seasons" on public.seasons for select using (status <> 'draft');
create policy "Staff manage categories" on public.categories for all using (public.is_staff()) with check (public.is_staff());
create policy "Public read categories of visible seasons" on public.categories for select using (exists (select 1 from public.seasons s where s.id = season_id and s.status <> 'draft'));
create policy "Staff manage fursonas" on public.fursonas for all using (public.is_staff()) with check (public.is_staff());
create policy "Public read fursonas" on public.fursonas for select using (true);
create policy "Staff manage social links" on public.social_links for all using (public.is_staff()) with check (public.is_staff());
create policy "Public read social links" on public.social_links for select using (true);
create policy "Staff manage gallery" on public.gallery_items for all using (public.is_staff()) with check (public.is_staff());
create policy "Public read gallery" on public.gallery_items for select using (true);
create policy "Staff manage nominees" on public.nominees for all using (public.is_staff()) with check (public.is_staff());
create policy "Public read approved nominees" on public.nominees for select using (is_approved = true and exists (select 1 from public.seasons s where s.id = season_id and s.status <> 'draft'));
create policy "Voters read own votes" on public.votes for select using (voter_id = auth.uid() or public.is_staff());
-- No direct INSERT/UPDATE/DELETE policy for votes: writes must use cast_vote().

grant execute on function public.cast_vote(uuid, uuid, uuid) to authenticated;
grant execute on function public.is_staff() to anon, authenticated;
grant execute on function public.is_admin() to authenticated;

-- Aggregated results are exposed only after the season publishes them.
create or replace view public.public_vote_results
as
select v.season_id, v.category_id, v.nominee_id, count(*)::bigint as vote_count
from public.votes v
join public.seasons s on s.id = v.season_id
where s.results_published_at is not null
group by v.season_id, v.category_id, v.nominee_id;

grant select on public.public_vote_results to anon, authenticated;

-- Prevent users from promoting themselves by editing their own profile row.
create or replace function public.protect_profile_role()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.role is distinct from old.role and not public.is_admin() then
    raise exception 'Only an administrator can change user roles';
  end if;
  new.updated_at = now();
  return new;
end;
$$;
create trigger protect_profile_role_before_update
before update on public.profiles
for each row execute procedure public.protect_profile_role();

drop policy if exists "Users update own basic profile" on public.profiles;
create policy "Users update own profile" on public.profiles for update
using (id = auth.uid()) with check (id = auth.uid());

-- Public media bucket. Upload/update/delete remains staff-only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('furwards-media', 'furwards-media', true, 10485760, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do nothing;
create policy "Public can view Furwards media" on storage.objects for select
using (bucket_id = 'furwards-media');
create policy "Staff can upload Furwards media" on storage.objects for insert
with check (bucket_id = 'furwards-media' and public.is_staff());
create policy "Staff can update Furwards media" on storage.objects for update
using (bucket_id = 'furwards-media' and public.is_staff())
with check (bucket_id = 'furwards-media' and public.is_staff());
create policy "Staff can delete Furwards media" on storage.objects for delete
using (bucket_id = 'furwards-media' and public.is_staff());
