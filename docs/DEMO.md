# Demo-режим Furwards

Документ описывает, как работает **demo-режим** сайта: запуск без backend, редактирование контента через JSON, устройство интерфейса и границы прототипа.

Demo-режим — это текущее состояние frontend. Backend (схема БД, RLS, RPC, тесты, CI) уже готов, но голосование ещё не переключено на сервер. Пока `assets/js/features/voting.js` пишет в `localStorage`, любой голос — имитация.

Связанные документы: [CONTENT_GUIDE.md](./CONTENT_GUIDE.md), [ARCHITECTURE.md](./ARCHITECTURE.md), [BACKEND_IMPLEMENTATION.md](./BACKEND_IMPLEMENTATION.md), [DATABASE.md](./DATABASE.md).

---

## 1. Быстрый запуск

### Вариант A: только frontend, без Supabase

Подойдёт для правки вёрстки, контента и логики demo-режима.

```bash
python3 -m http.server 8000
```

Открой `http://localhost:8000`.

### Вариант B: полный локальный стек

Нужны Docker Desktop и [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started).

```bash
make up
```

Поднимает Supabase (PostgreSQL, Auth, Storage, Studio, PostgREST) и Nginx с frontend.

| Сервис | URL |
| --- | --- |
| Сайт | `http://127.0.0.1:8080` |
| Supabase API | `http://127.0.0.1:54321` |
| Supabase Studio | `http://127.0.0.1:54323` |
| Mailpit (SMTP) | `http://127.0.0.1:54324` |

Остановить: `make down`.

### ⚠️ Не открывай через `file://`

Браузер заблокирует `fetch` для JSON и ES Modules. Нужен HTTP-сервер.

---

## 2. Как demo-режим выбирает источник данных

`config.js` в корне:

```js
window.FURWARDS_CONFIG = {
  supabaseUrl: "",
  supabaseAnonKey: "",
  authProvider: "discord"
};
```

- **Пустые `supabaseUrl` / `supabaseAnonKey`** → demo-режим. Контент читается из JSON, голоса — в `localStorage`.
- **Заполненные** → frontend может читать данные из Supabase (сезоны, категории, номинантов), но **запись голосов пока всё равно в `localStorage`**: переключение `voting.js` на RPC ещё не завершено.

Правило: если для сезона есть данные и в JSON, и в БД — при заполненном `config.js` используется Supabase. Не веди один сезон двумя способами одновременно.

---

## 3. Где менять содержание

- `data/site.json` — бренд, слоган, главный заголовок, описание проекта, команда (`credits`), контакты.
- `data/years.json` — активный сезон (`activeYear`) и список доступных лет.
- `data/years/2026.json` — описание, год, окно голосования, спонсор (`sponsor`), категории (`categories`).

### Категория

В массиве `categories`:

```json
{
  "id": "best-streamer",
  "title": "Стример года",
  "description": "Самый яркий стример сезона",
  "nominees": []
}
```

- `id` — уникальный, стабильный, латиницей. **Не меняй после публикации** — слетят голоса в demo-режиме (ключ в `localStorage` привязан к `id`).
- `title`, `description` — видны на карточке.
- Порядок карточек = порядок элементов массива.

### Участник

В массиве `nominees` категории:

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
- `credits` в `data/site.json` — массив `{ role, name, url }`. Если ссылки нет — оставь `url: ""`.

### Изображения

- Баннеры участников 2026: `assets/images/2026/nominees/`.
- Логотип: `assets/images/2026/clay-awards-logo.webp`.
- Используй относительные пути (`./assets/...`) — работает на GitHub Pages как project site.

Подробнее о контенте — в [CONTENT_GUIDE.md](./CONTENT_GUIDE.md).

---

## 4. Как устроен интерфейс

```
index.html
└── assets/js/app.js                 # composition root: конфиг + роутинг
    ├── core/data.js                 # чтение JSON
    ├── core/storage.js              # localStorage для голосов
    ├── services/season-repository.js # чтение сезона (JSON или Supabase)
    ├── pages/pages.js               # разметка главной и карточек
    ├── features/nomination-list.js  # список участников категории
    └── features/voting.js           # голосование (demo)
```

### Роли файлов

- `assets/js/app.js` — загружает `config.js` и активный сезон, монтирует страницу, запускает интерактивные модули.
- `assets/js/core/data.js` — читает JSON из `data/`.
- `assets/js/core/storage.js` — сохраняет выбор в `localStorage` по ключу `furwards:v1:<год>`.
- `assets/js/services/season-repository.js` — единая точка чтения сезона: JSON или Supabase (в зависимости от `config.js`).
- `assets/js/pages/pages.js` — HTML главной страницы и карточек категорий.
- `assets/js/features/nomination-list.js` — список участников выбранной категории.
- `assets/js/features/voting.js` — обработка клика по участнику: анимация, «диалог», запись в `localStorage`.
- `assets/css/awards.css` — оформление, адаптивная сетка, анимации карточек.

### Что происходит при клике

1. Карточка участника анимированно открывается.
2. Появляется диалог с индикатором загрузки (~650 мс).
3. Выбор сохраняется в `localStorage`.
4. Показывается подтверждение.

Ограничение «один голос на категорию» действует **только в этом браузере**.

---

## 5. Как сбросить demo-голоса

Удали ключи `furwards:v1:<год>` в `localStorage` через DevTools → Application → Local Storage. Или выполни в консоли:

```js
Object.keys(localStorage)
  .filter(k => k.startsWith('furwards:v1:'))
  .forEach(k => localStorage.removeItem(k));
```

После этого можно голосовать заново. В demo-режиме это нормально; после переключения на backend голос станет неизменяемым.

---

## 6. Границы прототипа

| Что работает | Что не работает |
| --- | --- |
| Просмотр сезона, категорий, участников | Голос не отправляется на сервер |
| Анимация карточки, «диалог» подтверждения | Нет авторизации |
| Ограничение «один голос» в браузере | Ограничение обходится очисткой `localStorage` или другим устройством |
| Сброс голосов через DevTools | Нет серверной проверки времени |
| — | Нет live-статистики, нет публикации результатов |

**Demo-режим — не реальное голосование.** Не используй его для настоящей премии. Любой голос можно обойти: достаточно открыть DevTools или зайти с другого браузера.

---

## 7. Что меняется после переключения на backend

Когда frontend переключат на Supabase, demo-режим останется только как fallback (при пустом `config.js`). В реальном режиме:

- голос уходит через `supabase.rpc('cast_vote', ...)`;
- один голос на пользователя в категории, **неизменяемый** — после записи отозвать или изменить нельзя;
- время голосования проверяется **на сервере** через `now()`;
- live-статистика — только для `admin`;
- публичные результаты — только после `publish_season_results()`;
- авторизация — через Supabase Auth (Discord → Telegram OIDC).

Подробнее про модель голосования — в [BACKEND_IMPLEMENTATION.md](./BACKEND_IMPLEMENTATION.md). Про схему — в [DATABASE.md](./DATABASE.md).

### Что нужно сделать

1. `assets/js/services/vote-repository.js` — обёртка над `supabase.rpc('cast_vote', ...)`.
2. `assets/js/services/season-repository.js` — чтение сезона, категорий, номинантов из Supabase.
3. `assets/js/services/profile-repository.js` — чтение профиля и роли.
4. `assets/js/features/voting/voting.js` — заменить `localStorage` на `vote-repository`, **честно** показывать ошибки (`23505` → «ты уже голосовал», `55000` → «голосование закрыто», `22023` → «участник недоступен», `28000`/`42501` → «нужно войти»).
5. `config.js` — прописать локальные `supabaseUrl` и `anon key`.
6. Создать тестовых пользователей (`voter` и `admin`) для локальной проверки.

После этого `core/storage.js` можно удалить — он больше не нужен.

---

## 8. Что не делать в demo-режиме

- **Не показывать demo-голоса как настоящие результаты.** Это имитация.
- **Не смешивать JSON и Supabase для одного сезона.** Выбери один источник.
- **Не публиковать demo-сайт как «настоящее голосование»** без предупреждения. README и этот документ явно говорят: demo — не голосование.
- **Не переносить логику demo-режима в реальный backend.** Правила голосования живут в SQL (RPC + RLS + триггеры), а не в `voting.js`.
- **Не менять `id` категорий и участников после публикации** — слетят голоса в `localStorage`.