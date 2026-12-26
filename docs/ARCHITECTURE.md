# Furwards — архитектура проекта

Документ описывает целевую архитектуру платформы и то, как она соотносится с текущей реализацией. Если что-то в документе расходится с кодом — прав код, а документ нужно обновить.

---

## 1. Назначение

**Furwards** (бренд **CLAY AWARDS**) — ежегодная платформа community awards для фурри-сообщества. Проект позволяет:

- администраторам создавать сезоны, номинации и профили участников;
- авторизованным пользователям голосовать за участников;
- публиковать агрегированные результаты после завершения голосования.

Проект разделён на три слоя:

- **Frontend** — статика (HTML, CSS, Vanilla JS, ES Modules), публикуется на GitHub Pages / Cloudflare Pages.
- **Backend** — Supabase: PostgreSQL, Auth, Storage, RLS, RPC и (по мере роста) Edge Functions.
- **CI** — GitHub Actions, прогоняет pgTAP-тесты на изменениях в `supabase/**`.

---

## 2. Текущее состояние

### Готово

- Статический frontend на HTML/CSS/Vanilla JS.
- Frontend подключён к Supabase:
  - `services/supabase.js` — клиент `@supabase/supabase-js@2` (ESM через jsDelivr).
  - `services/season-repository.js` — чтение сезона, категорий, номинантов; JSON fallback при пустом `config.js`. Использует `.maybeSingle()` — при пустой таблице `seasons` даёт читаемую ошибку вместо `PGRST116`.
  - `services/vote-service.js` — `castVote()` (RPC `cast_vote`), `getMyVotes()`, `signOut()`.
  - `features/auth/auth-widget.js` — email/password sign in / sign up / sign out.
- Админ-панель:
  - `admin.html` — отдельный entry point (`<meta name="robots" content="noindex">`).
  - `features/admin/admin-app.js` — auth check (`getSession()` + RPC `is_admin()`), hash-роутер (`#seasons`, `#season/:id`, `#fursonas`, `#publish/:id`), delegated handlers.
  - `features/admin/admin-page.js` — чистые функции рендеринга.
  - `services/admin-repository.js` — обёртки над `admin_*` RPC (не прямой insert).
- Схема PostgreSQL: `profiles`, `seasons`, `categories`, `fursonas`, `social_links`, `gallery_items`, `nominees`, `votes`, `admin_audit_log`.
- RLS-политики для всех таблиц с пользовательскими данными.
- RPC `cast_vote`, `admin_vote_results`, `publish_season_results`, 12 `admin_*` RPC (CRUD сезонов, категорий, номинантов, фурсон; read-функции для админки).
- View `public_vote_results` с `security_barrier`, `season_ceremony`.
- Триггеры `protect_profile_role`, `prevent_delete_with_votes`, `handle_new_user`, `set_updated_at`.
- Bucket `furwards-media` (публичное чтение, запись только staff).
- pgTAP-тесты: 7 файлов, 58 тестов.
- GitHub Actions workflow `db-tests.yml`.

### В работе

- Публичная страница результатов (`public_vote_results` после `publish_season_results`). **Следующий приоритет.**
- Загрузка медиа через UI.
- Страница профиля fursona.
- Discord OAuth вместо email/password (для продакшена).
- Telegram OIDC через Edge Function.
- CAPTCHA и rate limiting перед `cast_vote`.

### Fallback-режим

Если `config.js` пустой (нет `supabaseUrl` / `supabaseAnonKey`), frontend читает JSON из `data/` — для вёрстки без backend. Голоса в этом режиме **не работают**: `castVote` бросит ошибку «Supabase ещё не настроен». Инструкции по редактированию JSON — в [CONTENT_GUIDE.md](./CONTENT_GUIDE.md).

---

## 3. Архитектурные принципы

1. **Data-driven.** Номинации, сезоны, профили создаются в БД, а не прописываются в HTML. JSON в `data/` — только fallback.
2. **Single source of truth.** PostgreSQL — источник правды о голосах и результатах. Клиент не хранит их в `localStorage`; `myVotes` приходит из `getMyVotes()` (RLS: аноним видит `{}`, залогиненный — только свои голоса).
3. **Разделение сущностей.** `fursonas` — постоянный профиль участника. `nominees` — участие профиля в конкретной номинации конкретного сезона. Один `fursona` может участвовать в нескольких категориях и сезонах.
4. **Feature-oriented frontend.** Страницы, сервисы, фичи и общие компоненты разделены. Направление зависимостей — одно, сверху вниз. Админка — отдельный entry point (`admin.html`, `features/admin/`).
5. **Security by default.** Права проверяются в PostgreSQL через RLS и RPC. Клиентский код не считается доверенным. UI может прятать кнопки, но защита — только на сервере. Клиентская проверка `is_admin()` в `admin-app.js` — только для UX.
6. **Static hosting.** GitHub Pages раздаёт только статику. `sb_secret_...` (бывший `service_role`), OAuth secrets и database password в репозиторий не попадают. `sb_publishable_...` в `config.js` коммитить **можно** — он уходит в браузер, защита — в RLS.
7. **Иммутабельность голоса.** После успешной записи голос нельзя изменить или отозвать. Это правило зафиксировано в схеме и RPC, а не в UI.
8. **Воспроизводимость.** Схема БД применяется из миграций с нуля через `supabase db reset`. Тесты прогоняются на чистой БД в CI.
9. **Audit trail.** Все административные действия (`admin_*` RPC, `publish_season_results`) пишут запись в `admin_audit_log`.

---

## 4. Слои приложения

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
│     └── Edge Functions (Deno) — по мере роста           │
│                                                         │
└─────────────────────────────────────────────────────────┘
                          ▲
                          │ CI
┌─────────────────────────┴───────────────────────────────┐
│                GitHub Actions                           │
│   db-tests.yml — pgTAP на чистой БД                     │
└─────────────────────────────────────────────────────────┘

```

### Frontend

- `assets/js/app.js` — composition root публичного сайта: загрузка конфигурации и сезона, инициализация auth-виджета, `getMyVotes()` перед рендером, монтирование страницы.
- `assets/js/core/` — инфраструктура: `data.js` (JSON fallback), `navigation.js` (меню, hashchange).
- `assets/js/services/` — доступ к backend. **Единственное место, где живут `supabase.from(...)` и `supabase.rpc(...)`.**
  - `supabase.js` — клиент, `isSupabaseConfigured`.
  - `season-repository.js` — `getActiveSeason()`, `getSeasonByYear()`; JSON fallback при пустом `config.js`.
  - `vote-service.js` — `castVote()`, `getMyVotes()`, `signOut()`, `signInWithProvider()`.
  - `admin-repository.js` — обёртки над `admin_*` RPC: `adminListSeasons`, `adminGetSeason`, `adminListFursonas`, `adminCreateSeason`, `adminUpdateSeason`, `adminCreateCategory`, `adminUpdateCategory`, `adminAddNominee`, `adminSetNomineeApproved`, `adminDeleteNominee`, `adminCreateFursona`, `adminUpdateFursona`, `adminVoteResults`, `adminPublishSeason`.
- `assets/js/features/` — пользовательские сценарии:
  - `nomination-list.js` — карточки номинантов, открытие категории.
  - `voting.js` — `castVote`, `mapVoteError`, диалог.
  - `auth/auth-widget.js` — email/password sign in / out.
  - `admin/admin-app.js` — auth check + hash-роутер, delegated handlers.
  - `admin/admin-page.js` — чистые функции рендеринга.
- `assets/js/pages/` — route-level композиция: `pages.js` — HTML главной.
- `assets/js/shared/` — зарезервировано под переиспользуемые UI-компоненты; пока не используется.

### Backend

- **PostgreSQL** — хранит структурированные данные, связи, ограничения.
- **RLS** — построчная защита данных на уровне БД.
- **RPC-функции** — атомарные операции: голосование, публикация результатов, административные действия (`admin_*`).
- **Триггеры** — инварианты: запрет смены роли, запрет удаления сущностей с голосами, автосоздание профиля при регистрации.
- **View** — публичные агрегаты с `security_barrier` (`public_vote_results`) и церемония сезона одним JSONB (`season_ceremony`).
- **Auth (GoTrue)** — идентификация пользователя и staff.
- **Storage** — изображения: аватарки, баннеры, галереи.
- **Edge Functions** — появятся для интеграций: Telegram OIDC, CAPTCHA, rate limiting, экспорт.

### CI

- `.github/workflows/db-tests.yml` — прогон pgTAP на чистой БД при изменениях `supabase/**`.
- Гарантирует, что миграции применяются с нуля без ручных правок.

---

## 5. Правила импортов

Направление зависимостей — строго сверху вниз:

```

app.js  ──►  pages/*──►  features/*  ──►  services/*──►  core/*

```

- `core/*` не импортирует ничего из `features/`, `pages/`, `services/`.
- `services/*` импортирует `core/*` (например, `data.js` в `season-repository.js`) и `services/supabase.js`.
- `features/*` импортирует `services/*` (например, `vote-service.js` в `voting.js`, `supabase.js` в `auth-widget.js`, `admin-repository.js` в `features/admin/admin-app.js`).
- `pages/*` — чистые функции рендеринга HTML, без runtime-импортов.
- `app.js` импортирует `core/*`, `pages/*`, `services/*`, `features/*` (часть — динамически через `await import(...)`).

Если `core/data.js` импортирует `vote-service.js` — что-то пошло не так.

**Исключение для админки:** `features/admin/admin-app.js` импортирует `supabase.js` напрямую (для `getSession()` и `is_admin()`). Это auth-гейтинг UI, не бизнес-логика; защита всё равно на сервере.

---

## 6. Модель предметной области

```text
profiles ──── N votes
                │
seasons 1 ─── N categories 1 ─── N nominees N ─── 1 fursonas
  │                                    │               │
  │ (venue_*, ceremony_*)             │               ├── N social_links
  │                                    │               └── N gallery_items
  │                                    │
  └── N votes                          └── N votes
```

- `profiles` — аккаунт пользователя (1:1 с `auth.users`), содержит роль.
- `seasons` — год премии, статус, окно голосования, venue-поля (`venue_kind`, `venue_name`, `venue_address`, `venue_city`, `venue_country_code`, `venue_url`, `ceremony_starts_at`, `ceremony_ends_at`) и `results_published_at`.
- `categories` — номинации внутри сезона, включая `banner_url` и `is_active`.
- `fursonas` — постоянный профиль участника (может участвовать в нескольких сезонах).
- `nominees` — участие fursona в категории сезона; связующая сущность.
- `votes` — голос пользователя за номинанта в категории сезона.
- `social_links`, `gallery_items` — медиа и ссылки профиля.
- `admin_audit_log` — история административных действий.

Ключевые ограничения:

- `votes (season_id, category_id, voter_id) UNIQUE` — один голос на пользователя в категории.
- `nominees (season_id, category_id, fursona_id) UNIQUE` — один fursona не может быть дважды в одной категории сезона.
- `nominees (id, season_id, category_id) UNIQUE` — составной FK для `votes`.
- `votes.nominee_fk (nominee_id, season_id, category_id)` → `nominees(id, season_id, category_id)` — нельзя проголосовать за номинанта из другой категории или сезона.
- `seasons` — `voting_ends_at > voting_starts_at` и `ceremony_ends_at > ceremony_starts_at`, если оба заданы; форматы URL и country code (ISO 3166-1 alpha-2, uppercase).

---

## 7. Голосование

### Модель

- **Один неизменяемый голос.** Пользователь может проголосовать один раз в каждой категории сезона. После успешной записи голос нельзя изменить или отозвать.
- **Единственный путь записи — RPC `cast_vote`.**
- **Прямой `INSERT/UPDATE/DELETE` в `votes` из браузера запрещён RLS.**
- **Время голосования проверяется на сервере** через `now()`, а не по часам браузера.
- **Сезон блокируется на время проверки и вставки** (`for share`), чтобы администратор не закрыл голосование между проверкой и записью.

### Проверки в `cast_vote`

| Условие | SQLSTATE | Сообщение |
| --- | --- | --- |
| `auth.uid() IS NULL` | `28000` | `Authentication required` |
| Сезон не найден | `P0002` | `Season not found` |
| `status <> 'voting'` | `55000` | `Voting is not open` |
| `now() < voting_starts_at` | `55000` | `Voting has not started` |
| `now() >= voting_ends_at` | `55000` | `Voting has ended` |
| Категория неактивна или из другого сезона | `22023` | `Category is not active in this season` |
| Номинант не одобрен или из другой категории | `22023` | `Nominee is not available in this category` |
| Повторный голос | `23505` | `You have already voted in this category` |

> **Anon и `cast_vote`:** в миграции стоит `revoke all ... from anon`. PostgREST возвращает `permission denied for function cast_vote` (401) **до** входа в функцию — до `raise exception 'Authentication required'` дело не доходит. Frontend (`mapVoteError` в `voting.js`) распознаёт `permission denied` и `Could not find the function` и показывает «Войдите, чтобы проголосовать.». Не возвращай `grant execute ... to anon` без причины — это откроет голосование без логина.

### Видимость результатов

| Кто | Что видит | Через что |
| --- | --- | --- |
| Аноним | Ничего | — |
| `voter` (свой голос) | Только свой голос | `votes` RLS: `voter_id = auth.uid()` |
| `voter` (во время голосования) | Ничего о результатах | — |
| `voter` (после публикации) | Публичные агрегаты | `public_vote_results` |
| `admin` (во время голосования) | Live-счётчики | `admin_vote_results()` |
| `admin` (всегда) | Все голоса | `votes` RLS: `is_admin()` |

Публичные результаты становятся видны только когда:

- `seasons.status IN ('completed', 'archived')`, **и**
- `seasons.results_published_at IS NOT NULL`.

`results_published_at` выставляется явно администратором через `publish_season_results()`. При старте голосования он **не** выставляется.

### Что модель **не** решает

- **Sybil-атаки.** Регистрация множества аккаунтов. Нужны CAPTCHA, rate limiting, правила допуска.
- **Автоматизированные атаки.** Нужен rate limiting перед `cast_vote`.
- **Компрометация OAuth-провайдера.** Вне нашего контроля.

Перед публичным запуском добавь CAPTCHA и rate limiting. Не обещай абсолютной защиты от накрутки.

---

## 8. Роли

В приложении — **две** роли:

| Роль | Права |
| --- | --- |
| `voter` | Просмотр активных сезонов, категорий, номинантов. Голосование. Просмотр собственного профиля и истории голосов. |
| `admin` | Всё, что `voter`, плюс: управление сезонами, категориями, номинантами, fursonas, медиа. Live-статистика. Публикация результатов. |

В enum `user_role` остаётся значение `moderator` для совместимости миграций, но **никаких привилегий оно не даёт**: `is_staff()` возвращает `true` только для `admin`. Не предлагай `moderator` в UI и не назначай его пользователям.

### Назначение администратора

Первый администратор назначается вручную через Supabase SQL Editor. Прямой `UPDATE` не пройдёт: триггер `protect_profile_role` проверяет `is_admin()`, а в SQL Editor `auth.uid() = null` → `is_admin() = false` → `raise exception`.

Используй обход триггера:

```sql
begin;
  set local session_replication_role = replica;
  update public.profiles
  set role = 'admin'
  where id = (select id from auth.users where email = 'твой@email');
  set local session_replication_role = origin;
commit;
```

`session_replication_role = replica` отключает пользовательские триггеры в текущей транзакции (тот же приём в `02_rls_profiles.test.sql` и `07_admin_rpc.test.sql`).

Публичной регистрации администраторов нет. Триггер `protect_profile_role` запрещает пользователю повысить себе роль даже через прямой `UPDATE` своего профиля.

---

## 9. Жизненный цикл сезона

```text
draft ──► nominations ──► voting ──► completed ──► archived
                                              ▲
                                              │
                                    results_published_at
                                    (выставляется явно)
```

| Статус | Что происходит |
| --- | --- |
| `draft` | Администратор создаёт сезон, добавляет описание, категории, номинантов. Публично не виден. |
| `nominations` | Список номинантов формируется и проверяется. Публично виден (без голосования). |
| `voting` | Приём голосов. `cast_vote` работает. Live-статистика — только админу. |
| `completed` | Голоса не принимаются. Администратор проверяет и публикует результаты. |
| `archived` | Сезон в архиве, доступен для просмотра. |

Публичные результаты (`public_vote_results`) появляются после `publish_season_results()`: `status = 'completed'` **и** `results_published_at IS NOT NULL`.

---

## 10. Добавление новой номинации

Через админ-панель (`admin.html`):

1. Создать категорию в сезоне (`admin_create_category`).
2. Создать или найти профиль фурсоны (`admin_create_fursona` / `admin_list_fursonas`).
3. Добавить номинанта в категорию (`admin_add_nominee`) — создаётся с `is_approved = false`.
4. Одобрить номинанта (`admin_set_nominee_approved`), когда он готов к публикации.

Новый год — новая запись в `seasons` (`admin_create_season`). Категории и номинанты создаются для нового сезона; существующие `fursonas` переиспользуются.

Все действия пишутся в `admin_audit_log`. Через SQL Editor — только если админка недоступна (например, для первого админа).

---

## 11. Структура проекта

```text
furwards/
├── .github/
│   ├── workflows/
│   │   └── db-tests.yml           # CI: pgTAP на изменениях supabase/**
│   ├── ISSUE_TEMPLATE/
│   └── pull_request_template.md
│
├── assets/
│   ├── css/
│   │   ├── main.css               # дизайн-система, переменные
│   │   ├── awards.css             # публичные страницы
│   │   └── admin.css              # стили админ-панели
│   ├── images/
│   └── js/
│       ├── app.js                 # composition root публичного сайта
│       ├── core/                  # data.js, navigation.js
│       ├── pages/                 # pages.js — HTML главной
│       ├── features/              # пользовательские сценарии
│       │   ├── auth/auth-widget.js
│       │   ├── admin/             # админ-панель
│       │   │   ├── admin-app.js
│       │   │   └── admin-page.js
│       │   ├── nomination-list.js
│       │   └── voting.js
│       └── services/              # supabase.js, season-repository.js,
│                                  # vote-service.js, admin-repository.js
│
├── data/                          # JSON fallback (при пустом config.js)
│   ├── site.json
│   └── years/
│       └── 2026.json
│
├── docs/
│   ├── ARCHITECTURE.md            # этот файл
│   ├── BACKEND_IMPLEMENTATION.md  # решения по backend
│   ├── CONTENT_GUIDE.md
│   └── DATABASE.md
│
├── supabase/
│   ├── config.toml
│   ├── migrations/                # схема, RLS, RPC, триггеры, view
│   ├── seed/
│   │   └── seed.sql
│   └── tests/
│       └── database/              # pgTAP-тесты
│
├── Dockerfile                     # Nginx-образ frontend
├── nginx.conf                     # Cache-Control: no-store для .js/.css/.html (локально)
├── compose.yaml                   # локальный frontend
├── Makefile                       # make up / down / frontend / backend / db-reset
├── config.js                      # публичная конфигурация frontend
├── admin.html                     # админ-панель (отдельный entry point, noindex)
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
├── config.toml            # конфигурация локального стека
├── migrations/            # схема БД, RLS, RPC, триггеры, view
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
│   └── 20261226000001_admin_rpc.sql
├── seed/
│   └── seed.sql           # опциональные демо-данные
└── tests/
    └── database/
        ├── 01_schema.test.sql
        ├── 02_rls_profiles.test.sql
        ├── 03_cast_vote.test.sql
        ├── 04_results_visibility.test.sql
        ├── 05_deletion_guards.test.sql
        ├── 06_admin_publish.test.sql
        └── 07_admin_rpc.test.sql
```

Правила:

- Миграции применяются в лексикографическом порядке имён. **Не переименовывай** уже применённые файлы.
- Новая миграция — новый файл `YYYYMMDDHHMMSS_<описание>.sql` (14 цифр).
- `version` в `schema_migrations` — первые 14 цифр имени; два файла с одинаковым timestamp → `23505`.
- Изменения схемы — **только** новой миграцией. Не переписывай уже применённые.
- Новые расширения (`pgtap`, `pgcrypto` и т.п.) — в bootstrap-миграции или новой bootstrap-миграции с датой раньше остальных.
- Новая таблица с пользовательскими данными — **обязательно** с RLS и тестами.
- Новая RPC — с `revoke ... from anon`, `grant ... to authenticated` и тестами.
- Новая `admin_*` RPC — `is_admin()` check (42501), запись в `admin_audit_log`, тест в `07_admin_rpc.test.sql`.

---

## 12. Окружения

| Окружение | Frontend | Backend | БД |
| --- | --- | --- | --- |
| Локальная разработка | `make up` → Nginx на `:8080` | `supabase start` → Kong на `:54321` | PostgreSQL на `:54322` |
| Fallback (JSON) | `python3 -m http.server 8000` или nginx с пустым `config.js` | не используется | JSON в `data/` |
| Production | GitHub Pages / Cloudflare Pages | Supabase project | PostgreSQL (managed) |

### Локальная разработка

```bash
make up
# или
supabase start
supabase db reset --no-seed
supabase test db
```

### Production

- Frontend публикуется на GitHub Pages / Cloudflare Pages.
- Backend — Supabase project. Рекомендуется **два** проекта: staging и prod.
- Миграции — `supabase db push` (сначала на staging, потом на prod).
- Секреты — GitHub Actions Secrets и Supabase Secrets.

---

## 13. Тестирование

- **pgTAP-тесты** в `supabase/tests/database/`.
- **Запуск:** `supabase db reset --no-seed && supabase test db`.
- **CI:** `.github/workflows/db-tests.yml` — на каждый push/PR с изменениями в `supabase/**`.
- **Что покрыто:** схема, RLS, `cast_vote`, видимость результатов, запрет удаления, публикация, `admin_*` RPC (права, audit log, валидации).

Новый тест — новый файл `NN_name.test.sql` с `begin; select plan(N); ... select * from finish(); rollback;`. Для `throws_ok` используй 4-аргументную форму `throws_ok(sql, errcode, errmsg, desc)` — 3-аргументная в pgTAP 3.36 проверяет точный текст сообщения как `errmsg`, а не как `description`.

---

## 14. Правила кода

### Frontend

- ES Modules и `import`/`export`. Никаких сборщиков без явной необходимости.
- Бизнес-логика — **только** в SQL (миграции + RPC + RLS). Frontend не содержит правил голосования.
- Доступ к Supabase — **только** в `assets/js/services/`. Не вызывай `supabase.from(...)` из `features/` или `pages/`.
- Админ-панель — **отдельный entry point** (`admin.html`, `assets/js/features/admin/`). Не смешивай с публичным `app.js`. Все записи — через `admin_*` RPC из `services/admin-repository.js`; прямой `supabase.from(...).insert()` из админки запрещён (нет audit trail и валидаций). Исключение для правила «Supabase — только в `services/`» — auth-проверка в `admin-app.js` (`getSession()` + RPC `is_admin()`).
- Состояние голосов — в БД, не в `localStorage`. `myVotes` приходит из `getMyVotes()` и передаётся в `initNominationList` / `initVoting`. Запись — только `castVote()` (RPC).
- UI может прятать кнопки для `voter`, но защита — только в RLS и RPC.
- Пользовательские данные экранируются перед вставкой в HTML (`escapeHtml`). `innerHTML` с непроверенными данными — блокер.
- Используй стабильные ID и slug. Не связывай данные по отображаемым названиям.
- Не добавляй секреты в `config.js` и frontend-код. Допустим только `sb_publishable_...` (бывший `anon`); `sb_secret_...` (бывший `service_role`) — никогда.

### Backend

- Изменения схемы — только новой миграцией.
- Новая таблица → RLS → тесты.
- Новая RPC → `revoke ... from anon`, `grant ... to authenticated` → тесты.
- Не переписывай уже применённые миграции — пиши новую.
- Не используй `sb_secret_...` / `service_role` key в frontend.
- `admin_audit_log` — для административных действий. Каждая `admin_*` RPC и `publish_season_results` должна писать туда запись.

### Тесты

- Тесты изолированы: `begin ... rollback`, фикстуры создаются внутри транзакции.
- Смена роли — через `set local role authenticated;` + `set local request.jwt.claims = '{"sub":"...","role":"authenticated"}';`.
- Промоушен в админы в setup — через `set local session_replication_role = replica;` (обход `protect_profile_role`).
- Для `throws_ok` — 4 аргумента с точным сообщением.
- Тесты не зависят от порядка запуска.

---

## 15. Что меняется при добавлении фич

| Задача | Frontend | Backend | Статус |
| --- | --- | --- | --- |
| Авторизация (email/password) | `features/auth/auth-widget.js`, `services/supabase.js` | Supabase Auth (email provider) | ✅ готово |
| Голосование | `features/voting.js`, `services/vote-service.js` | `cast_vote()`, `votes` RLS | ✅ готово |
| Чтение сезона | `services/season-repository.js` | RLS на `seasons`/`categories`/`nominees` | ✅ готово |
| Админ-панель: сезоны | `features/admin/admin-app.js`, `admin-page.js` | `admin_create_season`, `admin_update_season`, `admin_list_seasons`, `admin_get_season` | ✅ готово |
| Админ-панель: категории | `features/admin/admin-page.js` | `admin_create_category`, `admin_update_category` | ✅ готово |
| Админ-панель: номинанты | `features/admin/admin-page.js` | `admin_add_nominee`, `admin_set_nominee_approved`, `admin_delete_nominee` | ✅ готово |
| Админ-панель: фурсоны | `features/admin/admin-page.js` | `admin_create_fursona`, `admin_update_fursona`, `admin_list_fursonas` | ✅ готово |
| Публикация результатов | `features/admin/admin-app.js` (`#publish/:id`) | `publish_season_results()` | ✅ готово |
| Live-статистика | `features/admin/admin-page.js` (`renderPublish`) | `admin_vote_results()` | ✅ готово |
| Публичные результаты | `pages/results.js`, `services/results-repository.js` | `public_vote_results` (уже есть) | **следующий приоритет** |
| Авторизация (Discord) | `features/auth/` — `signInWithOAuth({ provider: "discord" })` | Supabase Auth + Discord provider | в планах |
| Авторизация (Telegram) | `features/auth/` | Edge Function `functions/telegram-oidc/` | в планах |
| Профиль fursona | `pages/profile.js` → `features/profile/` | схема уже есть | в планах |
| Загрузка медиа | `features/admin/media/`, `services/media-repository.js` | Storage bucket `furwards-media` (уже есть) | в планах |
| CAPTCHA | `features/voting/voting.js` — вызов Edge Function перед `cast_vote` | Edge Function `functions/verify-captcha/` | в планах |
| Rate limiting | — | Edge Function или Cloudflare Worker | в планах |
| Экспорт CSV | `features/admin/admin-page.js` | Edge Function `functions/export-results/` | в планах |
