# Changelog

Все заметные изменения проекта фиксируются здесь.

Формат основан на [Keep a Changelog](https://keepachangelog.com/ru/1.1.0/),
проект придерживается [Semantic Versioning](https://semver.org/lang/ru/).

## [Unreleased]

### Added

- Frontend подключён к Supabase:
  - `assets/js/services/supabase.js` — клиент `@supabase/supabase-js@2` (ESM через jsDelivr).
  - `assets/js/services/season-repository.js` — чтение сезона, категорий, номинантов; JSON fallback при пустом `config.js`.
  - `assets/js/services/vote-service.js` — `castVote()` (RPC `cast_vote`), `getMyVotes()`, `signOut()`.
  - `assets/js/features/auth/auth-widget.js` — email/password sign in / sign up / sign out; reload на `SIGNED_IN` / `SIGNED_OUT`.
- `assets/js/features/voting.js` — голос через RPC `cast_vote`; `mapVoteError` покрывает все SQLSTATE + `permission denied` / `Could not find the function` (PostgREST блокирует анонима из-за `revoke from anon`).
- `assets/js/features/nomination-list.js` — состояние карточек из `myVotes` (не `localStorage`); null-check на `.vote-label`, `#vote-status`, `spinner`, `successMark`, `dialogStatus`, `closeButton`.
- `assets/js/app.js` — `getMyVotes()` перед рендером; `myVotes` передаётся в `initNominationList` / `initVoting`; одноразовая очистка `furwards:v1:*` из `localStorage`.
- `config.js` — локальные `supabaseUrl` и publishable key (`sb_publishable_...`); `authProvider: "email"`.
- `index.html` — `#auth-slot` в шапке; удалён Cloudflare beacon (не нужен локально, даёт CORS-ошибку).
- Миграция `20261226000000_venue_and_banner.sql`: `categories.banner_url`; venue-поля на `seasons` (`venue_kind`, `venue_name`, `venue_address`, `venue_city`, `venue_country_code`, `venue_url`, `ceremony_starts_at`, `ceremony_ends_at`); enum `venue_kind`; view `season_ceremony`.
- Документация синхронизирована с интегрированным frontend: `README.md`, `SECURITY.md`, `ARCHITECTURE.md`, `DEMO.md`, `CONTENT_GUIDE.md`, `DATABASE.md`.
- `admin_* RPC`, миграция `20261226000001_admin_rpc.sql`
- Миграция `20261226000001_admin_rpc.sql`: `admin_*` RPC —
  `admin_list_seasons`, `admin_get_season`, `admin_list_fursonas`,
  `admin_create_season`, `admin_update_season`,
  `admin_create_category`, `admin_update_category`,
  `admin_add_nominee`, `admin_set_nominee_approved`, `admin_delete_nominee`,
  `admin_create_fursona`, `admin_update_fursona`.
- `publish_season_results` переопределена: пишет запись в `admin_audit_log`
  (ранее RPC была admin-only, но audit не вела).
- Админ-панель (`admin.html`, `assets/css/admin.css`,
  `assets/js/admin/admin-app.js`, `assets/js/admin/admin-page.js`):
  - список всех сезонов, включая `draft` / `archived`;
  - форма редактирования сезона (статус, окно голосования, venue/ceremony);
  - CRUD категорий, добавление и одобрение номинантов;
  - CRUD фурсон;
  - публикация результатов и live-статистика.
- `assets/js/services/admin-repository.js` переписан: все операции идут
  через `supabase.rpc("admin_*")` вместо прямых `insert`/`update`.
- `admin-app.js`: `ensureAdmin()` проверяет сессию через `getSession()`
  и роль через RPC `is_admin()`. Роутер `#seasons`, `#season/:id`,
  `#fursonas`, `#publish/:id`.
- `admin-page.js`: чистые функции рендеринга (`renderLogin`,
  `renderNoAccess`, `renderSeasonsList`, `renderSeasonDetail`,
  `renderFursonasList`, `renderPublish`).

### Changed

- Голосование больше не использует `localStorage`. Источник истины — таблица `votes`; состояние карточек приходит из `getMyVotes()` (RLS: аноним видит `{}`, залогиненный — только свои голоса).
- Миграции реорганизованы: 14-значные timestamp-имена, один concern на файл.
  - `202612250002_schema_review.sql` разбит на `20261125000002_staff_and_visibility.sql`, `20261125000003_delete_protection.sql`, `20261125000004_publication.sql`, `20261125000005_updated_at_triggers.sql`, `20261125000007_admin_audit_log.sql`.
  - `handle_new_user` сведён в один файл `20261125000006_handle_new_user.sql` (финальная md5-версия; промежуточные удалены).
  - `202612250000_pgtap.sql` перенесён в `20261124000000_bootstrap_extensions.sql` вместе с `pgcrypto`.
  - `public_vote_results` и `admin_vote_results` определяются один раз (финальные версии).
- `README.md` — «Готово» пополнено (Supabase Auth, `cast_vote`, `getMyVotes`); «В работе» очищено; публичная страница результатов помечена как следующий приоритет.
- `SECURITY.md` — терминология ключей приведена к новой версии Supabase CLI: `service_role` → `secret` (`sb_secret_...`), `anon` → `publishable` (`sb_publishable_...`); добавлены правила про `revoke from anon` на `cast_vote`, `getMyVotes` для анонима, сессию Auth в `localStorage`, `enable_confirmations`, `.gitignore` для `supabase/snippets/`.
- `DEMO.md` — переписан как «Fallback-режим» (JSON без голосования), а не «текущий режим frontend».
- `CONTENT_GUIDE.md` — Supabase основной способ ведения контента, JSON — fallback.
- `DATABASE.md` — список миграций и объектов приведён к реальному дереву; добавлены venue-поля, `banner_url`, `season_ceremony`.
- `season-repository.js`: `getActiveSeason()` и `getSeasonByYear()`
  используют `.maybeSingle()` вместо `.single()`. Раньше пустая таблица
  `seasons` (например, после `supabase db reset --no-seed`) давала
  `PGRST116`; теперь — читаемое сообщение «Нет активного сезона».
- `app.js`: `catch`-блок показывает контекстное сообщение
  («Нет активного сезона» / «Supabase не настроен») вместо устаревшего
  «Проверьте JSON-файлы в папке data».
- Админ-панель: `admin_update_season` требует `voting_ends_at` при
  статусе `voting` (иначе `22023`). `admin_add_nominee` создаёт
  номинанта с `is_approved = false` — нужно явно одобрить через
  `admin_set_nominee_approved`.
- `DATABASE.md`: раздел про назначение администратора — добавлен
  рабочий рецепт с `session_replication_role = replica`, потому что
  триггер `protect_profile_role` блокирует `update profiles set role='admin'`
  из SQL Editor (там `auth.uid() = null`).

### Removed

- `assets/js/core/storage.js` — localStorage-голоса demo-режима больше не используются.

### Fixed

- `voting.js`: `TypeError: Cannot read properties of null (reading 'textContent')` — null-check на `.vote-label`, `#vote-status`, `spinner`, `successMark`, `dialogStatus`, `closeButton`.
- Анонимный клик «Голосовать» больше не показывает «Не удалось отправить голос. Попробуйте ещё раз.» — `mapVoteError` распознаёт `permission denied` и `Could not find the function`, которые возвращает PostgREST из-за `revoke from anon` на `cast_vote`. Показывается «Войдите, чтобы проголосовать.».
- После logout карточки больше не показывают «Голос учтён» — `auth-widget.js` на `SIGNED_OUT` перезагружает страницу, `getMyVotes()` для анонима возвращает `{}`.
- Убрана клиентская `getUser()`-проверка в `vote-service.js`: `getUser()` без сессии возвращает `AuthSessionMissingError` с текстом, который не маппился в `mapVoteError`. Теперь RPC-путь даёт `permission denied` → корректный маппинг.
- `PGRST116` при пустой таблице `seasons` — см. `.maybeSingle()` выше.
- Админка: при отсутствии роли `admin` теперь (после доработки
  `renderNoAccess(email)`) видно, **какой** email залогинен и какой SQL
  выполнить для повышения роли. Раньше экран «Нет доступа» не подсказывал
  причину.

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
- Роли сведены к двум: `voter` и `admin`. Значение `moderator` остаётся в enum для совместимости миграций, но не даёт привилегий.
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
