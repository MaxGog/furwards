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
| `20261226000001_admin_rpc.sql` | 12 `admin_*` RPC (CRUD сезонов, категорий, номинантов, фурсон; read-функции для админки) с записью в `admin_audit_log`. `publish_season_results` переопределена с audit. |

### Правила

- Не переименовывай уже применённые миграции.
- Не переписывай их содержимое — пиши новую миграцию.
- Новая таблица с пользовательскими данными → RLS → тесты.
- Новая RPC → `revoke ... from anon`, `grant ... to authenticated` → тесты.
- Новая `admin_*` RPC → `is_admin()` check (42501) + запись в `admin_audit_log` + тест в `07_admin_rpc.test.sql`.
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
- `is_approved` — до проверки `false`, после — `true`. Новый номинант создаётся с `is_approved = false` через `admin_add_nominee`.
- Составной FK `nominees_category_season_fk` → `categories(id, season_id)`.

**`votes`**

- `UNIQUE (season_id, category_id, voter_id)` — один голос на пользователя в категории.
- Составной FK `votes_nominee_fk (nominee_id, season_id, category_id)` → `nominees(id, season_id, category_id)` — нельзя проголосовать за номинанта из другой категории или сезона.
- `voter_id` → `auth.users.id` `on delete cascade`.
- **Нет политики на прямой `INSERT/UPDATE/DELETE`** — запись только через `cast_vote()`.

**`admin_audit_log`**

- `actor_id`, `action`, `entity_type`, `entity_id`, `payload` (jsonb), `created_at`.
- RLS: `select` только для `is_admin()`.
- `insert` — через `security definer` RPC (`admin_*`, `publish_season_results`), не напрямую из клиента.
- `update` / `delete` политик нет — записи иммутабельны.
- `actor_id` → `auth.users.id` `on delete set null` — история сохраняется после удаления пользователя.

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
- Все `admin_*` RPC и `publish_season_results` пишут запись в `admin_audit_log`.

---

## 4. Функции (RPC)

| Функция | Кто может вызвать | Назначение |
|---|---|---|
| `cast_vote(uuid, uuid, uuid)` | `authenticated` (не `anon`) | Записать голос. Атомарная проверка сезона, категории, номинанта, времени. |
| `admin_vote_results(uuid)` | `authenticated` + `is_admin()` | Live-счётчики по сезону. |
| `publish_season_results(uuid)` | `authenticated` + `is_admin()` | Перевести сезон в `completed`, выставить `results_published_at`. Идемпотентна. Пишет в `admin_audit_log` (`season.publish`). |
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

> **Anon и `cast_vote`:** в миграции `20261125000001_votes_immutable_and_results.sql` стоит `revoke all ... from anon`. PostgREST возвращает `permission denied for function cast_vote` (401) **до** входа в функцию. Frontend (`mapVoteError` в `voting.js`) распознаёт `permission denied` / `Could not find the function` и показывает «Войдите, чтобы проголосовать.».

### `publish_season_results`

- Проверяет `is_admin()`.
- Переводит `status` в `completed`, выставляет `results_published_at = coalesce(results_published_at, now())`.
- Работает только для `status in ('voting', 'completed')`. Для `draft` / `nominations` — `P0002`.
- Идемпотентна: повторный вызов на уже опубликованном сезоне не падает и не меняет `results_published_at`.
- Пишет запись в `admin_audit_log` (`action = 'season.publish'`).

### `admin_*` RPC

Миграция `20261226000001_admin_rpc.sql`. Каждая функция проверяет `is_admin()`, валидирует входные данные, пишет в `admin_audit_log`, возвращает созданную/обновлённую строку. Отозваны у `public` и `anon` (`revoke all`), выданы `authenticated`.

| Функция | Назначение | Audit `action` |
|---|---|---|
| `admin_list_seasons()` | Все сезоны (включая `draft`/`archived`) с числом категорий и номинантов | — (read) |
| `admin_get_season(uuid)` | Полный сезон одним JSONB: категории → номинанты → фурсоны | — (read) |
| `admin_list_fursonas(text default null)` | Список фурсон (автокомплит), поиск по display_name / slug / owner_name | — (read) |
| `admin_create_season(integer, text, text, text, season_status default 'draft')` | Создать сезон | `season.create` |
| `admin_update_season(uuid, text, text, season_status, timestamptz, timestamptz, venue_kind, text, text, text, text, text, timestamptz, timestamptz)` | Полное обновление. Требует `voting_ends_at` при `status = 'voting'`, иначе `22023` | `season.update` |
| `admin_create_category(uuid, text, text, text, text, text, integer)` | Создать категорию | `category.create` |
| `admin_update_category(uuid, text, text, text, text, integer, boolean)` | Обновить категорию (включая `is_active`) | `category.update` |
| `admin_add_nominee(uuid, uuid, uuid, integer, text)` | Добавить номинанта с `is_approved = false` | `nominee.create` |
| `admin_set_nominee_approved(uuid, boolean)` | Одобрить / снять одобрение | `nominee.approve` / `nominee.unapprove` |
| `admin_delete_nominee(uuid)` | Удалить. Если по нему есть голоса — `23503` из `prevent_delete_with_votes` | `nominee.delete` |
| `admin_create_fursona(text, text, text, text, text, text, text, text)` | Создать фурсону | `fursona.create` |
| `admin_update_fursona(uuid, text, text, text, text, text, text, text)` | Обновить | `fursona.update` |

Все `admin_*` RPC доступны только через `authenticated`. Аноним получает `permission denied for function ...` (401) от PostgREST. `voter` может вызвать (грант есть), но внутренняя проверка `is_admin()` → `42501 Administrator access required`.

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
- `insert` — через `security definer` RPC (`admin_*`, `publish_season_results`), не напрямую.
- `update` / `delete` политик нет — записи иммутабельны.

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
supabase test db               # прогонит pgTAP: 7 файлов, 58 тестов
```

Ожидаемо: `All tests successful`, `Files=7, Tests=58, Result: PASS`.

### Существующий Supabase project

1. Создай проект в Supabase Dashboard.
2. Привяжи репозиторий:

   ```bash
   supabase link --project-ref <project-ref>
   ```

3. Применить миграции:

   ```bash
   supabase db push
   ```

4. В Storage появится bucket `furwards-media`.
5. В Authentication настрой способ входа и разрешённые redirect URLs.
6. Назначь администратора (см. §10).

**Не применяй миграции вручную через SQL Editor** — иначе история разойдётся с репозиторием, и следующий `db push` может упасть.

> **Замечание про `pgtap`:** расширение устанавливается миграцией `bootstrap_extensions.sql`. В managed Supabase оно может быть недоступно. Если `supabase db push` падает на `create extension if not exists pgtap` — на staging/prod вынеси установку `pgtap` в отдельную bootstrap-миграцию с условием или отключи тесты в CI перед пушем. Локально и в CI `pgtap` работает.

### Seed

`supabase/seed/seed.sql` — опциональные демо-данные (один сезон `2026` в статусе `nominations`). Применяется при `supabase db reset` (без `--no-seed`). Не содержит реальных номинантов.

Для полноценного локального стенда (сезон + категория + фурсона + одобренный номинант) расширь `seed.sql` — тогда после `db reset` можно сразу голосовать.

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

Frontend подключён к Supabase: если `config.js` заполнен — сезон, категории и номинанты читаются из БД, авторизация через Supabase Auth, голос уходит через `cast_vote`. JSON в `data/` — fallback при пустом `config.js`; в этом режиме **голоса не работают**. Админ-панель — `http://localhost:8080/admin.html`.

---

## 10. Назначение администратора

Первый администратор назначается вручную через Supabase SQL Editor. **Прямой `UPDATE` не пройдёт:** триггер `protect_profile_role` проверяет `is_admin()`, а в SQL Editor `auth.uid() = null` → `is_admin() = false` → `raise exception 'Only an administrator can change user roles'`.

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

`session_replication_role = replica` отключает пользовательские триггеры в текущей транзакции. Тот же приём используется в pgTAP-тестах (`02_rls_profiles.test.sql`, `07_admin_rpc.test.sql`) для setup админа.

Проверь результат:

```sql
select u.email, p.role
from auth.users u
join public.profiles p on p.id = u.id
where u.email = 'твой@email';
```

Если строки в `profiles` нет (триггер `on_auth_user_created` не сработал) — создай вручную:

```sql
insert into public.profiles (id, username, display_name, role)
select u.id, 'admin_' || left(md5(u.id::text), 16), u.email, 'admin'
from auth.users u
where u.email = 'твой@email'
on conflict (id) do update set role = 'admin';
```

Публичной регистрации администраторов нет. Роль `admin` нельзя назначить из браузера: триггер `protect_profile_role` запрещает пользователю повысить собственные привилегии даже через прямой `UPDATE` своего профиля.

---

## 11. Примеры запросов

> Все операции создания/обновления в админке идут через `admin_*` RPC (см. §4). SQL ниже — для SQL Editor, скриптов и понимания модели. В админке (`admin.html`) то же самое делается через UI.

### Создать сезон

Через админку: форма «Создать сезон» → `admin_create_season(2027, 'CLAY AWARDS 2027', '2027', ..., 'draft')`.

Через SQL:

```sql
insert into public.seasons (year, title, slug, description, status)
values (2027, 'CLAY AWARDS 2027', '2027', 'Премия 2027 года', 'draft')
returning id;
```

### Задать место и время церемонии

Через админку: `#season/:id`, поля `venue_*` и `ceremony_*` → `admin_update_season(...)`.

Через SQL:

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

Через админку: `#season/:id` → форма «Создать категорию» → `admin_create_category(...)`.

Через SQL:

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

### Добавить fursona

Через админку: вкладка «Фурсоны» → форма «Создать фурсону» → `admin_create_fursona(...)`.

Через SQL:

```sql
insert into public.fursonas (slug, display_name, short_bio, avatar_url)
values ('fursona-slug', 'Имя', 'Короткое описание',
        'https://<project>.supabase.co/storage/v1/object/public/furwards-media/avatars/fursona-slug.webp')
returning id;
```

### Добавить участие в номинации

Через админку: `#season/:id` → раскрыть категорию → `<select>` с фурсонами → «Добавить» → `admin_add_nominee(...)`. Создаётся с `is_approved = false`. Затем «Одобрить» → `admin_set_nominee_approved(id, true)`.

Через SQL:

```sql
insert into public.nominees (season_id, category_id, fursona_id, sort_order, is_approved)
values ('<SEASON_UUID>', '<CATEGORY_UUID>', '<FURSONA_UUID>', 10, false)
returning id;
```

Публикуй номинанта только после проверки данных, выставив `is_approved = true` (или через `admin_set_nominee_approved`).

### Открыть голосование

Через админку: `#season/:id`, `status = voting`, задать `voting_starts_at` и `voting_ends_at` → «Сохранить». `admin_update_season` вернёт `22023`, если `voting_ends_at` пусто при `status = 'voting'`.

Через SQL:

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

Через админку: `#publish/:id` → кнопка «Опубликовать результаты» → `publish_season_results('<season>')`.

Через SQL:

```sql
select public.publish_season_results('<SEASON_UUID>');
```

После этого `public_vote_results` начнёт возвращать строки, а в `admin_audit_log` появится запись `season.publish`.

### Посмотреть live-статистику (как admin)

Через админку: `#publish/:id` — карточки по категориям с голосами, отсортированные по убыванию.

Через SQL:

```sql
select * from public.admin_vote_results('<SEASON_UUID>');
```

### Посмотреть публичные результаты

```sql
select * from public.public_vote_results
where season_id = '<SEASON_UUID>'
order by category_id, vote_count desc;
```

### Посмотреть аудит

```sql
select actor_id, action, entity_type, entity_id, payload, created_at
from public.admin_audit_log
order by created_at desc
limit 50;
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
- UI загрузки в админке пока нет — URL вводится вручную в форму (поле `avatar_url` / `banner_url`). Загрузка через `storage.from(...).upload(...)` — в планах.

---

## 13. Результаты

- **Во время голосования** live-счётчики доступны только администратору через `admin_vote_results()`.
- **После публикации** (`status in ('completed', 'archived')` и `results_published_at IS NOT NULL`) агрегаты доступны всем через `public_vote_results`.
- **Сырые строки `votes`** не видны анонимам; пользователь видит только свой голос; администратор — все.

`public_vote_results` имеет `security_barrier = true` — защита от обхода RLS через view.

---

## 14. Тесты

7 файлов, 58 тестов в `supabase/tests/database/`. Покрытие — в [BACKEND_IMPLEMENTATION.md](./BACKEND_IMPLEMENTATION.md#7-ручная-проверка).

| Файл | Покрытие |
| --- | --- |
| `01_schema.test.sql` | Таблицы, функции, view, enum — существуют |
| `02_rls_profiles.test.sql` | RLS: voter видит только свой профиль, не может повысить роль |
| `03_cast_vote.test.sql` | Первый голос, дубликат, неактивная категория, неодобренный номинант, anon |
| `04_results_visibility.test.sql` | Live-статистика только для admin, публичные результаты только после публикации |
| `05_deletion_guards.test.sql` | Запрет удаления сущностей с голосами |
| `06_admin_publish.test.sql` | `publish_season_results`: права, идемпотентность, запрет публикации draft |
| `07_admin_rpc.test.sql` | `admin_*` RPC: anon/voter → `42501`, запись в `admin_audit_log`, дубликат года, валидация `voting_ends_at`, вложенный JSON, новый номинант не одобрен по умолчанию |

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
- **Утечка publishable / anon key.** Ключ публичный по дизайну; защита — в RLS.
- **Компрометация OAuth-провайдера.** Вне нашего контроля.
- **Проверка содержимого медиа.** Storage ограничивает MIME и размер, но не анализирует содержимое (например, метаданные в `webp`).

Перед публичным запуском добавь CAPTCHA и rate limiting. Подробнее — [BACKEND_IMPLEMENTATION.md](./BACKEND_IMPLEMENTATION.md#8-что-не-решает-backend).
