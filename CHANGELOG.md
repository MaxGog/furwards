# Changelog

All notable changes to this project are documented here.

Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
project follows [Semantic Versioning](https://semver.org/).

> Historical entries `[0.1.0]`–`[0.3.0]` are preserved in the original
> language (Russian). Entries from `[0.4.0]` onward are in English to
> match the rest of the documentation.

## [Unreleased]

### Changed

**React frontend migration**

- Replaced the Vanilla JS entry points with a React 19 + TypeScript application built by Vite.
- Added HashRouter routes for the public site, results page, and protected admin workspace.
- Migrated Supabase access into typed frontend service modules and moved browser configuration to Vite environment variables.
- Rebuilt public navigation, authentication, category browsing, immutable voting, public results, and admin workflows as React components.
- Moved fallback JSON and static images into `frontend/public/`.
- Reworked Docker to build the Vite app and serve the static output through Nginx.
- Added GitHub Pages build/deploy workflow and updated architecture, content, security, and contribution documentation.
- Kept Supabase migrations, RLS policies, RPC contracts, and database tests unchanged.

### Removed

- Removed the legacy standalone `index.html`, `admin.html`, `config.js`, and Vanilla JS/CSS frontend from the active application.

## [0.4.0] - 2026-12-26

### Added

**Frontend ↔ Supabase integration**

- `assets/js/services/supabase.js` — client (`@supabase/supabase-js@2`, ESM via jsDelivr)
- `assets/js/services/season-repository.js` — reads season, categories, nominees; JSON fallback if `config.js` is empty
- `assets/js/services/vote-service.js` — `castVote()` (RPC `cast_vote`), `getMyVotes()`, `signOut()`, `signInWithProvider()`
- `assets/js/services/results-repository.js` — `getPublicResults()`, `isResultsPublished()`
- `assets/js/features/auth/auth-widget.js` — email/password sign in / up / out via styled `<dialog>`; reloads page on `SIGNED_IN` / `SIGNED_OUT`
- `assets/js/features/voting.js` — voting via `cast_vote` RPC; `mapVoteError` covers all SQLSTATE cases + `permission denied` / `Could not find the function` (PostgREST rejects anon before the function body runs)
- `assets/js/features/nomination-list.js` — card state comes from `myVotes` (not `localStorage`)
- `assets/js/app.js` — `getMyVotes()` before render, `myVotes` passed into `initNominationList` / `initVoting`
- `config.js` — local `supabaseUrl` and publishable key (`sb_publishable_...`), `authProvider: "email"`
- `index.html` — `#auth-slot` in header, `<dialog id="auth-dialog">`, results nav link

**Public results page**

- `assets/js/pages/results.js` — `renderResultsPage`: table sorted by `vote_count`, winner highlight, "not published yet" state
- `assets/js/app.js` — `#results` hash route
- `assets/css/awards.css` — result table styles

**Admin panel** — separate entry point (`<meta name="robots" content="noindex">`)

- `admin.html`, `assets/css/admin.css`
- `assets/js/features/admin/admin-app.js` — session check (`getSession()` + `is_admin()` RPC), hash router, delegated handlers
- `assets/js/features/admin/admin-page.js` — render functions
- `assets/js/services/admin-repository.js` — all operations go through `supabase.rpc("admin_*")`
- Routes: `#seasons` (list + status filter chips), `#season/:id` (edit, quick actions, categories accordion), `#fursonas`, `#fursona/:id` (participation across seasons), `#publish/:id` (live counts + publish)
- Quick actions: open voting (duration prompt, auto-closes currently voting season), close voting, archive, unpublish
- Cross-links: admin ↔ site, nominee → fursona, fursona → season

**Database** — migration `20261226000000_venue_and_banner.sql`

- `categories.banner_url`
- `seasons` venue/ceremony fields: `venue_kind` (enum `online`/`offline`/`hybrid`), `venue_name`, `venue_address`, `venue_city`, `venue_country_code`, `venue_url`, `ceremony_starts_at`, `ceremony_ends_at`
- View `season_ceremony` (JSONB, `security_barrier`)

**Database** — migration `20261226000001_admin_rpc.sql`

- Read: `admin_list_seasons`, `admin_get_season`, `admin_list_fursonas`
- Season writes: `admin_create_season`, `admin_update_season` (requires `voting_ends_at` when `status = 'voting'`)
- Category writes: `admin_create_category`, `admin_update_category`
- Nominee writes: `admin_add_nominee` (creates with `is_approved = false`), `admin_set_nominee_approved`, `admin_delete_nominee`
- Fursona writes: `admin_create_fursona`, `admin_update_fursona`
- All check `is_admin()`, write `admin_audit_log`, `revoke ... from anon`, `grant ... to authenticated`
- `publish_season_results` redefined to write an audit row (`season.publish`)

**Database** — migration `20261226000002_admin_voting_control.sql`

- `admin_open_voting(season_id, duration_days = 7)` — starts voting window, auto-closes any other voting season, resets `results_published_at`
- `admin_close_voting(season_id)` — voting → completed
- `admin_archive_season(season_id)` — voting/completed → archived
- `admin_unpublish_results(season_id)` — resets `results_published_at`
- `admin_get_fursona_participation(fursona_id)` — nominations across seasons for one fursona

**Tests**

- `supabase/tests/database/07_admin_rpc.test.sql` (16 tests)
- `supabase/tests/database/08_admin_voting.test.sql` (20 tests)
- Total: 8 files, 78 tests (was 7 files, 58 tests at 0.3.0)

### Changed

- **Voting no longer uses `localStorage`.** `votes` table is the source of truth; card state comes from `getMyVotes()` via RLS (`{}` for anon, own votes for a logged-in user)
- **Migrations reorganized** — 14-digit timestamps, one concern per file
  - `202612250002_schema_review.sql` split into `20261125000002_staff_and_visibility.sql`, `20261125000003_delete_protection.sql`, `20261125000004_publication.sql`, `20261125000005_updated_at_triggers.sql`, `20261125000007_admin_audit_log.sql`
  - `handle_new_user` consolidated into `20261125000006_handle_new_user.sql` (md5 fallback)
  - `202612250000_pgtap.sql` merged into `20261124000000_bootstrap_extensions.sql` together with `pgcrypto`
  - `public_vote_results` and `admin_vote_results` defined once (final versions)
- `season-repository.js` — `getActiveSeason()` and `getSeasonByYear()` use `.maybeSingle()`; empty `seasons` table (e.g. after `db reset --no-seed`) gives a readable error instead of `PGRST116`
- `app.js` — `catch` handler shows a contextual message ("No active season" / "Supabase not configured") instead of "Check JSON files in data/"
- CSS cleanup — unified color tokens, removed dead classes
  - `main.css` — semantic tokens in `:root` (`--accent-hover`, `--accent-soft`, `--accent-on`, `--danger*`, `--warn*`, `--dialog-bg`, …); yellow defaults for base theme; `awards.css` overrides to green; removed unused `.feature-*`, `.category-*`, `.nominee-*`, `.social-*`, `.gallery-*`, `.search-input`, `.filter-select`, `.toolbar`, `.results-row`
  - `awards.css` — same tokens; fixed `.result-row.is-winner` background (was yellow from old palette); fixed duplicated `.fursona-name-fallback`; single `@media (max-width: 640px)` block
  - `admin.css` — same tokens; dropped local `--admin-*` set; fixed mobile sidebar (`margin-left: auto` on `.admin-sidebar-footer`, not `.admin-logout`); hidden scrollbar on horizontal mobile sidebar; `focus-visible` for all interactive elements; `prefers-reduced-motion`; `admin-toast` slide-in
- Documentation rewritten to reflect new features:
  - `README.md` — tightened from ~500 to ~230 lines; features-first structure; known limitations call-out
  - `SECURITY.md` — tightened from ~330 to ~150 lines; scope/checklist updated; first-admin recipe documented (`session_replication_role = replica`)
  - `ARCHITECTURE.md`, `BACKEND_IMPLEMENTATION.md`, `DATABASE.md`, `CONTENT_GUIDE.md` — updated to reflect admin panel, results page, voting control, 12 migrations, 17 admin RPCs, 8/78 tests
  - Key names updated to new Supabase CLI: `service_role` → `secret` (`sb_secret_...`), `anon` → `publishable` (`sb_publishable_...`)

### Removed

- `assets/js/core/storage.js` — localStorage demo votes no longer used
- `docs/DEMO.md` — content merged into README "Fallback" section
- Dead CSS classes from `main.css`: `.feature-*`, `.category-*`, `.nominee-*`, `.nominee-portrait`, `.nominee-avatar`, `.nominee-gallery`, `.gallery-thumb`, `.social-links`, `.social-chip`, `.search-input`, `.filter-select`, `.toolbar`, `.results-row`, `.text-link`, `.tag`, `.notice`, `.empty-state`, `.info-panel`, `.section`

### Fixed

- `voting.js` — `TypeError: Cannot read properties of null` on `.vote-label`, `#vote-status`, `spinner`, `successMark`, `dialogStatus`, `closeButton` (null checks added)
- Anonymous vote attempt showed "Не удалось отправить голос. Попробуйте ещё раз." — `mapVoteError` now recognizes `permission denied` and `Could not find the function` from PostgREST and shows "Войдите, чтобы проголосовать."
- After logout, cards stayed in "Голос учтён" state — `auth-widget.js` reloads on `SIGNED_OUT`, `getMyVotes()` returns `{}` for anon
- Removed client-side `getUser()` check from `vote-service.js` — without a session it returned `AuthSessionMissingError` with a message `mapVoteError` did not handle. Now the RPC returns `permission denied` → correct mapping
- `PGRST116` when `seasons` table is empty — see `.maybeSingle()` above
- Admin "No access" screen now shows the logged-in email and the exact SQL to run for promotion (`renderNoAccess(email)`)
- `08_admin_voting.test.sql` — VALUES length mismatch in multi-row `INSERT ... seasons` (second row was missing `voting_starts_at`/`voting_ends_at`); Postgres rejects with "VALUES lists must all be the same length"

### Security

- `admin_*` RPCs follow the `is_admin()` + `admin_audit_log` pattern (17 RPCs across 2 migrations); `revoke ... from anon`, `grant ... to authenticated`
- First admin promotion documented as requiring `session_replication_role = replica` — a direct `UPDATE` from SQL Editor fails because `auth.uid()` is `null` there and `protect_profile_role` blocks the change

## [0.3.0] - 2026-12-25

### Added

- pgTAP-тесты для БД: 6 файлов, 42 теста (схема, RLS, `cast_vote`, видимость результатов, запрет удаления, публикация).
- GitHub Actions workflow `db-tests.yml` — прогон pgTAP на чистом стеке при изменениях `supabase/**`.
- Миграция `202612250000_pgtap.sql` — расширение `pgtap` в схеме `extensions`.
- Миграция `202612250002_schema_review.sql`: `publish_season_results()`, `admin_audit_log`, `prevent_delete_with_votes`, `set_updated_at`, `public_vote_results` с `security_barrier`, политики на активные категории и одобренных номинантов.
- Миграция `202612250003_fix_handle_new_user.sql` — fallback username через `md5` вместо префикса UUID.
- `LICENSE` (MIT).

### Changed

- `cast_vote()`: голос стал неизменяемым — только `INSERT`, без `UPDATE`. Повторный голос возвращает `23505`, первоначальный выбор сохраняется.
- Результаты во время голосования доступны только администратору через `admin_vote_results()`; публичные агрегаты — только после `publish_season_results()` (`status IN ('completed','archived')` и `results_published_at IS NOT NULL`).
- Роли сведены к двум: `voter` и `admin`. Значение `moderator` остаётся в enum для совместимости миграций, но не привилегий не даёт.
- `is_staff()` возвращает `true` только для `admin`.
- `is_admin()` доступна для `anon` (безопасна: без `auth.uid()` возвращает `false`).
- Storage: bucket `furwards-media`, запись (insert/update/delete) — только для `admin`.
- `README.md`, `SECURITY.md`, `ARCHITECTURE.md`, `BACKEND_IMPLEMENTATION.md`, `CONTENT_GUIDE.md`, `DATABASE.md`, `DEMO.md` — переписаны и синхронизированы с текущим состоянием схемы, тестов и CI.

### Fixed

- `handle_new_user`: коллизия `username` при UUID с общим префиксом (fallback заменён на `md5`).
- `public_vote_results`: скрытие результатов до `results_published_at` (ранее view мог показать строки до завершения сезона).
- `is_staff()`: убрана привилегия у `moderator`.

### Security

- `public_vote_results` получил `security_barrier = true` — защита от обхода RLS через view.
- `admin_audit_log` — таблица для истории административных действий, `select` только для `admin`.
- Триггер `prevent_delete_with_votes` — запрет удаления сезона/категории/номинанта, если по ним уже есть голоса.

## [0.2.0] - 2026-11-25

### Added

- Документация архитектуры, базы данных и наполнения профилей.
- PostgreSQL schema для сезонов, категорий, fursonas, социальных ссылок, галерей, номинантов и голосов.
- Supabase Auth/Storage policies и RPC `cast_vote`.
- Supabase repositories для сезонов, голосования и базовых операций администратора.
- Поддержка аватарок, социальных ссылок и мини-галереи в карточках номинантов.
- Шаблоны contribution и security документации.

### Notes

- Административная панель и полноценная страница профиля ещё не реализованы.
- Перед production запуском требуется настройка Supabase и тестирование безопасности.

## [0.1.0] - 2026-11-25

- Первоначальная структура статического сайта и JSON demo data.
