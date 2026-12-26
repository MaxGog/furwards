# Руководство по наполнению Furwards

Документ описывает, как добавлять и редактировать контент: категории, участников, профили, ссылки, галереи. Основной способ — через **админ-панель** (`admin.html`); SQL — для продвинутых случаев и когда админка недоступна. JSON в `data/` — только fallback, если `config.js` пустой.

Связанные документы: [DATABASE.md](./DATABASE.md), [BACKEND_IMPLEMENTATION.md](./BACKEND_IMPLEMENTATION.md), [ARCHITECTURE.md](./ARCHITECTURE.md).

---

## 1. Три способа вести контент

| Способ | Где | Когда использовать |
|---|---|---|
| **Админ-панель** | `http://localhost:8080/admin.html` → `admin_*` RPC | **Основной.** Создание сезонов, категорий, номинантов, фурсон; публикация. Всё с валидацией и audit trail. |
| **SQL Editor** | Supabase Studio → SQL Editor | Продвинутые случаи: массовый импорт, назначение первого админа, восстановление. |
| **JSON** | `data/site.json`, `data/years/<год>.json` | Fallback, если `config.js` пустой. Только для вёрстки без backend. **Голоса не работают.** |

**Правило:** один сезон ведётся одним способом. Не смешивай JSON и БД для одного сезона — иначе на странице будет расхождение.

---

## 2. Админ-панель — основной способ

### Вход

1. Открой `http://localhost:8080/admin.html`.
2. Войди существующим email/password. Если пользователя нет — создай через кнопку «Войти» на публичном сайте, потом вернись.
3. Назначь себя администратором в SQL Editor (однократно, см. [DATABASE.md §10](./DATABASE.md#10-назначение-администратора)):

```sql
begin;
  set local session_replication_role = replica;
  update public.profiles
  set role = 'admin'
  where id = (select id from auth.users where email = 'твой@email');
  set local session_replication_role = origin;
commit;
```

1. Обнови `admin.html` → попадёшь в `#seasons`.

### Создать сезон

1. `#seasons` → форма «Создать сезон» внизу.
2. Заполни: год, slug, название, описание.
3. Создаётся в статусе `draft` — публично не виден.

После создания сезон появится в таблице. Клик по названию → `#season/:id`.

### Настроить сезон

На `#season/:id` — форма с полями:

| Поле | Что |
| --- | --- |
| Название | Отображается в hero и на странице результатов |
| Статус | `draft` → `nominations` → `voting` → `completed` → `archived` |
| Описание | Показывается в hero |
| Голосование: старт / конец | `datetime-local`. `voting_ends_at` обязателен при `status = 'voting'` (иначе `22023`) |
| Тип церемонии | `online` / `offline` / `hybrid` |
| Название площадки | «ConFuzzled», «Twitch stream» |
| Адрес / город / страна | Только для офлайн/гибрид. Страна — ISO-2 uppercase (`GB`) |
| URL площадки/стрима | `https://...` |
| Церемония: старт / конец | Независимо от окна голосования |

Все изменения пишутся в `admin_audit_log` (`season.update`).

### Создать категорию

На `#season/:id`, форма «Создать категорию» внизу:

| Поле | Что |
| --- | --- |
| Название | «Лучший стример» |
| Slug | `best-streamer` — уникальный в пределах сезона |
| Иконка | Эмодзи (`🎥`) или текстовый идентификатор |
| Порядок | `sort_order` — порядок отображения на публичном сайте |
| Описание | Критерий номинации |
| Баннер URL | `https://...` или `/...` — баннер/обложка категории |

Категории показываются в порядке `sort_order`. Категория с `is_active = false` не видна публично и не принимает голоса.

### Создать фурсону

Вкладка «Фурсоны» → форма «Создать фурсону»:

| Поле | Что |
| --- | --- |
| Slug | `my-fursona` — уникальный глобально |
| Имя | Отображается на карточке |
| Владелец | Автор персонажа (опционально) |
| Аватар URL | `https://...` — картинка на карточке |
| Короткое описание | Показывается на карточке |
| Баннер URL | `https://...` — обложка профиля (опционально) |
| Профиль URL | `https://...` — внешний профиль (ссылка «Профиль ↗») |

Один fursona переиспользуется между сезонами и категориями — не создавай дубль каждый год.

### Добавить номинанта

На `#season/:id` → раскрой категорию (клик по `<summary>`) → форма «Добавить»:

1. Выбери фурсону из `<select>` (автокомплит по `admin_list_fursonas`).
2. Порядок — `sort_order` в категории.
3. Заметка — опционально, показывается вместо короткого описания, если оно пустое.

**Новый номинант создаётся с `is_approved = false`** — публично не виден и не доступен для голосования. Одобрить:

- В списке номинантов клик «Одобрить» → `is_approved = true`.
- Или «Снять» → `is_approved = false`.
- «Удалить» — если по номинанту ещё нет голосов. Если голоса есть — `23503` из `prevent_delete_with_votes`.

### Открыть голосование

На `#season/:id`: `status = voting`, задай `voting_starts_at` (сейчас или раньше) и `voting_ends_at` (через N дней). Сохрани.

- `cast_vote` проверяет: `status = 'voting'`, `now()` внутри окна, категория активна, номинант одобрен.
- `results_published_at` должен оставаться `null` до публикации.

### Опубликовать результаты

`#publish/:id` (кнопка «Публикация →» на форме сезона):

1. Live-статистика — счётчики по категориям, отсортированные по убыванию (только для админа).
2. Кнопка «Опубликовать результаты» → `publish_season_results()` → `status = completed`, `results_published_at = now()`.
3. После этого `public_vote_results` возвращает строки — публика видит результаты на `#results`.

Публикация доступна только из `voting` / `completed`. Повторный вызов идемпотентен.

### Audit log

Все действия пишутся в `admin_audit_log`:

```sql
select actor_id, action, entity_type, entity_id, payload, created_at
from public.admin_audit_log
order by created_at desc
limit 50;
```

`action`: `season.create`, `season.update`, `season.publish`, `category.create`, `category.update`, `nominee.create`, `nominee.approve`, `nominee.unapprove`, `nominee.delete`, `fursona.create`, `fursona.update`.

UI для просмотра audit log в админке пока нет — только SQL Editor.

---

## 3. Модерация перед публикацией

Перед стартом голосования проверь:

- [ ] Все категории активны (`is_active = true`).
- [ ] Все номинанты одобрены (`is_approved = true`).
- [ ] `voting_starts_at` и `voting_ends_at` заполнены и корректны.
- [ ] `status = 'voting'`.
- [ ] `results_published_at IS NULL`.
- [ ] `supabase test db` — зелёный (если менялась схема).
- [ ] CAPTCHA и rate limiting настроены (если это production-запуск).

### Проверка данных номинанта

- **Корректность ссылок.** HTTPS, не 404, не закрытая группа, не приватный аккаунт без доступа.
- **Качество аватарки.** Достаточное разрешение, читаемое изображение, не заглушка.
- **Согласие автора.** Изображения и арты используются с разрешения правообладателя.
- **Отсутствие дублей.** Один fursona не должен дважды попадать в одну категорию (БД это гарантирует через `UNIQUE`, но проверь и на уровне данных).
- **Соответствие номинации.** Участник действительно относится к категории.
- **Отсутствие оскорбительного контента.** Имена, описания, изображения.

---

## 4. SQL Editor — продвинутые случаи

Когда админка недоступна (первый админ, миграция данных, массовый импорт) — SQL Editor (`http://127.0.0.1:54323`).

### Создать сезон

```sql
insert into public.seasons (year, title, slug, description, status)
values (2027, 'CLAY AWARDS 2027', '2027', 'Премия 2027 года', 'draft')
returning id;
```

### Создать категорию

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

### Создать фурсону и номинанта

```sql
insert into public.fursonas (slug, display_name, short_bio, avatar_url)
values ('fursona-slug', 'Имя', 'Короткое описание',
        'https://<project>.supabase.co/storage/v1/object/public/furwards-media/avatars/fursona-slug.webp')
returning id;

insert into public.nominees (season_id, category_id, fursona_id, sort_order, is_approved)
values ('<SEASON_UUID>', '<CATEGORY_UUID>', '<FURSONA_UUID>', 10, true)
returning id;
```

> SQL-путь не пишет в `admin_audit_log`. Если действие важно для истории — используй `admin_*` RPC (через админку или `select public.admin_create_season(...)`).

### Открыть голосование

```sql
update public.seasons
set status = 'voting',
    voting_starts_at = now(),
    voting_ends_at = now() + interval '7 days',
    results_published_at = null
where id = '<SEASON_UUID>';
```

### Опубликовать результаты

```sql
select public.publish_season_results('<SEASON_UUID>');
```

### Посмотреть live-статистику

```sql
select * from public.admin_vote_results('<SEASON_UUID>');
```

### Посмотреть публичные результаты

```sql
select * from public.public_vote_results
where season_id = '<SEASON_UUID>'
order by category_id, vote_count desc;
```

---

## 5. Медиа: Supabase Storage

Файлы хранятся в bucket `furwards-media`:

- публичное чтение;
- запись, обновление, удаление — только для `admin`;
- лимит размера — 10 MiB;
- разрешённые MIME — `image/jpeg`, `image/png`, `image/webp`, `image/gif`.

В таблицах храни **публичный URL** объекта (а не путь) — так проще отображать.

> **UI загрузки в админке пока нет** — URL вводится вручную в форму (поле `avatar_url` / `banner_url`). Загрузить файл можно через Supabase Studio → Storage → bucket `furwards-media` → Upload, потом скопировать публичный URL. Полноценный uploader (`storage.from(...).upload(...)` + превью + прогресс) — в планах.

Если файл нужно сделать приватным — нужен другой bucket и signed URLs (в текущей конфигурации не настроено).

---

## 6. JSON — fallback

Если `config.js` пустой (`supabaseUrl` / `supabaseAnonKey` пусты), frontend читает JSON из `data/`. **Голоса в этом режиме не работают** — `castVote` бросит «Supabase ещё не настроен». Это страховка для вёрстки без backend.

### Где лежит

- `data/site.json` — бренд, слоган, описание, команда, контакты.
- `data/years.json` — активный сезон (`activeYear`) и список доступных лет.
- `data/years/2026.json` — параметры сезона и категории с номинантами.

### Категория

```json
{
  "id": "best-streamer",
  "title": "Стример года",
  "description": "Самый яркий стример сезона",
  "nominees": []
}
```

- `id` — уникальный, стабильный, латиницей.
- `title`, `description` — видны на карточке.
- Порядок карточек = порядок элементов массива.

### Участник

```json
{
  "id": "grinya",
  "name": "Гриня",
  "ownerName": "Автор персонажа",
  "description": "Краткое описание",
  "image": "./assets/images/2026/nominees/grinya.webp",
  "imageAlt": "Баннер участника Гриня",
  "profileUrl": "https://t.me/grinya"
}
```

- `id` — уникальный в пределах категории, стабильный.
- `name` — обязательное.
- `image` — если пусто, карточка покажет инициалы.
- `profileUrl` — только HTTPS.

### Спонсор и команда

- `sponsor` в `data/years/<год>.json` — блок «О премии»: `name`, `image`, `imageAlt`.
- `credits` в `data/site.json` — массив `{ role, name, url }`.

### Изображения

- Баннеры участников: `assets/images/2026/nominees/`.
- Логотип: `assets/images/2026/clay-awards-logo.webp`.
- Используй относительные пути (`./assets/...`) — работает на GitHub Pages как project site.

### Ограничения fallback

- Голоса не работают.
- Нет авторизации.
- Нет публикации результатов.
- Нет админки.

Как только `config.js` заполнен — данные идут из Supabase, JSON **не используется**.

---

## 7. Частые ошибки

| Ошибка | Что не так | Что делать |
| --- | --- | --- |
| `23505` на `nominees` | Тот же fursona уже в этой категории сезона | Найди существующую запись, не создавай дубль |
| `23505` на `votes` | Пользователь уже голосовал в этой категории | Голос неизменяем, это правило |
| `22023` на `cast_vote` | Категория неактивна или номинант не одобрен | Проверь `is_active` и `is_approved` |
| `55000` на `cast_vote` | Сезон не в `voting` или вне окна времени | Проверь `status`, `voting_starts_at`, `voting_ends_at` |
| `22023` на `admin_update_season` | `status = 'voting'`, но `voting_ends_at` пусто | Заполни `voting_ends_at` |
| `23503` на `delete` | Попытка удалить сущность с голосами | Используй `archived` вместо удаления |
| `P0001` на `update profiles` | Попытка сменить роль не-админом (или из SQL Editor без `session_replication_role = replica`) | См. §2 «Вход» и [DATABASE.md §10](./DATABASE.md#10-назначение-администратора) |
| `public_vote_results` пустой после публикации | Не выполнен `publish_season_results` или не выставлен `results_published_at` | Вызови RPC, проверь статус |
| `permission denied for function cast_vote` | Запрос от `anon` | RPC отозвана у `anon`, нужна авторизация |
| `Administrator access required` | `voter` вызывает `admin_*` или `publish_season_results` | Нужна роль `admin` |
| `PGRST116` на публичном сайте | Нет активного сезона в `nominations` / `voting` / `completed` | Создай сезон и переведи в нужный статус (см. §2) |

---

## 8. Где что искать

- **Схема БД, связи, установка Supabase** — [DATABASE.md](./DATABASE.md).
- **Модель голосования, RLS, RPC, audit trail** — [BACKEND_IMPLEMENTATION.md](./BACKEND_IMPLEMENTATION.md).
- **Архитектура и правила импортов** — [ARCHITECTURE.md](./ARCHITECTURE.md).
- **Безопасность и что нельзя коммить** — [SECURITY.md](../SECURITY.md).
- **Участие в разработке** — [CONTRIBUTING.md](../CONTRIBUTING.md).

---

## 9. Что появится позже

- **UI загрузки медиа** в админке (uploader с превью, прогрессом).
- **Страница профиля фурсоны** (`#fursona/:slug` — `full_bio`, соцсети, галерея).
- **Audit log в админке** (сейчас только SQL Editor).
- **Удаление сезонов / категорий** через админку (`admin_delete_*`).
- **Редактирование фурсоны** через UI (`admin_update_fursona` уже есть).
- **Кнопки быстрой смены статуса** («Открыть голосование», «Завершить»).
- **Импорт / экспорт CSV** для массового добавления номинантов и выгрузки результатов.
- **CAPTCHA и rate limiting** перед `cast_vote`.

Пока этих инструментов нет — используй админку, SQL Editor или JSON (fallback).
