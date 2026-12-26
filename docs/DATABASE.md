# База данных Furwards

PostgreSQL в Supabase. Схема собирается из миграций в `supabase/migrations/` — применяется с нуля через `supabase db reset`. Ручные правки схемы через SQL Editor **не** являются источником истины.

Связанные документы: [BACKEND_IMPLEMENTATION.md](./BACKEND_IMPLEMENTATION.md), [ARCHITECTURE.md](./ARCHITECTURE.md), [CONTENT_GUIDE.md](./CONTENT_GUIDE.md).

---

## 1. Миграции

Применяются в лексикографическом порядке имён:

| Файл | Что содержит |
|---|---|
| `20261124000000_bootstrap_extensions.sql` | Расширения `pgcrypto` и `pgtap` в схеме `extensions`. Bootstrap-шаг перед базовой схемой. |
| `20261125000000_initial_schema.sql` | Базовая схема: таблицы, enum (`user_role`, `season_status`, `gallery_media_type`), индексы, RLS, `cast_vote` (ранняя версия), Storage bucket `furwards-media`, `protect_profile_role`. |
| `20261125000001_votes_immutable_and_results.sql` | Неизменяемый `cast_vote` (insert-only, `for share` на сезоне), `admin_vote_results`, `public_vote_results` с `security_barrier`. |
| `20261125000002_staff_and_visibility.sql` | `is_staff` → `is_admin` (роль `moderator` лишена привилегий), `is_admin` доступна `anon`, политики на активные категории и одобренных номинантов, индекс `votes_voter_idx`. |
| `20261125000003_delete_protection.sql` | Триггер `prevent_delete_with_votes` (запрет удаления сущностей с голосами). |
| `20261125000004_publication.sql` | `publish_season_results` — идемпотентная публикация результатов. |
| `20261125000005_updated_at_triggers.sql` | `set_updated_at` и триггеры на `seasons`, `categories`, `fursonas`. |
| `20261125000006_handle_new_user.sql` | Финальная версия `handle_new_user` с md5-fallback для `username`. |
| `20261125000007_admin_audit_log.sql` | Таблица `admin_audit_log` и её RLS-политика. |
| `20261226000000_venue_and_banner.sql` | `categories.banner_url`, venue-поля (`venue_kind`, `venue_name`, `venue_address`, `venue_city`, `venue_country_code`, `venue_url`, `ceremony_starts_at`, `ceremony_ends_at`) и enum `venue_kind` на `seasons`, view `season_ceremony`. |

### Правила

- Не переименовывай уже применённые миграции.
- Не переписывай их содержимое — пиши новую миграцию.
- Новая таблица с пользовательскими данными → RLS → тесты.
- Новая RPC → `revoke ... from anon`, `grant ... to authenticated` → тесты.
- Новые расширения — в `bootstrap_extensions.sql` (или новой bootstrap-миграции с датой раньше остальных).
- Новая миграция → `supabase db reset --no-seed && supabase test db` должно быть зелёным.

---

## 2. Таблицы

| Таблица | Назначение | Ключевые связи |
|---|---|---|
| `profiles` | Аккаунт и роль пользователя | `auth.users.id` |
| `seasons` | Год, статус, окно голосования, церемония | — |
| `categories` | Номинации сезона | `season_id → seasons.id` |
| `fursonas` | Переиспользуемые публичные профили | — |
| `social_links` | Ссылки профиля | `fursona_id → fursonas.id` |
| `gallery_items` | Портфолио профиля | `fursona_id → fursonas.id` |
| `nominees` | Участие fursona в категории сезона | `season_id`, `category_id`, `fursona_id` |
| `votes` | Голос пользователя | `season_id`, `category_id`, `nominee_id`, `voter_id` |
| `admin_audit_log` | История административных действий | `actor_id → auth.users.id` |

### Поля, которые важно знать

**`profiles`**

- `id` — 1:1 с `auth.users.id`, `on delete cascade`.
- `role` — `voter` (по умолчанию) или `admin`. Значение `moderator` остаётся в enum для совместимости, но **не даёт привилегий**.
- `username` — уникальный, формат `^[a-zA-Z0-9_.-]{2,32}$`. Fallback при регистрации — `'user_' || left(md5(id::text), 20)`.

**`seasons`**

- `year` — уникальный, `2000..2200`.
- `slug` — уникальный.
- `status` — `draft`, `nominations`, `voting`, `completed`, `archived`.
- `voting_starts_at`, `voting_ends_at` — окно голосования. Проверяется на сервере через `now()`.
- `results_published_at` — выставляется **явно** через `publish_season_results()`. Не при старте голосования.
- `venue_kind` — enum `online` / `offline` / `hybrid`, режим проведения церемонии.
- `venue_name`, `venue_address`, `venue_city`, `venue_country_code`, `venue_url` — описание площадки. `venue_country_code` — ISO 3166-1 alpha-2 (uppercase).
- `ceremony_starts_at`, `ceremony_ends_at` — время церемонии. Независимо от окна голосования.
- Ограничения: `voting_ends_at > voting_starts_at`, `ceremony_ends_at > ceremony_starts_at`, форматы URL и country code (если заданы).

**`categories`**

- `UNIQUE (season_id, slug)` — slug уникален в пределах сезона.
- `UNIQUE (id, season_id)` — для составного FK из `nominees`.
- `is_active` — неактивные категории не видны публично и не принимают голоса.
- `banner_url` — баннер/обложка категории (nullable), формат URL или относительного пути.

**`fursonas`**

- `slug` — уникальный глобально.
- Переиспользуется между сезонами и категориями.

**`nominees`**

- `UNIQUE (season_id, category_id, fursona_id)` — один fursona не может быть дважды в одной категории сезона.
- `UNIQUE (id, season_id, category_id)` — для составного FK из `votes`.
- `is_approved` — до проверки `false`, после — `true`.
- Составной FK `nominees_category_season_fk` → `categories(id, season_id)`.

**`votes`**

- `UNIQUE (season_id, category_id, voter_id)` — один голос на пользователя в категории.
- Составной FK `votes_nominee_fk (nominee_id, season_id, category_id)` → `nominees(id, season_id, category_id)` — нельзя проголосовать за номинанта из другой категории или сезона.
- `voter_id` → `auth.users.id` `on delete cascade`.
- **Нет политики на прямой `INSERT/UPDATE/DELETE`** — запись только через `cast_vote()`.

**`admin_audit_log`**

- `actor_id`, `action`, `entity_type`, `entity_id`, `payload` (jsonb), `created_at`.
- RLS: `select` только для `admin`.
- `insert` — через RPC (по мере появления `admin_*` функций), не напрямую из клиента.

---

## 3. Основные правила целостности

- Год сезона уникален.
- Slug категории уникален в пределах сезона.
- Slug профиля уникален глобально.
- Один fursona не может быть добавлен дважды в одну категорию одного сезона.
- Один пользователь имеет **один неизменяемый голос** в категории сезона. После записи изменить или отозвать нельзя.
- Составной FK голоса не позволит проголосовать за номинанта из другой категории или сезона.
- Сезон, категория или номинант с голосами **не могут быть удалены** (триггер `prevent_delete_with_votes`). Используй `archived`.
- Пользователь не может повысить себе роль (триггер `protect_profile_role`).
- Окно голосования: `voting_ends_at > voting_starts_at`, если оба заданы.
- Окно церемонии: `ceremony_ends_at > ceremony_starts_at`, если оба заданы.

---

## 4. Функции (RPC)

| Функция | Кто может вызвать | Назначение |
|---|---|---|
| `cast_vote(uuid, uuid, uuid)` | `authenticated` (не `anon`) | Записать голос. Атомарная проверка сезона, категории, номинанта, времени. |
| `admin_vote_results(uuid)` | `authenticated` + `is_admin()` | Live-счётчики по сезону. |
| `publish_season_results(uuid)` | `authenticated` + `is_admin()` | Перевести сезон в `completed`, выставить `results_published_at`. Идемпотентна. |
| `is_admin()` | `authenticated`, `anon` | `true` для `admin`. Без `auth.uid()` возвращает `false`. |
| `is_staff()` | `authenticated`, `anon` | Синоним `is_admin()` в двух-ролевой модели. |

### `cast_vote`

Проверки:

| Условие | SQLSTATE | Сообщение |
|---|---|---|
| `auth.uid() IS NULL` | `28000` | `Authentication required` |
| Сезон не найден | `P0002` | `Season not found` |
| `status <> 'voting'` | `55000` | `Voting is not open` |
| `now() < voting_starts_at` | `55000` | `Voting has not started` |
| `now() >= voting_ends_at` | `55000` | `Voting has ended` |
| Категория неактивна или из другого сезона | `22023` | `Category is not active in this season` |
| Номинант не одобрен или из другой категории | `22023` | `Nominee is not available in this category` |
| Повторный голос | `23505` | `You have already voted in this category` |

Сезон блокируется `for share` на время проверки и вставки — защита от гонки с администратором, который закрывает голосование.

### `publish_season_results`

- Проверяет `is_admin()`.
- Переводит `status` в `completed`, выставляет `results_published_at = coalesce(results_published_at, now())`.
- Работает только для `status in ('voting', 'completed')`. Для `draft` / `nominations` — `P0002`.
- Идемпотентна: повторный вызов на уже опубликованном сезоне не падает и не меняет `results_published_at`.

---

## 5. Views

### `public_vote_results`

- Возвращает `(season_id, category_id, nominee_id, vote_count)`.
- Строки появляются только при `status in ('completed', 'archived')` **и** `results_published_at IS NOT NULL`.
- `security_barrier = true` — защита от обхода RLS через view.
- `grant select` для `anon`, `authenticated`.
- До публикации возвращает 0 строк для активного сезона — это ожидаемо.

### `season_ceremony`

- Возвращает `(season_id, year, title, status, ceremony_starts_at, ceremony_ends_at, venue jsonb)`.
- `venue` — объект `{ kind, name, address, city, country_code, url }` без null-полей (`jsonb_strip_nulls`). Если церемония не задана — `{}`.
- `security_barrier = true` — наследует видимость `seasons` (не-`draft`).
- `grant select` для `anon`, `authenticated`.
- Удобна для фронтенда, чтобы не знать раскладку venue-колонок.

---

## 6. Триггеры

| Триггер | Таблица | Назначение |
|---|---|---|
| `protect_profile_role_before_update` | `profiles` | Запрет смены `role` не-администратором |
| `prevent_delete_season_with_votes` | `seasons` | Запрет удаления сезона с голосами |
| `prevent_delete_category_with_votes` | `categories` | Запрет удаления категории с голосами |
| `prevent_delete_nominee_with_votes` | `nominees` | Запрет удаления номинанта с голосами |
| `set_updated_at_seasons` | `seasons` | Автообновление `updated_at` |
| `set_updated_at_categories` | `categories` | Автообновление `updated_at` |
| `set_updated_at_fursonas` | `fursonas` | Автообновление `updated_at` |
| `on_auth_user_created` | `auth.users` | Автосоздание профиля при регистрации |

---

## 7. RLS-политики

### `profiles`

- `Profiles are viewable by owner or staff` — `select` для владельца или staff.
- `Admins manage profiles` — `all` для `admin`.
- `Users update own profile` — `update` только своего профиля.
- Роль защищена триггером `protect_profile_role`.

### `seasons`, `categories`, `nominees`

- `Staff manage *` — `all` для `is_staff()`.
- Публичное чтение — только для не-`draft` сезонов, активных категорий и одобренных номинантов.

### `fursonas`, `social_links`, `gallery_items`

- `Staff manage *` — `all` для `is_staff()`.
- Публичное чтение — `true`.

### `votes`

- `Voters read own votes` — `select` для `voter_id = auth.uid()` или `is_staff()`.
- **Нет политики на запись** — только через `cast_vote()`.

### `admin_audit_log`

- `Admins read audit log` — `select` для `is_admin()`.
- `insert` — через RPC, не напрямую.

### Storage

Bucket `furwards-media`:

- `Public can view` — `select` для всех.
- `Staff can upload / update / delete` — только `is_staff()`.

Ограничения bucket: `file_size_limit = 10 MiB`, `allowed_mime_types = image/jpeg, image/png, image/webp, image/gif`.

---

## 8. Установка

### Новая локальная БД

```bash
supabase start
supabase db reset --no-seed    # применит все миграции с нуля
supabase test db               # прогонит pgTAP: 6 файлов, 42 теста
```

Ожидаемо: `All tests successful`.

### Существующий Supabase project

1. Создай проект в Supabase Dashboard.
2. Привяжи репозиторий:

```bash
supabase link --project-ref <project-ref>
```

1. Применить миграции:

```bash
supabase db push
```

1. В Storage появится bucket `furwards-media`.
2. В Authentication настрой способ входа и разрешённые redirect URLs.
3. Назначь администратора (см. ниже).

**Не применяй миграции вручную через SQL Editor** — иначе история разойдётся с репозиторием, и следующий `db push` может упасть.

> **Замечание про `pgtap`:** расширение `pgtap` устанавливается миграцией `bootstrap_extensions.sql`. В managed Supabase оно может быть недоступно. Если `supabase db push` падает на `create extension if not exists pgtap` — на staging/prod вынеси установку `pgtap` в отдельную bootstrap-миграцию, которая выполняется с условием, или отключи тесты в CI перед пушем. Локально и в CI `pgtap` работает.

### Seed

`supabase/seed/seed.sql` — опциональные демо-данные (один сезон `2026` в статусе `nominations`). Применяется при `supabase db reset` (без `--no-seed`). Не содержит реальных номинантов.

---

## 9. Локальная разработка в Docker

Supabase CLI поднимает backend в Docker-контейнерах. Нужны Docker Desktop и [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started).

```bash
make backend      # только Supabase
make db-reset     # пересобрать локальную БД по миграциям (сбрасывает данные)
make up           # Supabase + Nginx (frontend на :8080)
make down         # остановить всё
```

| Сервис | URL |
| --- | --- |
| API (Kong) | `http://127.0.0.1:54321` |
| PostgreSQL | `127.0.0.1:54322` |
| Studio | `http://127.0.0.1:54323` |
| Mailpit | `http://127.0.0.1:54324` |

Конфигурация локального стека — `supabase/config.toml`.

Frontend сейчас остаётся в demo-режиме: читает JSON и хранит выбор в `localStorage`. Наличие запущенного Supabase само по себе не подключает страницу к API — клиентская интеграция и авторизация настраиваются отдельно.

---

## 10. Назначение администратора

После того как пользователь хотя бы раз зарегистрировался, найди его UUID в Authentication → Users и выполни в SQL Editor:

```sql
update public.profiles
set role = 'admin'
where id = 'UUID_ПОЛЬЗОВАТЕЛЯ';
```

Не выполняй с непроверенным UUID. Роль `admin` нельзя назначить из браузера: триггер `protect_profile_role` запрещает пользователю повысить собственные привилегии.

Публичной регистрации администраторов нет. Первый администратор назначается вручную.

---

## 11. Примеры запросов

### Добавить сезон

```sql
insert into public.seasons (year, title, slug, description, status)
values (2027, 'CLAY AWARDS 2027', '2027', 'Премия 2027 года', 'draft')
returning id;
```

### Задать место и время церемонии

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

Для онлайн-церемонии достаточно `venue_kind = 'online'`, `venue_url`, `venue_name` и времени. `address`/`city`/`country_code` оставь пустыми.

### Добавить категорию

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

`banner_url` — необязателен; если пусто, страница покажет `icon`.

### Добавить fursona и участие в номинации

```sql
insert into public.fursonas (slug, display_name, short_bio, avatar_url)
values ('fursona-slug', 'Имя', 'Короткое описание',
        'https://<project>.supabase.co/storage/v1/object/public/furwards-media/avatars/fursona-slug.webp')
returning id;

insert into public.nominees (season_id, category_id, fursona_id, sort_order, is_approved)
values ('<SEASON_UUID>', '<CATEGORY_UUID>', '<FURSONA_UUID>', 10, true)
returning id;
```

Публикуй номинанта только после проверки данных, выставив `is_approved = true`.

### Открыть голосование

```sql
update public.seasons
set status = 'voting',
    voting_starts_at = now(),
    voting_ends_at = now() + interval '7 days',
    results_published_at = null
where id = '<SEASON_UUID>';
```

`results_published_at` должен оставаться `null` до публикации.

### Опубликовать результаты

```sql
select public.publish_season_results('<SEASON_UUID>');
```

Или из админ-панели (когда появится). После этого `public_vote_results` начнёт возвращать строки.

### Посмотреть live-статистику (как admin)

```sql
select * from public.admin_vote_results('<SEASON_UUID>');
```

### Посмотреть публичные результаты

```sql
select * from public.public_vote_results
where season_id = '<SEASON_UUID>'
order by category_id, vote_count desc;
```

### Посмотреть церемонию

```sql
select * from public.season_ceremony
where season_id = '<SEASON_UUID>';
```

---

## 12. Изображения

- Загружай файлы в Storage bucket `furwards-media`.
- В таблицах храни **публичный URL** объекта (`https://<project>.supabase.co/storage/v1/object/public/furwards-media/...`).
- Лимит — 10 MiB, MIME — `jpeg/png/webp/gif`.
- Запись в bucket — только `admin`.
- Не используй внешние изображения без разрешения автора.
- Для приватных файлов нужен отдельный bucket с signed URLs — в текущей конфигурации не настроено.

---

## 13. Результаты

- **Во время голосования** live-счётчики доступны только администратору через `admin_vote_results()`.
- **После публикации** (`status in ('completed', 'archived')` и `results_published_at IS NOT NULL`) агрегаты доступны всем через `public_vote_results`.
- **Сырые строки `votes`** не видны анонимам; пользователь видит только свой голос; администратор — все.

`public_vote_results` имеет `security_barrier = true` — защита от обхода RLS через view.

---

## 14. Тесты

6 файлов, 42 теста в `supabase/tests/database/`. Покрытие — в [BACKEND_IMPLEMENTATION.md](./BACKEND_IMPLEMENTATION.md#9-тесты).

Запуск:

```bash
supabase db reset --no-seed
supabase test db
```

CI: `.github/workflows/db-tests.yml` прогоняет тесты на чистой БД при изменениях в `supabase/**`.

---

## 15. Что **не** решает схема

- **Sybil-атаки.** Уникальность голоса на пользователя не защищает от множества аккаунтов.
- **Автоматизированные атаки.** Нужен rate limiting перед `cast_vote`.
- **Утечка anon key.** Anon key — публичный по дизайну; защита — в RLS.
- **Компрометация OAuth-провайдера.** Вне нашего контроля.

Перед публичным запуском добавь CAPTCHA и rate limiting. Подробнее — [BACKEND_IMPLEMENTATION.md](./BACKEND_IMPLEMENTATION.md#10-что-не-решает-backend).