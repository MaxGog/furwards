# Furwards — Architecture

> Describes the target architecture and how it maps to the current implementation.
> If the doc disagrees with the code, the code wins — update the doc.

---

## 1. Purpose

**Furwards** — annual community awards platform for the furry community. It lets:

- admins create seasons, categories, and participant profiles;
- authenticated users vote for participants;
- publish aggregated results after voting ends.

Three layers:

- **Frontend** — static HTML/CSS/Vanilla JS (ES modules), deployed to GitHub Pages / Cloudflare Pages.
- **Backend** — Supabase: PostgreSQL, Auth, Storage, RLS, RPC, and (eventually) Edge Functions.
- **CI** — GitHub Actions, runs pgTAP tests on changes under `supabase/**`.

---

## 2. Current state

### Done

- Public site — reads season, categories, nominees from Supabase; auth via email/password; voting via `cast_vote` RPC; public results page.
- Admin panel — separate entry point (`admin.html`), CRUD for seasons/categories/fursonas/nominees, voting control, results publishing, fursona participation view, audit trail.
- Schema — `profiles`, `seasons`, `categories`, `fursonas`, `social_links`, `gallery_items`, `nominees`, `votes`, `admin_audit_log`.
- RLS on all user-data tables.
- 17 `admin_*` RPCs + `cast_vote`, `admin_vote_results`, `publish_season_results` + views `public_vote_results`, `season_ceremony`.
- 8 test files / 78 pgTAP tests.
- GitHub Actions `db-tests.yml`.

### In progress / planned

- Media upload UI (Supabase Storage).
- Public fursona profile page (`full_bio`, social links, gallery).
- Discord OAuth instead of email/password for production.
- Telegram OIDC via Edge Function.
- CAPTCHA (Turnstile / hCaptcha) and rate limiting before `cast_vote`.

### Fallback mode

If `config.js` is empty (`supabaseUrl` / `supabaseAnonKey` missing), the public site reads JSON from `data/` — for layout work without a backend. **Voting does not work** in this mode: `castVote` throws "Supabase is not configured". Editing JSON — see [CONTENT_GUIDE.md](./CONTENT_GUIDE.md).

---

## 3. Principles

1. **Data-driven.** Seasons, categories, nominees live in the DB, not in HTML. JSON in `data/` is fallback only.
2. **Single source of truth.** PostgreSQL owns votes and results. The client does not cache them in `localStorage`; `myVotes` comes from `getMyVotes()` (RLS: anon sees `{}`, logged-in user sees only their own votes).
3. **Entity separation.** `fursonas` is a persistent participant profile. `nominees` is a participation of that profile in a specific category of a specific season. One fursona can participate in multiple categories and seasons.
4. **Feature-oriented frontend.** Pages, services, features are split. One dependency direction, top-down. Admin panel is a separate entry point (`admin.html`, `features/admin/`).
5. **Security by default.** Authorization is enforced in PostgreSQL via RLS and RPCs. Client code is untrusted. UI may hide buttons, but protection lives on the server. The `is_admin()` check in `admin-app.js` is UX-only.
6. **Static hosting.** GitHub Pages serves static files only. `sb_secret_...` (former `service_role`), OAuth secrets, and database password never enter the repo. `sb_publishable_...` in `config.js` **is safe to commit** — it ends up in the browser, protection is RLS.
7. **Immutable vote.** After a successful write, a vote cannot be changed or retracted. Enforced in the schema and RPC, not in the UI.
8. **Reproducibility.** Schema is built from migrations from scratch via `supabase db reset`. Tests run on a clean DB in CI.
9. **Audit trail.** Every admin action (`admin_*` RPC, `publish_season_results`) writes to `admin_audit_log`.

---

## 4. Application layers

```

┌─────────────────────────────────────────────────────────┐
│                 Browser (frontend)                      │
│                                                         │
│   entry points:                                         │
│     index.html → app.js (public)                        │
│     admin.html → features/admin/admin-app.js (admin)    │
│                                                         │
│   app.js                                                │
│     └── pages/*│
│           └── features/*                                │
│                 └── services/*│
│                       └── core/*                        │
│                                                         │
└─────────────────────────┬───────────────────────────────┘
                          │ HTTPS (publishable key)
                          ▼
┌─────────────────────────────────────────────────────────┐
│                  Supabase (backend)                     │
│                                                         │
│   Kong (API Gateway)                                    │
│     ├── PostgREST                                       │
│     │     └── PostgreSQL                                │
│     │           ├── tables + RLS                        │
│     │           ├── RPC (cast_vote, admin_*, publish_*) │
│     │           ├── views (public_vote_results,         │
│     │           │           season_ceremony)            │
│     │           └── triggers                            │
│     ├── Auth (GoTrue)                                   │
│     ├── Storage (S3)                                    │
│     └── Edge Functions (Deno) — as the project grows    │
│                                                         │
└─────────────────────────────────────────────────────────┘
                          ▲
                          │ CI
┌─────────────────────────┴───────────────────────────────┐
│                GitHub Actions                           │
│   db-tests.yml — pgTAP on a clean DB                    │
└─────────────────────────────────────────────────────────┘

```

### Frontend

- `assets/js/app.js` — public composition root: load config + season, init auth widget, `getMyVotes()` before render, hash routing (`#home`, `#nominations`, `#results`, `#about`).
- `assets/js/core/` — infrastructure: `data.js` (JSON fallback), `navigation.js` (menu, hashchange).
- `assets/js/services/` — backend access. **Only place that calls `supabase.from(...)` and `supabase.rpc(...)`.**
  - `supabase.js` — client, `isSupabaseConfigured`.
  - `season-repository.js` — `getActiveSeason()`, `getSeasonByYear()`; JSON fallback.
  - `vote-service.js` — `castVote()`, `getMyVotes()`, `signOut()`, `signInWithProvider()`.
  - `results-repository.js` — `getPublicResults()`, `isResultsPublished()`.
  - `admin-repository.js` — 17 `admin_*` RPC wrappers plus `adminVoteResults`, `adminPublishSeason`.
- `assets/js/features/` — user flows:
  - `nomination-list.js` — nominee cards, category expansion.
  - `voting.js` — `castVote`, `mapVoteError`, vote dialog.
  - `auth/auth-widget.js` — email/password sign in/up/out via styled `<dialog>`; reloads on `SIGNED_IN` / `SIGNED_OUT`.
  - `admin/admin-app.js` — auth gate, hash router (`#seasons`, `#seasons/:filter`, `#season/:id`, `#fursonas`, `#fursona/:id`, `#publish/:id`), delegated handlers.
  - `admin/admin-page.js` — pure render functions.
- `assets/js/pages/` — route-level composition: `pages.js` (home), `results.js` (results page).

### Backend

- **PostgreSQL** — structured data, relations, constraints.
- **RLS** — row-level protection.
- **RPCs** — atomic operations: voting, result publication, admin actions.
- **Triggers** — invariants: role change guard, deletion guard when votes exist, auto-create profile on signup, `updated_at`.
- **Views** — public aggregates with `security_barrier` (`public_vote_results`), season ceremony as JSONB (`season_ceremony`).
- **Auth (GoTrue)** — user and staff identification.
- **Storage** — images (avatars, banners, galleries), bucket `furwards-media`.
- **Edge Functions** — future integrations: Telegram OIDC, CAPTCHA, rate limiting, CSV export.

### CI

- `.github/workflows/db-tests.yml` — pgTAP on a clean DB when `supabase/**` changes.
- Guarantees migrations apply from scratch without manual edits.

---

## 5. Import rules

Dependency direction — strictly top-down:

```

app.js  ──►  pages/*──►  features/*  ──►  services/*──►  core/*

```

- `core/*` imports nothing from `features/`, `pages/`, `services/`.
- `services/*` imports `core/*` (e.g. `data.js` in `season-repository.js`) and `services/supabase.js`.
- `features/*` imports `services/*` (e.g. `vote-service.js` in `voting.js`, `supabase.js` in `auth-widget.js`, `admin-repository.js` in `features/admin/admin-app.js`).
- `pages/*` — pure HTML render functions, no runtime imports.
- `app.js` imports `core/*`, `pages/*`, `services/*`, `features/*` (some via dynamic `await import(...)`).

If `core/data.js` imports `vote-service.js` — something is wrong.

**Admin exception:** `features/admin/admin-app.js` imports `supabase.js` directly (for `getSession()` and `is_admin()`). That is auth gating for the UI, not business logic; protection stays on the server.

---

## 6. Domain model

```

profiles ──── N votes
                │
seasons 1 ─── N categories 1 ─── N nominees N ─── 1 fursonas
  │                                    │               │
  │ (venue_*, ceremony_*)             │               ├── N social_links
  │                                    │               └── N gallery_items
  │                                    │
  └── N votes                          └── N votes

```

- `profiles` — user account (1:1 with `auth.users`), holds the role.
- `seasons` — year, status, voting window, venue fields (`venue_kind`, `venue_name`, `venue_address`, `venue_city`, `venue_country_code`, `venue_url`, `ceremony_starts_at`, `ceremony_ends_at`), `results_published_at`.
- `categories` — nominations inside a season, including `banner_url` and `is_active`.
- `fursonas` — persistent participant profile (can participate in multiple seasons).
- `nominees` — participation of a fursona in a season's category; join entity.
- `votes` — user's vote for a nominee in a season's category.
- `social_links`, `gallery_items` — profile media.
- `admin_audit_log` — history of admin actions.

Key constraints:

- `votes (season_id, category_id, voter_id) UNIQUE` — one vote per user per category.
- `nominees (season_id, category_id, fursona_id) UNIQUE` — a fursona cannot appear twice in the same category of a season.
- `nominees (id, season_id, category_id) UNIQUE` — composite FK target for `votes`.
- `votes.nominee_fk (nominee_id, season_id, category_id)` → `nominees(id, season_id, category_id)` — cannot vote for a nominee from another category or season.
- `seasons` — `voting_ends_at > voting_starts_at`, `ceremony_ends_at > ceremony_starts_at` when both are set; URL and ISO 3166-1 alpha-2 country-code formats.

---

## 7. Voting

### Rules

- **One immutable vote.** A user votes once per season's category. After a successful write, the vote cannot be changed or retracted.
- **Single write path — `cast_vote` RPC.**
- **Direct `INSERT/UPDATE/DELETE` on `votes` from the browser is forbidden by RLS.**
- **Voting window enforced server-side** via `now()`, not the browser clock.
- **The season row is locked** (`for share`) during validation and insert, so an admin cannot close voting between the check and the write.

Full `cast_vote` SQLSTATE table — see [BACKEND_IMPLEMENTATION.md](./BACKEND_IMPLEMENTATION.md) §1.

> **Anon and `cast_vote`:** `revoke all ... from anon` in the migration. PostgREST returns `permission denied for function cast_vote` (401) **before** the function body runs — `raise exception 'Authentication required'` is never reached. Frontend (`mapVoteError` in `voting.js`) recognizes `permission denied` and `Could not find the function` and shows "Sign in to vote." Do not `grant execute ... to anon` without a reason — that opens voting to unauthenticated users.

### Result visibility

| Actor | Sees | Via |
| --- | --- | --- |
| Anon | Nothing | — |
| `voter` (own vote) | Own vote only | `votes` RLS: `voter_id = auth.uid()` |
| `voter` (during voting) | Nothing about results | — |
| `voter` (after publish) | Public aggregates | `public_vote_results` |
| `admin` (during voting) | Live counts | `admin_vote_results()` |
| `admin` (always) | All votes | `votes` RLS: `is_admin()` |

Public results become visible only when:

- `seasons.status IN ('completed', 'archived')`, **and**
- `seasons.results_published_at IS NOT NULL`.

`results_published_at` is set explicitly by an admin via `publish_season_results()`. It is **not** set when voting starts.

### What the model does **not** solve

- **Sybil attacks** — mass account registration. CAPTCHA, rate limiting, and admission rules are needed.
- **Automated attacks** — rate limiting before `cast_vote`.
- **OAuth provider compromise** — outside our control.

Add CAPTCHA and rate limiting before public launch. Don't promise absolute protection — it's impossible.

---

## 8. Roles

Two roles:

| Role | Capabilities |
| --- | --- |
| `voter` | View active seasons, categories, nominees. Vote. View own profile and vote history. |
| `admin` | Everything `voter` can, plus: manage seasons, categories, nominees, fursonas, media. Live stats. Publish results. |

Enum value `moderator` remains for migration compatibility but **grants no privileges**: `is_staff()` returns `true` only for `admin`. Do not offer `moderator` in the UI and do not assign it to users.

### First admin

Promoted manually via Supabase SQL Editor. A direct `UPDATE` fails: `protect_profile_role` checks `is_admin()`, and in SQL Editor `auth.uid()` is `null` → `is_admin()` is `false` → exception.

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

`session_replication_role = replica` disables user triggers for the transaction (same trick in `02_rls_profiles.test.sql` and `07_admin_rpc.test.sql`).

No public admin registration. `protect_profile_role` blocks a user from raising their own role even via a direct `UPDATE` of their profile.

---

## 9. Season lifecycle

```
draft ──► nominations ──► voting ──► completed ──► archived
                                            ▲
                                            │
                                  results_published_at
                                  (set explicitly)
```

| Status | What happens |
| --- | --- |
| `draft` | Admin creates the season, adds description, categories, nominees. Not visible publicly. |
| `nominations` | Nominee list is being formed and reviewed. Publicly visible (no voting). |
| `voting` | Votes accepted. `cast_vote` works. Live stats — admin only. |
| `completed` | Votes not accepted. Admin reviews and publishes results. |
| `archived` | Season archived, available for viewing. |

Public results (`public_vote_results`) appear after `publish_season_results()`: `status = 'completed'` **and** `results_published_at IS NOT NULL`.

The admin panel also provides shortcuts that keep the invariant "only one season in `voting`": `admin_open_voting` auto-closes any other voting season and logs `season.auto_closed` to `admin_audit_log`.

---

## 10. Adding a nomination

Through the admin panel (`admin.html`):

1. Create a category in a season (`admin_create_category`).
2. Create or find a fursona profile (`admin_create_fursona` / `admin_list_fursonas`).
3. Add a nominee to the category (`admin_add_nominee`) — created with `is_approved = false`.
4. Approve the nominee (`admin_set_nominee_approved`) when it's ready for publication.

A new year = a new `seasons` row (`admin_create_season`). Categories and nominees are created for the new season; existing `fursonas` are reused.

All actions go to `admin_audit_log`. SQL Editor is used only when the admin panel is unavailable (e.g. first admin).

---

## 11. Project structure

```
furwards/
├── .github/
│   ├── workflows/
│   │   └── db-tests.yml           # CI: pgTAP on changes under supabase/**
│   ├── ISSUE_TEMPLATE/
│   └── pull_request_template.md
│
├── assets/
│   ├── css/
│   │   ├── main.css               # design tokens, shared styles
│   │   ├── awards.css             # public site (green theme override)
│   │   └── admin.css              # admin panel
│   ├── images/
│   └── js/
│       ├── app.js                 # public composition root
│       ├── core/                  # data.js, navigation.js
│       ├── pages/                 # pages.js (home), results.js
│       ├── features/              # user flows
│       │   ├── auth/auth-widget.js
│       │   ├── admin/             # admin panel
│       │   │   ├── admin-app.js
│       │   │   └── admin-page.js
│       │   ├── nomination-list.js
│       │   └── voting.js
│       └── services/              # supabase.js, season-repository.js,
│                                  # vote-service.js, results-repository.js,
│                                  # admin-repository.js
│
├── data/                          # JSON fallback when config.js is empty
│   ├── site.json
│   └── years/
│       └── 2026.json
│
├── docs/
│   ├── ARCHITECTURE.md            # this file
│   ├── BACKEND_IMPLEMENTATION.md
│   ├── CONTENT_GUIDE.md
│   └── DATABASE.md
│
├── supabase/
│   ├── config.toml
│   ├── migrations/                # schema, RLS, RPCs, triggers, views
│   ├── seed/
│   │   └── seed.sql
│   └── tests/
│       └── database/              # pgTAP tests
│
├── Dockerfile                     # Nginx image for frontend
├── nginx.conf                     # Cache-Control: no-store for .js/.css/.html (local)
├── compose.yaml                   # local frontend
├── Makefile                       # make up / down / frontend / backend / db-reset
├── config.js                      # public frontend config
├── admin.html                     # admin panel entry point, noindex
├── index.html
├── CHANGELOG.md
├── CONTRIBUTING.md
├── SECURITY.md
├── README.md
└── LICENSE
```

### `supabase/` — backend

```
supabase/
├── config.toml
├── migrations/
│   ├── 20261124000000_bootstrap_extensions.sql
│   ├── 20261125000000_initial_schema.sql
│   ├── 20261125000001_votes_immutable_and_results.sql
│   ├── 20261125000002_staff_and_visibility.sql
│   ├── 20261125000003_delete_protection.sql
│   ├── 20261125000004_publication.sql
│   ├── 20261125000005_updated_at_triggers.sql
│   ├── 20261125000006_handle_new_user.sql
│   ├── 20261125000007_admin_audit_log.sql
│   ├── 20261226000000_venue_and_banner.sql
│   ├── 20261226000001_admin_rpc.sql
│   └── 20261226000002_admin_voting_control.sql
├── seed/
│   └── seed.sql
└── tests/
    └── database/
        ├── 01_schema.test.sql
        ├── 02_rls_profiles.test.sql
        ├── 03_cast_vote.test.sql
        ├── 04_results_visibility.test.sql
        ├── 05_deletion_guards.test.sql
        ├── 06_admin_publish.test.sql
        ├── 07_admin_rpc.test.sql
        └── 08_admin_voting.test.sql
```

Rules:

- Migrations apply in lexicographic order of names. **Do not rename** already-applied files.
- New migration — new file `YYYYMMDDHHMMSS_<description>.sql` (14 digits).
- `version` in `schema_migrations` is the first 14 digits of the filename; two files with the same timestamp → `23505`.
- Schema changes — **only** via new migration. Do not rewrite applied migrations.
- New extensions (`pgtap`, `pgcrypto`, …) — bootstrap migration or a new one dated before the rest.
- New table with user data — **must** have RLS and tests.
- New RPC — `revoke ... from anon`, `grant ... to authenticated`, and tests.
- New `admin_*` RPC — `is_admin()` check (42501), `admin_audit_log` write, test in `07_admin_rpc.test.sql` or a new file.

---

## 12. Environments

| Environment | Frontend | Backend | DB |
| --- | --- | --- | --- |
| Local dev | `make up` → Nginx on `:8080` | `supabase start` → Kong on `:54321` | PostgreSQL on `:54322` |
| Fallback (JSON) | `python3 -m http.server 8000` or nginx with empty `config.js` | not used | JSON in `data/` |
| Production | GitHub Pages / Cloudflare Pages | Supabase project | managed PostgreSQL |

### Local dev

```bash
make up
# or
supabase start
supabase db reset --no-seed
supabase test db
```

### Production

- Frontend deployed to GitHub Pages / Cloudflare Pages.
- Backend — Supabase project. **Two projects recommended** — staging and production.
- Migrations — `supabase db push` (staging first, then production).
- Secrets — GitHub Actions Secrets and Supabase Secrets.

---

## 13. Testing

- **pgTAP tests** in `supabase/tests/database/` — 8 files / 78 tests.
- **Run:** `supabase db reset --no-seed && supabase test db`.
- **CI:** `.github/workflows/db-tests.yml` — on every push/PR touching `supabase/**`.
- **Covered:** schema, RLS, `cast_vote`, result visibility, deletion guards, publication, `admin_*` RPCs (permissions, audit log, validation), voting control (auto-close, close, archive, unpublish, fursona participation).

Writing new tests — see [CONTRIBUTING.md](../CONTRIBUTING.md).

---

## 14. Code conventions

### Frontend

- ES modules and `import`/`export`. No bundlers unless strictly necessary.
- Business logic — **SQL only** (migrations + RPCs + RLS). The frontend does not contain voting rules.
- Supabase access — **only** in `assets/js/services/`. Never call `supabase.from(...)` from `features/` or `pages/`.
- Admin panel — **separate entry point** (`admin.html`, `assets/js/features/admin/`). Do not mix with public `app.js`. All writes go through `admin_*` RPCs from `services/admin-repository.js`; a direct `supabase.from(...).insert()` from the admin panel is forbidden (no audit trail, no validation). The `getSession()` + `is_admin()` check in `admin-app.js` is the one documented exception to "Supabase only in `services/`" — it's auth gating for the UI.
- Vote state — in the DB, not in `localStorage`. `myVotes` comes from `getMyVotes()` and is passed to `initNominationList` / `initVoting`. Writes — only via `castVote()` (RPC).
- UI may hide buttons for `voter`, but protection lives in RLS and RPCs.
- User data is escaped before HTML insertion (`escapeHtml`). `innerHTML` with unescaped input is a blocker.
- Use stable IDs and slugs; do not join by display names.
- No secrets in `config.js` or frontend code. Only `sb_publishable_...` (former `anon`) is allowed; `sb_secret_...` (former `service_role`) — never.

### Backend

- Schema changes — new migration only.
- New table → RLS → tests.
- New RPC → `revoke ... from anon`, `grant ... to authenticated` → tests.
- Do not rewrite applied migrations — write a new one.
- Do not use `sb_secret_...` / `service_role` in the frontend.
- `admin_audit_log` — for admin actions. Every `admin_*` RPC and `publish_season_results` must write to it.

### Tests

- Tests are isolated: `begin ... rollback`, fixtures created inside the transaction.
- Role switching — `set local role authenticated;` + `set local request.jwt.claims = '{"sub":"...","role":"authenticated"}';`.
- Admin promotion in setup — `set local session_replication_role = replica;` (bypasses `protect_profile_role`).
- `throws_ok` — 4-arg form with exact message.
- Tests do not depend on execution order.

---

## 15. Adding features

| Feature | Frontend | Backend | Status |
| --- | --- | --- | --- |
| Auth (email/password) | `features/auth/auth-widget.js`, `services/supabase.js` | Supabase Auth (email provider) | ✅ done |
| Voting | `features/voting.js`, `services/vote-service.js` | `cast_vote()`, `votes` RLS | ✅ done |
| Season read | `services/season-repository.js` | RLS on `seasons` / `categories` / `nominees` | ✅ done |
| Public results | `pages/results.js`, `services/results-repository.js` | `public_vote_results` | ✅ done |
| Admin: seasons | `features/admin/admin-app.js`, `admin-page.js` | `admin_create_season`, `admin_update_season`, `admin_list_seasons`, `admin_get_season` | ✅ done |
| Admin: categories | `features/admin/admin-page.js` | `admin_create_category`, `admin_update_category` | ✅ done |
| Admin: nominees | `features/admin/admin-page.js` | `admin_add_nominee`, `admin_set_nominee_approved`, `admin_delete_nominee` | ✅ done |
| Admin: fursonas | `features/admin/admin-page.js` | `admin_create_fursona`, `admin_update_fursona`, `admin_list_fursonas` | ✅ done |
| Admin: voting control | `features/admin/admin-app.js` (quick actions) | `admin_open_voting`, `admin_close_voting`, `admin_archive_season`, `admin_unpublish_results` | ✅ done |
| Admin: fursona participation | `features/admin/admin-page.js` (`#fursona/:id`) | `admin_get_fursona_participation` | ✅ done |
| Admin: season filter | `features/admin/admin-app.js` (`#seasons/:filter`) | — | ✅ done |
| Admin: results publish | `features/admin/admin-app.js` (`#publish/:id`) | `publish_season_results()` | ✅ done |
| Admin: live stats | `features/admin/admin-page.js` (`renderPublish`) | `admin_vote_results()` | ✅ done |
| Auth (Discord) | `features/auth/` — `signInWithOAuth({ provider: "discord" })` | Supabase Auth + Discord provider | planned |
| Auth (Telegram) | `features/auth/` | Edge Function `functions/telegram-oidc/` | planned |
| Fursona profile page | `pages/profile.js` → `features/profile/` | schema ready | planned |
| Media upload | `features/admin/media/`, `services/media-repository.js` | Storage bucket `furwards-media` | planned |
| CAPTCHA | `features/voting/voting.js` — call Edge Function before `cast_vote` | Edge Function `functions/verify-captcha/` | planned |
| Rate limiting | — | Edge Function or Cloudflare Worker | planned |
| CSV export | `features/admin/admin-page.js` | Edge Function `functions/export-results/` | planned |
