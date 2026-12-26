# 🦊 Furwards

[![Database tests](https://github.com/maxgog/furwards/actions/workflows/db-tests.yml/badge.svg)](https://github.com/maxgog/furwards/actions/workflows/db-tests.yml)
[![Supabase](https://img.shields.io/badge/backend-Supabase-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com)
[![Vanilla JS](https://img.shields.io/badge/frontend-Vanilla%20JS-F7DF1E?logo=javascript&logoColor=black)](https://developer.mozilla.org/docs/Web/JavaScript)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

> Платформа для ежегодной премии сообщества: номинации, участники, серверное голосование с правилом «один неизменяемый голос», административная панель и публичные результаты.

CLAY AWARDS — это Furwards. Проект вырос из одностраничного демо в полноценную платформу: схема PostgreSQL, RLS-политики, серверные RPC, файловое хранилище, набор pgTAP-тестов и CI. Frontend подключён к Supabase: сезон, категории и номинанты читаются из БД, авторизация через Supabase Auth, голос уходит через RPC `cast_vote`. JSON в `data/` остаётся как fallback, если `config.js` пустой. Админ-панель (`admin.html`) умеет управлять сезонами, категориями, номинантами, фурсонами и публиковать результаты.

---

## 📑 Содержание

- [О проекте](#-о-проекте)
- [Текущее состояние](#-текущее-состояние)
- [Технологии](#-технологии)
- [Архитектура](#-архитектура)
- [Требования](#-требования)
- [Быстрый старт](#-быстрый-старт)
- [Запуск тестов](#-запуск-тестов)
- [Деплой](#-деплой)
- [База данных и backend](#-база-данных-и-backend)
- [Модель голосования](#-модель-голосования)
- [Конфигурация](#-конфигурация)
- [Структура проекта](#-структура-проекта)
- [Документация](#-документация)
- [Участие в разработке](#-участие-в-разработке)
- [Безопасность](#-безопасность)
- [Лицензия](#-лицензия)
- [Контакты](#-контакты)

---

## 🎯 О проекте

**CLAY AWARDS** — ежегодная премия для фурри-сообщества. Участники (fursonas) выдвигаются в номинациях, авторизованные пользователи голосуют, администраторы управляют сезонами, номинациями, участниками и публикацией результатов.

Проект разделён на три слоя:

- **Frontend** — статика (HTML, CSS, Vanilla JS, ES Modules), публикуется на GitHub Pages / Cloudflare Pages.
- **Backend** — Supabase: PostgreSQL, Auth, Storage, RLS, RPC и Edge Functions.
- **Хранилище медиа** — Supabase Storage, публичный bucket `furwards-media` с загрузкой только для staff.

Никакого отдельного Node.js-сервера не требуется: бизнес-логика живёт в SQL (RPC + RLS + триггеры), интеграции с внешним миром — в Supabase Edge Functions.

---

## 🚦 Текущее состояние

### ✅ Готово

- [x] Статический адаптивный frontend на HTML/CSS/Vanilla JS.
- [x] Чтение сезона, категорий и номинантов из Supabase (`services/season-repository.js`).
- [x] JSON fallback (`data/site.json`, `data/years/2026.json`) — если `config.js` пустой.
- [x] Авторизация через Supabase Auth: email + password (`features/auth/auth-widget.js`).
- [x] Голосование через RPC `cast_vote` (`features/voting.js`, `services/vote-service.js`).
- [x] Маппинг ошибок `cast_vote` в понятные сообщения (`mapVoteError`).
- [x] Загрузка голосов пользователя через `getMyVotes()` (RLS: аноним видит `{}`).
- [x] Схема PostgreSQL: `seasons`, `categories`, `fursonas`, `social_links`, `gallery_items`, `nominees`, `votes`, `profiles`, `admin_audit_log`.
- [x] RLS-политики для всех таблиц с пользовательскими данными.
- [x] RPC `cast_vote` — атомарная проверка сезона/категории/номинанта + запись голоса.
- [x] RPC `admin_vote_results` — live-статистика только для администратора.
- [x] RPC `publish_season_results` — публикация результатов одной операцией (пишет в `admin_audit_log`).
- [x] View `public_vote_results` — публичные агрегаты только после публикации.
- [x] View `season_ceremony` — церемония сезона одним JSONB-объектом.
- [x] Триггеры `protect_profile_role`, `prevent_delete_with_votes`, `handle_new_user`, `set_updated_at`.
- [x] Bucket `furwards-media` с upload/update/delete только для staff.
- [x] pgTAP-тесты: 7 файлов, 58 тестов, покрывают схему, RLS, голосование, публикацию, удаление, `admin_*` RPC.
- [x] GitHub Actions workflow для прогона тестов на изменениях в `supabase/**`.
- [x] Таблица `admin_audit_log` для истории административных действий.
- [x] Админ-панель (`admin.html`): CRUD сезонов, категорий, номинантов, фурсон.
- [x] RPC `admin_*` (12 функций) с записью в `admin_audit_log` (миграция `20261226000001_admin_rpc.sql`).
- [x] Публикация результатов и live-статистика через админку (`admin_vote_results`, `publish_season_results`).

### 🚧 В работе / запланировано

- [ ] Публичная страница результатов (`public_vote_results`, после `publish_season_results`). **Следующий приоритет.**
- [ ] UI загрузки медиа в Supabase Storage.
- [ ] Страница профиля fursona.
- [ ] Discord OAuth вместо email/password (для продакшена).
- [ ] Telegram OIDC через Edge Function.
- [ ] CAPTCHA (Turnstile / hCaptcha) и rate limiting перед `cast_vote`.

Полный чек-лист задач — в [CHANGELOG.md](CHANGELOG.md) и в issue-трекере.

---

## 🧱 Технологии

| Область | Технология |
|---|---|
| Frontend | HTML5, CSS3, Vanilla JavaScript (ES Modules) |
| Локальный frontend | Nginx в Docker Compose |
| Публикация frontend | GitHub Pages / Cloudflare Pages |
| Backend | Supabase (managed) |
| База данных | PostgreSQL 17 |
| Auth | Supabase Auth (email/password; Discord OAuth — в планах) |
| Медиа | Supabase Storage (`furwards-media`) |
| Data access | `@supabase/supabase-js` v2 (ESM через jsDelivr) |
| Тесты БД | pgTAP через Supabase CLI (`supabase test db`) |
| CI | GitHub Actions |

---

## 🏗 Архитектура

```

┌──────────────────────────────────────────────┐
│             Frontend (браузер)               │
│   assets/js/pages → features → services      │
│   entry points: index.html (public)          │
│                 admin.html (admin, noindex)  │
└──────────────────────┬───────────────────────┘
                       │ HTTPS, publishable key
                       ▼
┌──────────────────────────────────────────────┐
│              Supabase (backend)              │
│  ┌──────────────┐  ┌──────────────────────┐  │
│  │ PostgREST    │→ │ PostgreSQL + RLS     │  │
│  │              │  │  • tables            │  │
│  │              │  │  • RPC (cast_vote,   │  │
│  │              │  │    admin_*, publish) │  │
│  │              │  │  • triggers          │  │
│  │              │  │  • views             │  │
│  └──────────────┘  └──────────────────────┘  │
│  ┌──────────────┐  ┌──────────────────────┐  │
│  │ Auth (GoTrue)│  │ Storage (S3)         │  │
│  └──────────────┘  └──────────────────────┘  │
│  ┌──────────────────────────────────────┐    │
│  │ Edge Functions (Deno) — по мере роста│    │
│  └──────────────────────────────────────┘    │
└──────────────────────────────────────────────┘

```

Подробнее — в [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## 🛠 Требования

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (для локального Supabase и frontend-контейнера).
- [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started):
  - macOS: `brew install supabase/tap/supabase`
  - Linux / WSL: см. документацию Supabase CLI
  - без установки: `npx supabase <command>`
- `make` (опционально, для команд из `Makefile`).
- Аккаунт Supabase (только для деплоя в прод).

На Windows рекомендуется WSL2.

---

## 🚀 Быстрый старт

### 1. Клонировать репозиторий

```bash
git clone https://github.com/maxgog/furawards.git
cd furawards
```

### 2. Поднять локальный стек

```bash
make up
```

Команда поднимает две вещи:

- **Supabase** (PostgreSQL, Auth, Storage, Studio, PostgREST, Kong) в Docker.
- **Nginx** с твоим статическим frontend.

Первый запуск занимает 2–5 минут — скачиваются образы `supabase/*`.

### 3. Заполнить `config.js`

```bash
supabase status
```

Скопируй `Project URL` и `Publishable` key (в новых версиях CLI — `sb_publishable_...`, это бывший `anon`) в `config.js`:

```js
window.FURWARDS_CONFIG = {
  supabaseUrl: "http://127.0.0.1:54321",
  supabaseAnonKey: "sb_publishable_...",
  authProvider: "email"
};
```

> **Не путай:** `Secret` (`sb_secret_...`, бывший `service_role`) — только для серверных скриптов. В `config.js` ему не место.

### 4. Открыть в браузере

| Сервис | URL |
| --- | --- |
| Сайт | <http://localhost:8080> |
| Админка | <http://localhost:8080/admin.html> |
| Supabase API | <http://127.0.0.1:54321> |
| Supabase Studio | <http://127.0.0.1:54323> |
| Mailpit (тестовый SMTP) | <http://127.0.0.1:54324> |

> **Важно:** открывай именно `http://localhost:8080` или `http://127.0.0.1:8080` — **не** `file://`. Иначе браузер заблокирует `fetch` и ES Modules. Для Auth redirect URL в `config.toml` прописан `http://127.0.0.1:8080`; `localhost:8080` добавлен в `additional_redirect_urls`.

### 5. Войти в админку

1. Открой <http://localhost:8080/admin.html>.
2. Войди существующим email/password. Если пользователя ещё нет — создай его через кнопку «Войти» на публичном сайте (`http://localhost:8080`), потом вернись в админку.
3. Назначь себя администратором в SQL Editor (`http://127.0.0.1:54323`):

   ```sql
   begin;
     set local session_replication_role = replica;
     update public.profiles
     set role = 'admin'
     where id = (select id from auth.users where email = 'твой@email');
     set local session_replication_role = origin;
   commit;
   ```

   `session_replication_role = replica` обходит триггер `protect_profile_role` — он блокирует `update profiles set role = 'admin'` из SQL Editor, потому что там `auth.uid() = null`. Тот же приём используется в pgTAP-тестах (`02_rls_profiles.test.sql`, `07_admin_rpc.test.sql`).

4. Обнови <http://localhost:8080/admin.html> — попадёшь в `#seasons`.

> Если после `update` всё ещё видишь «Нет доступа» — проверь в DevTools → Console, что вошёл именно тот пользователь, чей `id` подставил в SQL:
>
> ```js
> const { supabase } = await import("./assets/js/services/supabase.js");
> (await supabase.auth.getSession()).data.session?.user
> ```

### 6. Остановить

```bash
make down
```

### Опционально: запускать части отдельно

```bash
make frontend    # только Nginx
make backend     # только Supabase
make db-reset    # пересобрать локальную БД по миграциям (сбрасывает данные)
```

### ⚠️ Важно

- Не открывай `index.html` через `file://` — браузер заблокирует `fetch` и ES Modules.
- Файлы `assets/`, `data/`, `index.html`, `admin.html`, `config.js` примонтированы в контейнер read-only. Правки появляются без пересборки — достаточно обновить страницу.
- В локальной разработке Nginx отдаёт `.js/.css/.html` с `Cache-Control: no-store`, иначе браузер кэширует и правки не видны. Если этого ещё нет — добавь `nginx.conf` (см. `Dockerfile`) или жми **Cmd+Shift+R** после каждой правки.

---

## 🧪 Запуск тестов

Все тесты БД написаны на [pgTAP](https://pgtap.org/) и лежат в `supabase/tests/database/`.

### Полный прогон с нуля

```bash
supabase start
supabase db reset --no-seed    # применить все миграции с нуля
supabase test db               # прогнать pgTAP
```

Ожидаемый результат: `All tests successful`, `Files=7, Tests=58, Result: PASS`.

### Прогон одного файла

```bash
supabase test db -- supabase/tests/database/03_cast_vote.test.sql
```

### Что покрыто тестами

| Файл | Покрытие |
| --- | --- |
| `01_schema.test.sql` | Таблицы, функции, view, enum — существуют |
| `02_rls_profiles.test.sql` | RLS: voter видит только свой профиль, не может повысить роль |
| `03_cast_vote.test.sql` | Первый голос, дубликат, неактивная категория, неодобренный номинант, anon |
| `04_results_visibility.test.sql` | Live-статистика только для admin, публичные результаты только после публикации |
| `05_deletion_guards.test.sql` | Запрет удаления сущностей с голосами |
| `06_admin_publish.test.sql` | `publish_season_results`: права, идемпотентность, запрет публикации draft |
| `07_admin_rpc.test.sql` | `admin_*` RPC: anon/voter → `42501`, запись в `admin_audit_log`, дубликат года, валидация `voting_ends_at`, вложенный JSON, новый номинант не одобрен по умолчанию |

### CI

`.github/workflows/db-tests.yml` запускает полный прогон на каждый push и PR, затрагивающий `supabase/**`. Провал любого теста блокирует merge.

### Написать новый тест

1. Создай файл `supabase/tests/database/NN_name.test.sql`.
2. Внутри: `begin; select plan(N); ... select * from finish(); rollback;`.
3. Используй `throws_ok(sql, errcode, errmsg, desc)` — 4-аргументная форма с точным сообщением.
4. Для смены роли: `set local role authenticated;` + `set local request.jwt.claims = '{"sub":"...","role":"authenticated"}';`.
5. Для промоушена в админы в setup: `set local session_replication_role = replica;` (обход триггера `protect_profile_role`).
6. Прогони `supabase db reset --no-seed && supabase test db`.

---

## 🌐 Деплой

### Frontend — GitHub Pages

1. Репозиторий → **Settings → Pages**.
2. Source: **Deploy from a branch**.
3. Branch: `main`, folder: `/ (root)`.
4. Сохрани. Сайт будет доступен через 1–2 минуты.

Проект использует относительные пути (`./assets`, `./data`), поэтому подходит и для project site (`maxgog.github.io/furawards/`). Админка раздаётся с того же домена: `/admin.html` (с `<meta name="robots" content="noindex">`, не индексируется).

### Frontend — Cloudflare Pages (альтернатива)

- Build command: пусто.
- Build output directory: `/`.
- Root directory: `/`.

### Backend — Supabase project

**Рекомендация:** для staging и production используй **два разных** проекта Supabase. Миграции сначала на staging, тесты, потом прод.

1. Создай проект в [Supabase Dashboard](https://supabase.com/dashboard).
2. Привяжи локальный репозиторий:

```bash
supabase link --project-ref <your-project-ref>
```

1. Применить все миграции:

```bash
supabase db push
```

1. В `config.js` укажи Project URL и **publishable** key (`sb_publishable_...`).
2. В **Authentication → URL Configuration** добавь:
   - `https://maxgog.github.io/furawards/` (или твой домен)
   - `http://localhost:8080` (для локальной разработки)
3. Назначь администратора по инструкции в [docs/DATABASE.md](docs/DATABASE.md).

### ⚠️ Никогда не коммить

- `Secret` key (`sb_secret_...`, бывший `service_role`);
- database password;
- OAuth client secrets (Discord, Telegram, GitHub);
- `.env`, `supabase/.env`, `supabase/.temp/`.

`config.js` содержит **только** публичные параметры: Project URL и publishable key. Всё остальное — через переменные окружения в GitHub Actions / Supabase secrets. Публичный `sb_publishable_...` в `config.js` **можно** коммитить — он и так уходит в браузер, защита — в RLS.

---

## 🗄 База данных и backend

Backend — это Supabase. В репозитории он представлен в `supabase/`:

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
    └── database/          # pgTAP-тесты
```

### Ключевые объекты

| Объект | Назначение |
| --- | --- |
| `cast_vote(uuid, uuid, uuid)` | Единственный путь записи голоса |
| `admin_vote_results(uuid)` | Live-статистика для администратора |
| `publish_season_results(uuid)` | Публикация результатов сезона (пишет в `admin_audit_log`) |
| `public_vote_results` (view) | Публичные агрегаты после публикации |
| `season_ceremony` (view) | Церемония сезона одним JSONB-объектом (venue + время) |
| `admin_list_seasons()` | Все сезоны (включая `draft`/`archived`) с числом категорий и номинантов |
| `admin_get_season(uuid)` | Сезон + категории + номинанты + фурсоны одним JSONB |
| `admin_list_fursonas(text)` | Список фурсон (автокомплит), опциональный поиск |
| `admin_create_season` / `admin_update_season` | CRUD сезона; обновление требует `voting_ends_at` при `status = 'voting'` |
| `admin_create_category` / `admin_update_category` | CRUD категории (включая `is_active`, `banner_url`) |
| `admin_add_nominee` / `admin_set_nominee_approved` / `admin_delete_nominee` | Управление номинантами; новый создаётся с `is_approved = false` |
| `admin_create_fursona` / `admin_update_fursona` | CRUD фурсоны |
| `admin_audit_log` | История административных действий (все `admin_*` и `publish_season_results` пишут сюда) |
| `protect_profile_role` | Триггер: пользователь не может повысить себе роль |
| `prevent_delete_with_votes` | Триггер: запрет удаления сущностей с голосами |

> **Все 12 `admin_*` RPC** проверяют `is_admin()`, отзываются у `public`/`anon` (`revoke all`), выдаются `authenticated`. Каждая пишет запись в `admin_audit_log`.

### Миграции

- Применяются в лексикографическом порядке имён. **Не переименовывай** уже применённые файлы.
- Новая миграция — новый файл `YYYYMMDDHHMMSS_<описание>.sql` (14 цифр: версия + имя).
- `version` в `schema_migrations` — это первые 14 цифр имени. Два файла с одинаковым timestamp → `23505`.
- Перед пушем в прод прогони локально: `supabase db reset --no-seed && supabase test db`.

### Edge Functions

Появятся по мере интеграций:

- `functions/telegram-oidc/` — Telegram OIDC для Supabase Auth.
- `functions/verify-captcha/` — проверка Turnstile/hCaptcha перед `cast_vote`.
- `functions/rate-limit-cast-vote/` — ограничение частоты запросов.

Пока не созданы.

---

## 🗳 Модель голосования

Правила зафиксированы на уровне БД и не зависят от клиента.

### Голос

- **Один голос на пользователя в категории сезона.** Ограничение `UNIQUE (season_id, category_id, voter_id)` в таблице `votes`.
- **Голос неизменяемый.** После успешной записи изменить или отозвать его нельзя. Повторная попытка отклоняется с `23505`.
- **Единственный путь записи — RPC `cast_vote`.** Прямой `INSERT/UPDATE/DELETE` в `votes` из браузера запрещён RLS.
- **Проверки на сервере:** сезон в статусе `voting`, `now()` внутри `[voting_starts_at, voting_ends_at)`, категория активна, номинант одобрен.
- **Аноним `cast_vote` вызвать не может** — в миграции стоит `revoke all from anon`. PostgREST возвращает `permission denied for function cast_vote` (401). Frontend маппит это в «Войдите, чтобы проголосовать.».

### Видимость результатов

- **Во время голосования** live-счётчики доступны только администратору через `admin_vote_results()`.
- **После публикации** (`status in ('completed', 'archived')` и `results_published_at IS NOT NULL`) агрегаты доступны всем через `public_vote_results`.
- **Сырые строки `votes`** не видны анонимам; пользователь видит только свой голос; администратор — все.

### Что модель **не** решает

- Sybil-атаки: регистрация множества аккаунтов. Нужны CAPTCHA, rate limiting, правила допуска.
- Автоматизированные атаки: нужен rate limiting перед `cast_vote` (Edge Function или Cloudflare Worker).

Перед реальным публичным запуском добавь CAPTCHA и rate limiting. Не обещай абсолютной защиты от накрутки — это невозможно.

---

## ⚙️ Конфигурация

Публичная конфигурация frontend — `config.js` в корне:

```js
window.FURWARDS_CONFIG = {
  supabaseUrl: "http://127.0.0.1:54321",
  supabaseAnonKey: "sb_publishable_...",
  authProvider: "email"
};
```

- `supabaseUrl` — Project URL из `supabase status` (локально) или из Supabase Dashboard (прод).
- `supabaseAnonKey` — публичный **publishable** key (`sb_publishable_...`; в старых версиях CLI он назывался `anon`). **Безопасен для браузера**, потому что доступ ограничен RLS.
- `authProvider` — `"email"` для локальной разработки. Позже будет `"discord"` (после настройки OAuth-провайдера).

Если `supabaseUrl` или `supabaseAnonKey` пусты — frontend падает на JSON из `data/` (для вёрстки без backend). **Голоса в этом режиме не работают**: `castVote` бросит ошибку.

### Локальный стек

`supabase/config.toml`:

- `api.port = 54321` — Kong API.
- `db.port = 54322` — PostgreSQL.
- `studio.port = 54323` — Studio.
- `auth.site_url = "http://127.0.0.1:8080"` — основной origin для Auth.
- `auth.additional_redirect_urls` — дополнительные разрешённые redirect URL (сюда добавлен `http://localhost:8080`).

Если меняешь порт frontend, обнови `site_url` и `additional_redirect_urls`, затем `supabase stop && supabase start`.

### Fallback-контент

Если `config.js` пустой, тексты и категории читаются из JSON:

- `data/site.json` — бренд, слоган, описание, команда.
- `data/years/2026.json` — сезон, категории, номинанты.

Как только `config.js` заполнен, эти файлы **не используются** — данные идут из Supabase. Подробнее — [docs/CONTENT_GUIDE.md](docs/CONTENT_GUIDE.md).

---

## 🗂 Структура проекта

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
│   ├── images/                    # локальные изображения
│   └── js/
│       ├── app.js                 # composition root публичного сайта
│       ├── core/                  # инфраструктура (data, navigation)
│       ├── pages/                 # route-level композиция
│       ├── features/              # пользовательские сценарии
│       │   ├── auth/
│       │   │   └── auth-widget.js # email/password, sign in/out
│       │   ├── admin/             # админ-панель (отдельный entry point)
│       │   │   ├── admin-app.js   # auth check + hash-роутер
│       │   │   └── admin-page.js  # чистые функции рендеринга
│       │   ├── nomination-list.js
│       │   └── voting.js          # castVote + mapVoteError
│       └── services/              # доступ к Supabase
│           ├── supabase.js        # клиент
│           ├── season-repository.js
│           ├── vote-service.js    # castVote, getMyVotes, signOut
│           └── admin-repository.js
│
├── data/                          # JSON fallback (при пустом config.js)
│   ├── site.json
│   └── years/
│       └── 2026.json
│
├── docs/
│   ├── ARCHITECTURE.md
│   ├── BACKEND_IMPLEMENTATION.md
│   ├── CONTENT_GUIDE.md
│   └── DATABASE.md
│
├── supabase/
│   ├── config.toml
│   ├── migrations/                # схема БД, RLS, RPC, триггеры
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

Подробнее о слоях и правилах импортов — в [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## 📚 Документация

- [Архитектура проекта](docs/ARCHITECTURE.md) — слои, правила импортов, диаграммы.
- [Схема БД и установка Supabase](docs/DATABASE.md) — таблицы, связи, установка, назначение администратора.
- [Backend: решения и миграции](docs/BACKEND_IMPLEMENTATION.md) — модель голосования, видимость результатов, применение миграций.
- [Руководство по контенту](docs/CONTENT_GUIDE.md) — как добавлять категории и участников.
- [История изменений](CHANGELOG.md) — что вошло в каждую версию.
- [Безопасность](SECURITY.md) — как сообщить об уязвимости.
- [Участие в разработке](CONTRIBUTING.md) — workflow, конвенции, чек-лист PR.

---

## 🤝 Участие в разработке

Спасибо за интерес к Furwards! Перед крупной работой открой issue и согласуй направление.

### Workflow

1. Форкни репозиторий.
2. Создай ветку от `main`: `feature/short-description` или `fix/short-description`.
3. Делай небольшие логически связанные коммиты.
4. Проверь локально: `make up`, затем `supabase db reset --no-seed && supabase test db`.
5. Убедись, что frontend работает на мобильной ширине и без ошибок в Console.
6. Открой Pull Request. Опиши проблему и решение, приложи скриншоты UI-изменений.

### Конвенции

- ES Modules и `import`/`export`. Никаких сборщиков без явной необходимости.
- Бизнес-логика — **только** в SQL (миграции + RPC + RLS). Frontend не содержит правил голосования.
- Доступ к Supabase — **только** в `assets/js/services/`. Не вызывай `supabase.from(...)` из `features/` или `pages/`.
- Админ-панель — **отдельный entry point** (`admin.html`, `assets/js/features/admin/`). Не смешивай с публичным `app.js`. Все записи — через `admin_*` RPC из `services/admin-repository.js`; прямой `supabase.from(...).insert()` из админки запрещён (нет audit trail и валидаций). Исключение для правила «Supabase — только в `services/`» — auth-проверка в `admin-app.js` (`getSession()` + RPC `is_admin()`): она нужна для гейтинга UI, защита всё равно на сервере.
- Состояние голосов — в БД, не в `localStorage`. `myVotes` приходит из `getMyVotes()` и передаётся в `initNominationList` / `initVoting`. Запись — только `castVote()` (RPC).
- Изменения схемы — **только** новой миграцией. Не переписывай уже применённые файлы.
- Используй стабильные ID и slug; не связывай данные по отображаемым названиям.
- Проверяй пользовательские данные перед выводом в HTML (экранирование).
- Не добавляй секреты, `secret` / `service_role` key, пароли и приватные токены.
- Не загружай чужие арты и аватарки без разрешения правообладателя.

### Чек-лист PR

- [ ] Изменение решает одну понятную задачу.
- [ ] Локальный запуск проверен (`make up`).
- [ ] `supabase db reset --no-seed && supabase test db` — зелёное.
- [ ] Если менялась схема — добавлены/обновлены pgTAP-тесты.
- [ ] Нет ошибок JavaScript в консоли.
- [ ] Проверена мобильная версия.
- [ ] Документация обновлена (README / docs / CHANGELOG).
- [ ] Нет секретов и чужого контента без разрешения.

Полные правила — в [CONTRIBUTING.md](CONTRIBUTING.md).

---

## 🔒 Безопасность

- В браузере допустим **только** publishable / anon key (`sb_publishable_...`).
- `secret` / `service_role` key (`sb_secret_...`), database password и OAuth secrets **никогда** не попадают в Git.
- Все таблицы с пользовательскими данными имеют проверенные RLS-политики.
- Запись голосов выполняется через серверный RPC `cast_vote`. Аноним вызвать его не может (`revoke all from anon`).
- Административные операции — через `admin_*` RPC с проверкой `is_admin()`. Клиентская проверка роли в `admin-app.js` — только для UX.
- Административные роли назначаются только доверенным администратором (через SQL Editor с `session_replication_role = replica` — обход `protect_profile_role`).
- Не доверяй проверкам, которые существуют только в JavaScript. Настоящая защита — в RLS и RPC.
- Перед публичным запуском проверь RLS, RPC, Storage policies, OAuth redirect URLs и защиту от автоматизированных запросов.

О найденной уязвимости сообщи приватно владельцу репозитория — не открывай публичный issue. Полная политика — в [SECURITY.md](SECURITY.md).

---

## 📄 Лицензия

Проект распространяется под лицензией [MIT](LICENSE).

Ты можешь свободно использовать, копировать, изменять и распространять код, в том числе в коммерческих целях, при условии сохранения копирайта и текста лицензии. Программное обеспечение предоставляется «как есть», без гарантий.

Если используешь код Furwards в своём проекте — не забудь сохранить файл `LICENSE` или его текст в производной работе.

---

## 💬 Контакты

- **Организатор:** Hoshi_TC — [Telegram](https://t.me/hoshitc)
- **Разработчик:** Max Upshur — [Telegram](https://t.me/maxupshurlive)
- **Issues:** [github.com/maxgog/furwards/issues](https://github.com/maxgog/furwards/issues)
- **Discussions:** [github.com/maxgog/furwards/discussions](https://github.com/maxgog/furwards/discussions)

По вопросам безопасности — приватно, через GitHub profile или Telegram.