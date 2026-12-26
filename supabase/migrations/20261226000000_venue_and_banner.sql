-- =============================================================================
-- Furwards: category banners and ceremony venue metadata
-- =============================================================================
-- Apply after: 202612250003_fix_handle_new_user.sql
--
-- Motivation
-- ----------
-- The original schema had no way to store:
--   1. A visual banner for categories (nominations) — only a free-form
--      `icon` text column was present, unsuitable for hero imagery.
--   2. Where and when the ceremony takes place — no venue, address,
--      stream link or ceremony timing fields existed on any entity.
--
-- Design
-- ------
-- * Category banner: single nullable `banner_url` on `categories`.
--   Visibility is inherited from the existing
--   "Public read categories of visible seasons" RLS policy.
-- * Ceremony venue: a season has exactly one ceremony (1:1), so the
--   venue is modelled as a value object embedded in `seasons`. This
--   keeps the aggregate root intact (Season owns its Ceremony) and
--   avoids an unnecessary join. If the domain later needs multiple
--   ceremonies per season or venue reuse across seasons, extract the
--   `venue_*` columns into `public.venues` — they are already grouped
--   and nullable to make that refactor mechanical.
-- * All new columns are nullable → backwards compatible, no backfill.
-- * `venue_kind` is a new enum for consistency with `user_role`,
--   `season_status`, `gallery_media_type`.
-- * Format checks guard URLs and ISO 3166-1 alpha-2 country codes.
-- * The ceremony datetime pair enforces the same "ends > starts"
--   invariant as `seasons.voting_window_valid`.
-- * Existing `set_updated_at` triggers on `seasons` / `categories`
--   already cover the new columns — no trigger changes needed.
-- * Admin/staff control inherits from "Staff manage seasons" and
--   "Staff manage categories".
--
-- Rollback
-- --------
--   drop view if exists public.season_ceremony;
--   alter table public.seasons
--     drop constraint seasons_venue_url_format,
--     drop constraint seasons_venue_country_code_format,
--     drop constraint seasons_ceremony_window_valid;
--   alter table public.seasons
--     drop column venue_kind, drop column venue_name,
--     drop column venue_address, drop column venue_city,
--     drop column venue_country_code, drop column venue_url,
--     drop column ceremony_starts_at, drop column ceremony_ends_at;
--   alter table public.categories
--     drop constraint categories_banner_url_format,
--     drop column banner_url;
--   drop type public.venue_kind;
-- All new columns are nullable — no data loss on the way back.

-- -----------------------------------------------------------------------------
-- 1. Category banner
-- -----------------------------------------------------------------------------

alter table public.categories
  add column banner_url text;

alter table public.categories
  add constraint categories_banner_url_format
    check (banner_url is null or banner_url ~* '^(https?://|/)');

comment on column public.categories.banner_url is
  'Hero/banner image for the category (URL, stored in furwards-media '
  'bucket). Nullable; shown on nomination and voting pages.';

-- -----------------------------------------------------------------------------
-- 2. Ceremony venue (value object embedded on seasons)
-- -----------------------------------------------------------------------------

create type public.venue_kind as enum ('online', 'offline', 'hybrid');

alter table public.seasons
  add column venue_kind         public.venue_kind,
  add column venue_name         text,
  add column venue_address      text,
  add column venue_city         text,
  add column venue_country_code text,
  add column venue_url          text,
  add column ceremony_starts_at timestamptz,
  add column ceremony_ends_at   timestamptz;

alter table public.seasons
  add constraint seasons_venue_url_format
    check (venue_url is null or venue_url ~* '^https?://'),
  add constraint seasons_venue_country_code_format
    check (venue_country_code is null or venue_country_code ~ '^[A-Z]{2}$'),
  add constraint seasons_ceremony_window_valid
    check (
      ceremony_ends_at is null
      or ceremony_starts_at is null
      or ceremony_ends_at > ceremony_starts_at
    );

comment on column public.seasons.venue_kind is
  'Ceremony delivery mode: online stream, physical venue, or both.';
comment on column public.seasons.venue_name is
  'Human-readable venue name, e.g. "ConFuzzled" or "Twitch stream".';
comment on column public.seasons.venue_address is
  'Street address for offline/hybrid ceremonies.';
comment on column public.seasons.venue_city is
  'City for offline/hybrid ceremonies.';
comment on column public.seasons.venue_country_code is
  'ISO 3166-1 alpha-2 country code (uppercase) for offline/hybrid ceremonies.';
comment on column public.seasons.venue_url is
  'Stream link (online/hybrid) or venue info page (offline).';
comment on column public.seasons.ceremony_starts_at is
  'When the ceremony starts; independent of voting_ends_at.';
comment on column public.seasons.ceremony_ends_at is
  'When the ceremony ends; must be after ceremony_starts_at.';

-- -----------------------------------------------------------------------------
-- 3. Public convenience view (optional — safe to skip)
-- -----------------------------------------------------------------------------
-- Exposes the ceremony as a single JSONB object so the frontend can
-- render it without knowing the column layout. `security_barrier`
-- keeps the seasons RLS policy ("Public read visible seasons",
-- status <> 'draft') in force.

create or replace view public.season_ceremony
with (security_barrier = true) as
select
  s.id                   as season_id,
  s.year,
  s.title,
  s.status,
  s.ceremony_starts_at,
  s.ceremony_ends_at,
  jsonb_strip_nulls(jsonb_build_object(
    'kind',         s.venue_kind,
    'name',         s.venue_name,
    'address',      s.venue_address,
    'city',         s.venue_city,
    'country_code', s.venue_country_code,
    'url',          s.venue_url
  )) as venue
from public.seasons s;

revoke all on public.season_ceremony from public;
grant select on public.season_ceremony to anon, authenticated;