# Furwards Database

PostgreSQL on Supabase. Schema is built from migrations in `supabase/migrations/` — applied from scratch via `supabase db reset`. Manual edits through the SQL Editor are **not** a source of truth.

Related: [BACKEND_IMPLEMENTATION.md](./BACKEND_IMPLEMENTATION.md), [ARCHITECTURE.md](./ARCHITECTURE.md), [CONTENT_GUIDE.md](./CONTENT_GUIDE.md).

---

## 1. Migrations

Applied in lexicographic order:

| File | Contents |
|---|---|
| `20261124000000_bootstrap_extensions.sql` | `pgcrypto`, `pgtap` in schema `extensions`. Bootstrap step before the base schema. |
| `20261125000000_initial_schema.sql` | Base schema: tables, enums (`user_role`, `season_status`, `gallery_media_type`), indexes, RLS, early `cast_vote`, Storage bucket `furwards-media`, `protect_profile_role`. |
| `20261125000001_votes_immutable_and_results.sql` | Immutable `cast_vote` (insert-only, `for share` on season), `admin_vote_results`, `public_vote_results` with `security_barrier`. |
| `20261125000002_staff_and_visibility.sql` | `is_staff` → `is_admin` (`moderator` loses privileges), `is_admin` callable by `anon`, policies for active categories and approved nominees, `votes_voter_idx`. |
| `20261125000003_delete_protection.sql` | Trigger `prevent_delete_with_votes`. |
| `20261125000004_publication.sql` | `publish_season_results` — idempotent publication. |
| `20261125000005_updated_at_triggers.sql` | `set_updated_at` + triggers on `seasons`, `categories`, `fursonas`. |
| `20261125000006_handle_new_user.sql` | Final `handle_new_user` with md5-fallback for `username`. |
| `20261125000007_admin_audit_log.sql` | `admin_audit_log` table + its RLS policy. |
| `20261226000000_venue_and_banner.sql` | `categories.banner_url`, venue/ceremony fields on `seasons` (`venue_kind` enum, `venue_name`, `venue_address`, `venue_city`, `venue_country_code`, `venue_url`, `ceremony_starts_at`, `ceremony_ends_at`), view `season_ceremony`. |
| `20261226000001_admin_rpc.sql` | 12 `admin_*` RPCs (CRUD for seasons, categories, nominees, fursonas + admin reads) with audit trail. `publish_season_results` redefined to write audit. |
| `20261226000002_admin_voting_control.sql` | 5 voting-control RPCs: `admin_open_voting`, `admin_close_voting`, `admin_archive_season`, `admin_unpublish_results`, `admin_get_fursona_participation`. |

### Rules

- Never rename already-applied migrations.
- Never edit applied migrations — write a new one.
- New table with user data → RLS → tests.
- New RPC → `revoke ... from anon`, `grant ... to authenticated` → tests.
- New `admin_*` RPC → `is_admin()` check (42501) + `admin_audit_log` write + test.
- New extensions — in `bootstrap_extensions.sql` (or a new bootstrap migration dated earlier than the rest).
- New migration → `supabase db reset --no-seed && supabase test db` must be green.

---

## 2. Tables

| Table | Purpose | Key relations |
|---|---|---|
| `profiles` | User account and role | `auth.users.id` |
| `seasons` | Year, status, voting window, ceremony | — |
| `categories` | Nominations inside a season | `season_id → seasons.id` |
| `fursonas` | Reusable public profiles | — |
| `social_links` | Profile links | `fursona_id → fursonas.id` |
| `gallery_items` | Profile portfolio | `fursona_id → fursonas.id` |
| `nominees` | Participation of a fursona in a season's category | `season_id`, `category_id`, `fursona_id` |
| `votes` | User vote | `season_id`, `category_id`, `nominee_id`, `voter_id` |
| `admin_audit_log` | History of admin actions | `actor_id → auth.users.id` |

### Important fields

**`profiles`**

- `id` — 1:1 with `auth.users.id`, `on delete cascade`.
- `role` — `voter` (default) or `admin`. `moderator` stays in the enum for compatibility but **grants no privileges**.
- `username` — unique, format `^[a-zA-Z0-9_.-]{2,32}$`. Signup fallback — `'user_' || left(md5(id::text), 20)`.

**`seasons`**

- `year` — unique, `2000..2200`.
- `slug` — unique.
- `status` — `draft`, `nominations`, `voting`, `completed`, `archived`.
- `voting_starts_at`, `voting_ends_at` — voting window. Checked server-side via `now()`.
- `results_published_at` — set **explicitly** via `publish_season_results()`, not on voting start.
- `venue_kind` — enum `online` / `offline` / `hybrid`.
- `venue_name`, `venue_address`, `venue_city`, `venue_country_code`, `venue_url` — venue description. `venue_country_code` is ISO 3166-1 alpha-2 (uppercase).
- `ceremony_starts_at`, `ceremony_ends_at` — ceremony timing, independent of voting window.
- Constraints: `voting_ends_at > voting_starts_at`, `ceremony_ends_at > ceremony_starts_at`, URL and country-code formats.

**`categories`**

- `UNIQUE (season_id, slug)` — slug unique within a season.
- `UNIQUE (id, season_id)` — target for composite FK from `nominees`.
- `is_active` — inactive categories are invisible publicly and do not accept votes.
- `banner_url` — nullable, URL or relative path.

**`fursonas`**

- `slug` — globally unique. Reused across seasons and categories.

**`nominees`**

- `UNIQUE (season_id, category_id, fursona_id)` — one fursona cannot appear twice in the same category of a season.
- `UNIQUE (id, season_id, category_id)` — target for composite FK from `votes`.
- `is_approved` — `false` until review. `admin_add_nominee` creates with `false`.
- Composite FK `nominees_category_season_fk` → `categories(id, season_id)`.

**`votes`**

- `UNIQUE (season_id, category_id, voter_id)` — one vote per user per category.
- Composite FK `votes_nominee_fk (nominee_id, season_id, category_id)` → `nominees(id, season_id, category_id)` — cannot vote for a nominee from another category or season.
- `voter_id` → `auth.users.id` `on delete cascade`.
- **No policy for direct `INSERT/UPDATE/DELETE`** — writes go through `cast_vote()` only.

**`admin_audit_log`**

- `actor_id`, `action`, `entity_type`, `entity_id`, `payload` (jsonb), `created_at`.
- RLS: `select` for `is_admin()` only.
- `insert` — via `security definer` RPC (`admin_*`, `publish_season_results`), never directly.
- No `update` / `delete` policies — rows are immutable.
- `actor_id` → `auth.users.id` `on delete set null` — history survives user deletion.

---

## 3. Integrity rules

- Season year is unique.
- Category slug is unique within a season.
- Fursona slug is globally unique.
- A fursona cannot be added twice to one category of a season.
- One user has **one immutable vote** per season's category. No changes or revocations after write.
- Composite FK prevents voting for a nominee from another category or season.
- Season / category / nominee with votes **cannot be deleted** (`prevent_delete_with_votes`). Use `archived`.
- A user cannot raise their own role (`protect_profile_role`).
- Voting window: `voting_ends_at > voting_starts_at` when both are set.
- Ceremony window: `ceremony_ends_at > ceremony_starts_at` when both are set.
- All `admin_*` RPCs and `publish_season_results` write an `admin_audit_log` row.

---

## 4. RPC reference

### Core RPCs

| Function | Caller | Purpose |
|---|---|---|
| `cast_vote(uuid, uuid, uuid)` | `authenticated` (not `anon`) | Record a vote. Atomic checks on season, category, nominee, time. |
| `admin_vote_results(uuid)` | `authenticated` + `is_admin()` | Live counts per season. |
| `publish_season_results(uuid)` | `authenticated` + `is_admin()` | Set `status = completed`, `results_published_at`. Idempotent. Writes `season.publish`. |
| `is_admin()` | `authenticated`, `anon` | `true` for `admin`. Returns `false` when `auth.uid()` is null. |
| `is_staff()` | `authenticated`, `anon` | Alias of `is_admin()` in the two-role model. |

### `cast_vote` checks

| Condition | SQLSTATE | Message |
|---|---|---|
| `auth.uid() IS NULL` | `28000` | `Authentication required` |
| Season not found | `P0002` | `Season not found` |
| `status <> 'voting'` | `55000` | `Voting is not open` |
| `now() < voting_starts_at` | `55000` | `Voting has not started` |
| `now() >= voting_ends_at` | `55000` | `Voting has ended` |
| Category inactive or wrong season | `22023` | `Category is not active in this season` |
| Nominee unapproved or wrong category | `22023` | `Nominee is not available in this category` |
| Duplicate vote | `23505` | `You have already voted in this category` |

The season row is locked `for share` during checks and insert — protects against an admin closing voting between check and write.

> **Anon and `cast_vote`:** `revoke all ... from anon` in migration `20261125000001`. PostgREST returns `permission denied for function cast_vote` (401) **before** the function body runs. Frontend (`mapVoteError` in `voting.js`) recognizes `permission denied` / `Could not find the function` and shows "Sign in to vote." Full rationale — [BACKEND_IMPLEMENTATION.md](./BACKEND_IMPLEMENTATION.md) §1.

### `publish_season_results`

- Checks `is_admin()`.
- Sets `status = completed`, `results_published_at = coalesce(results_published_at, now())`.
- Works only from `status in ('voting', 'completed')`. From `draft` / `nominations` → `P0002`.
- Idempotent: repeated call on a published season does not fail and does not change `results_published_at`.
- Writes `admin_audit_log` (`action = 'season.publish'`).

### `admin_*` RPCs — 17 functions

All check `is_admin()`, validate input, write `admin_audit_log`, return the created/updated row. Revoked from `public` and `anon`, granted to `authenticated`. Anon gets `permission denied` (401) from PostgREST. `voter` can invoke (grant exists) but `is_admin()` raises `42501`.

**Reads**

| Function | Purpose |
|---|---|
| `admin_list_seasons()` | All seasons (including `draft` / `archived`) with category and nominee counts |
| `admin_get_season(uuid)` | Full season as one JSONB: categories → nominees → fursonas |
| `admin_list_fursonas(text default null)` | Fursona list (autocomplete), search by display_name / slug / owner_name |
| `admin_get_fursona_participation(uuid)` | All nominations of one fursona across seasons (season, category, is_approved, vote_count) |

**Season writes**

| Function | Audit `action` |
|---|---|
| `admin_create_season(integer, text, text, text, season_status default 'draft')` | `season.create` |
| `admin_update_season(uuid, text, text, season_status, timestamptz, timestamptz, venue_kind, text, text, text, text, text, timestamptz, timestamptz)` | `season.update` |

`admin_update_season` requires `voting_ends_at` when `status = 'voting'`, otherwise `22023`.

**Category writes**

| Function | Audit `action` |
|---|---|
| `admin_create_category(uuid, text, text, text, text, text, integer)` | `category.create` |
| `admin_update_category(uuid, text, text, text, text, integer, boolean)` | `category.update` |

**Nominee writes**

| Function | Audit `action` |
|---|---|
| `admin_add_nominee(uuid, uuid, uuid, integer, text)` — creates with `is_approved = false` | `nominee.create` |
| `admin_set_nominee_approved(uuid, boolean)` | `nominee.approve` / `nominee.unapprove` |
| `admin_delete_nominee(uuid)` — `23503` if votes exist (`prevent_delete_with_votes`) | `nominee.delete` |

**Fursona writes**

| Function | Audit `action` |
|---|---|
| `admin_create_fursona(text × 8)` | `fursona.create` |
| `admin_update_fursona(uuid, text × 7)` | `fursona.update` |

**Voting control**

| Function | Purpose | Audit `action` |
|---|---|---|
| `admin_open_voting(uuid, integer default 7)` | Set `status = voting`, window = `now()` → `now() + N days`, reset `results_published_at`. **Auto-closes any other voting season** (status → `completed`). | `season.open_voting`, plus `season.auto_closed` for each closed season |
| `admin_close_voting(uuid)` | `voting` → `completed`. Does **not** publish. | `season.close_voting` |
| `admin_archive_season(uuid)` | `voting` / `completed` → `archived` | `season.archive` |
| `admin_unpublish_results(uuid)` | Reset `results_published_at = null` (mistake escape hatch) | `season.unpublish` |

---

## 5. Views

### `public_vote_results`

- Returns `(season_id, category_id, nominee_id, vote_count)`.
- Rows appear only when `status in ('completed', 'archived')` **and** `results_published_at IS NOT NULL`.
- `security_barrier = true` — prevents RLS bypass through the view.
- `grant select` to `anon`, `authenticated`.
- Returns 0 rows for an active season before publication — expected.

### `season_ceremony`

- Returns `(season_id, year, title, status, ceremony_starts_at, ceremony_ends_at, venue jsonb)`.
- `venue` — object `{ kind, name, address, city, country_code, url }` with nulls stripped (`jsonb_strip_nulls`). Empty `{}` if no ceremony set.
- `security_barrier = true` — inherits `seasons` visibility (non-`draft`).
- `grant select` to `anon`, `authenticated`.

---

## 6. Triggers

| Trigger | Table | Purpose |
|---|---|---|
| `protect_profile_role_before_update` | `profiles` | Block non-admin role change |
| `prevent_delete_season_with_votes` | `seasons` | Block delete when votes exist |
| `prevent_delete_category_with_votes` | `categories` | Block delete when votes exist |
| `prevent_delete_nominee_with_votes` | `nominees` | Block delete when votes exist |
| `set_updated_at_seasons` | `seasons` | Auto-update `updated_at` |
| `set_updated_at_categories` | `categories` | Auto-update `updated_at` |
| `set_updated_at_fursonas` | `fursonas` | Auto-update `updated_at` |
| `on_auth_user_created` | `auth.users` | Auto-create profile on signup |

---

## 7. RLS policies

### `profiles`

- `Profiles are viewable by owner or staff` — `select` for owner or staff.
- `Admins manage profiles` — `all` for `admin`.
- `Users update own profile` — `update` own row only.
- Role protected by `protect_profile_role`.

### `seasons`, `categories`, `nominees`

- `Staff manage *` — `all` for `is_staff()`.
- Public read — non-`draft` seasons, active categories, approved nominees.

### `fursonas`, `social_links`, `gallery_items`

- `Staff manage *` — `all` for `is_staff()`.
- Public read — `true`.

### `votes`

- `Voters read own votes` — `select` for `voter_id = auth.uid()` or `is_staff()`.
- **No write policy** — writes only through `cast_vote()`.

### `admin_audit_log`

- `Admins read audit log` — `select` for `is_admin()`.
- `insert` — via `security definer` RPC only.
- No `update` / `delete` policies — rows are immutable.

### Storage

Bucket `furwards-media`:

- `Public can view` — `select` for all.
- `Staff can upload / update / delete` — `is_staff()` only.

Bucket limits: `file_size_limit = 10 MiB`, `allowed_mime_types = image/jpeg, image/png, image/webp, image/gif`.

---

## 8. Installation

### New local DB

```bash
supabase start
supabase db reset --no-seed    # apply all migrations from scratch
supabase test db               # run pgTAP: 8 files, 78 tests
```

Expected: `All tests successful`, `Files=8, Tests=78, Result: PASS`.

### Existing Supabase project

1. Create a project in [Supabase Dashboard](https://supabase.com/dashboard).
2. Link the repo:

   ```bash
   supabase link --project-ref <project-ref>
   ```

3. Push migrations:

   ```bash
   supabase db push
   ```

4. Storage bucket `furwards-media` will be created.
5. In Authentication — configure sign-in providers and allowed redirect URLs.
6. Create the first admin — see §10.

**Do not apply migrations manually through SQL Editor** — history will diverge from the repo and the next `db push` may fail.

> **Note on `pgtap`:** the extension is installed by `bootstrap_extensions.sql`. It may be unavailable in managed Supabase. If `supabase db push` fails on `create extension if not exists pgtap` — move `pgtap` to a separate bootstrap migration with a condition on staging/prod, or skip it there. Locally and in CI, `pgtap` works.

### Seed

`supabase/seed/seed.sql` — optional demo data (one season `2026` in `nominations` status). Applied on `supabase db reset` (without `--no-seed`). No real nominees.

For a full local stand (season + category + fursona + approved nominee), extend `seed.sql` — then voting works immediately after `db reset`.

---

## 9. Local development (Docker)

Supabase CLI runs the backend in Docker containers. Requires Docker Desktop and [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started).

```bash
make backend      # Supabase only
make db-reset     # rebuild local DB from migrations (drops data)
make up           # Supabase + Nginx (frontend on :8080)
make down         # stop everything
```

| Service | URL |
| --- | --- |
| API (Kong) | `http://127.0.0.1:54321` |
| PostgreSQL | `127.0.0.1:54322` |
| Studio | `http://127.0.0.1:54323` |
| Mailpit | `http://127.0.0.1:54324` |

Stack config — `supabase/config.toml`.

The frontend is connected to Supabase: with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` configured, season/categories/nominees come from the DB, auth is Supabase Auth, votes go through `cast_vote`. JSON in `frontend/public/data/` is fallback when the Vite Supabase variables are absent — **votes do not work** in that mode. Admin panel — `http://localhost:5173/#/admin` in Vite or `http://localhost:8080/#/admin` in Docker.

---

## 10. Admin setup

The first admin is promoted manually via Supabase SQL Editor. **A direct `UPDATE` fails:** `protect_profile_role` checks `is_admin()`, and in SQL Editor `auth.uid()` is `null` → `is_admin()` is `false` → `raise exception 'Only an administrator can change user roles'`.

Bypass the trigger:

```sql
begin;
  set local session_replication_role = replica;
  update public.profiles
  set role = 'admin'
  where id = (select id from auth.users where email = 'your@email');
  set local session_replication_role = origin;
commit;
```

`session_replication_role = replica` disables user triggers for the transaction (same trick in `02_rls_profiles.test.sql`, `07_admin_rpc.test.sql`).

Verify:

```sql
select u.email, p.role
from auth.users u
join public.profiles p on p.id = u.id
where u.email = 'your@email';
```

If the `profiles` row is missing (the `on_auth_user_created` trigger didn't fire), create it manually:

```sql
insert into public.profiles (id, username, display_name, role)
select u.id, 'admin_' || left(md5(u.id::text), 16), u.email, 'admin'
from auth.users u
where u.email = 'your@email'
on conflict (id) do update set role = 'admin';
```

No public admin registration. `protect_profile_role` blocks a user from raising their own role even via a direct `UPDATE` of their profile.

---

## 11. Example queries

> In the admin panel all create/update operations go through `admin_*` RPCs (see §4). The SQL below is for SQL Editor, scripts, and understanding the model. The same operations are available in the React admin UI (`/#/admin`).

### Create a season

Admin: form "Создать сезон" → `admin_create_season(2027, 'CLAY AWARDS 2027', '2027', ..., 'draft')`.

SQL:

```sql
insert into public.seasons (year, title, slug, description, status)
values (2027, 'CLAY AWARDS 2027', '2027', 'Премия 2027 года', 'draft')
returning id;
```

### Set ceremony venue and time

Admin: `#season/:id` → `venue_*` and `ceremony_*` fields → `admin_update_season(...)`.

SQL:

```sql
update public.seasons
set venue_kind = 'offline',
    venue_name = 'ConFuzzled',
    venue_address = '123 Example St',
    venue_city = 'London',
    venue_country_code = 'GB',
    venue_url = 'https://confuzzled.org.uk',
    ceremony_starts_at = '2026-05-23 18:00:00+00',
    ceremony_ends_at   = '2026-05-23 21:00:00+00'
where id = '<SEASON_UUID>';
```

For an online ceremony — `venue_kind = 'online'`, `venue_url`, `venue_name`, and time are enough. Leave `address` / `city` / `country_code` empty.

### Create a category

Admin: `#season/:id` → "Создать категорию" form → `admin_create_category(...)`.

SQL:

```sql
insert into public.categories
  (season_id, title, slug, description, icon, banner_url, sort_order, is_active)
values
  ('<SEASON_UUID>', 'Фурри-стример года', 'furry-streamer',
   'Самый яркий стример сезона', '🎥',
   'https://<project>.supabase.co/storage/v1/object/public/furwards-media/categories/furry-streamer.webp',
   40, true)
returning id;
```

`banner_url` is optional; if empty, the page shows `icon`.

### Create a fursona

Admin: "Фурсоны" tab → "Создать фурсону" form → `admin_create_fursona(...)`.

SQL:

```sql
insert into public.fursonas (slug, display_name, short_bio, avatar_url)
values ('fursona-slug', 'Имя', 'Короткое описание',
        'https://<project>.supabase.co/storage/v1/object/public/furwards-media/avatars/fursona-slug.webp')
returning id;
```

### Add a nominee

Admin: `#season/:id` → expand category → `<select>` with fursonas → "Добавить" → `admin_add_nominee(...)`. Created with `is_approved = false`. Then "Одобрить" → `admin_set_nominee_approved(id, true)`.

SQL:

```sql
insert into public.nominees (season_id, category_id, fursona_id, sort_order, is_approved)
values ('<SEASON_UUID>', '<CATEGORY_UUID>', '<FURSONA_UUID>', 10, false)
returning id;
```

Only approve after reviewing the data (or via `admin_set_nominee_approved`).

### Open voting

Admin: `#season/:id` → "Открыть голосование" quick action (prompts for duration; auto-closes any currently voting season) → `admin_open_voting(season, 7)`. Or edit the form: `status = voting`, set `voting_starts_at` and `voting_ends_at` → "Сохранить".

SQL:

```sql
update public.seasons
set status = 'voting',
    voting_starts_at = now(),
    voting_ends_at = now() + interval '7 days',
    results_published_at = null
where id = '<SEASON_UUID>';
```

`results_published_at` must remain `null` until publication.

### Publish results

Admin: `#publish/:id` → "Опубликовать результаты" button → `publish_season_results('<season>')`.

SQL:

```sql
select public.publish_season_results('<SEASON_UUID>');
```

After this, `public_vote_results` starts returning rows, and `admin_audit_log` gets a `season.publish` entry.

### Live counts (as admin)

Admin: `#publish/:id` — cards per category with votes sorted descending.

SQL:

```sql
select * from public.admin_vote_results('<SEASON_UUID>');
```

### Public results

```sql
select * from public.public_vote_results
where season_id = '<SEASON_UUID>'
order by category_id, vote_count desc;
```

### Audit log

```sql
select actor_id, action, entity_type, entity_id, payload, created_at
from public.admin_audit_log
order by created_at desc
limit 50;
```

### Ceremony

```sql
select * from public.season_ceremony
where season_id = '<SEASON_UUID>';
```

### Fursona participation

```sql
select * from public.admin_get_fursona_participation('<FURSONA_UUID>');
```

---

## 12. Images

- Upload files to the Storage bucket `furwards-media`.
- In tables, store the **public URL** (`https://<project>.supabase.co/storage/v1/object/public/furwards-media/...`).
- Limit — 10 MiB, MIME — `jpeg/png/webp/gif`.
- Bucket write — `admin` only.
- Do not use external images without the author's permission.
- Private files need a separate bucket with signed URLs — not configured.
- **No upload UI in the admin panel yet** — URLs are entered manually in the form (`avatar_url` / `banner_url` fields). Upload via `storage.from(...).upload(...)` — planned.

---

## 13. Results

- **During voting** — live counts available to admins only via `admin_vote_results()`.
- **After publication** (`status in ('completed', 'archived')` and `results_published_at IS NOT NULL`) — aggregates available to everyone via `public_vote_results`.
- **Raw `votes` rows** — invisible to anon; a user sees only their own vote; an admin sees all.

`public_vote_results` has `security_barrier = true` — prevents RLS bypass through the view.

---

## 14. Tests

8 files, 78 tests in `supabase/tests/database/`. Coverage — [BACKEND_IMPLEMENTATION.md](./BACKEND_IMPLEMENTATION.md) §7.

| File | Coverage |
| --- | --- |
| `01_schema.test.sql` | Tables, functions, views, enums exist |
| `02_rls_profiles.test.sql` | RLS: voter sees only own profile, cannot raise role |
| `03_cast_vote.test.sql` | First vote, duplicate, inactive category, unapproved nominee, anon |
| `04_results_visibility.test.sql` | Live counts admin-only, public results only after publish |
| `05_deletion_guards.test.sql` | Cannot delete entities with votes |
| `06_admin_publish.test.sql` | `publish_season_results`: permissions, idempotency, rejects draft |
| `07_admin_rpc.test.sql` | `admin_*` RPCs: anon/voter → `42501`, audit log row, duplicate year, `voting_ends_at` validation, nested JSON, new nominee unapproved by default |
| `08_admin_voting.test.sql` | Voting control: auto-close, close only from voting, archive only from voting/completed, unpublish only when published, fursona participation |

Run:

```bash
supabase db reset --no-seed
supabase test db
```

CI: `.github/workflows/db-tests.yml` runs the suite on a clean DB on changes under `supabase/**`.

---

## 15. What the schema does **not** solve

- **Sybil attacks.** One vote per user does not prevent mass account registration.
- **Automated attacks.** Rate limiting before `cast_vote` needed.
- **Publishable / anon key leak.** The key is public by design; protection is RLS.
- **OAuth provider compromise.** Outside our control.
- **Media content validation.** Storage limits MIME and size, but does not inspect contents (e.g. metadata in `webp`).

Add CAPTCHA and rate limiting before public launch. More — [BACKEND_IMPLEMENTATION.md](./BACKEND_IMPLEMENTATION.md) §8.
