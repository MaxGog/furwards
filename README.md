# 🦊 Furwards

**CLAY AWARDS** — одностраничный демонстрационный сайт премии сообщества. Категории, описание и авторы загружаются из JSON. Голосование имитируется локально в браузере и не отправляет данные на сервер.

> Это визуальный прототип: карточки-упаковки и локальная имитация голосования. Реальные номинанты, подсчёт результатов и серверная запись голосов пока не подключены.

## ✨ Возможности и направление развития

- [x] Одностраничный адаптивный frontend на HTML, CSS и Vanilla JavaScript.
- [x] Девять категорий, загружаемых из JSON.
- [x] Анимация открытия карточки и локальная имитация выбора.
- [x] JSON-конфигурация бренда, описания и контактов команды.
- [x] Реляционная схема PostgreSQL для сезонов и номинаций.
- [x] Отдельные профили фурри с аватарками, социальными ссылками и галереями.
- [x] Supabase repository layer и RPC для голосования.
- [ ] Полноценная страница профиля fursona.
- [ ] Административная панель для управления сезонами, категориями и номинантами.
- [ ] UI загрузки медиа в Supabase Storage.
- [ ] Страница результатов с публичной статистикой.
- [ ] CAPTCHA, rate limiting и дополнительные anti-abuse меры.
- [ ] Автоматические тесты и CI.

## 🧱 Технологии

| Область | Технология |
|---|---|
| Frontend | HTML5, CSS3, Vanilla JavaScript (ES Modules) |
| Локальный запуск | Nginx в Docker Compose |
| Публикация | GitHub Pages |
| Database | Supabase PostgreSQL |
| Auth | Supabase Auth |
| Media | Supabase Storage |
| Data access | Supabase JS v2 |

## 🚀 Локальный запуск

```bash
make up
```

Нужны запущенный Docker (Docker Desktop на macOS) и [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started). На macOS CLI можно установить через `brew install supabase/tap/supabase`. Команда запускает локальный Supabase-стек в Docker и Nginx для фронтенда.

- Сайт: `http://localhost:8080`
- Supabase API: `http://localhost:54321`
- Supabase Studio: `http://localhost:54323`

Файлы сайта подключены как read-only mounts: изменения в `assets/`, `data/`, `index.html` и `config.js` появляются без пересборки. Остановить оба окружения: `make down`. Пересоздать локальную базу по миграциям и seed: `make db-reset` (сбрасывает локальные данные).

Можно запускать части отдельно: `make frontend` или `make backend`. Не запускай `index.html` через `file://`: браузер блокирует часть запросов `fetch` и ES Modules.

## 🌐 Публикация на GitHub Pages

1. Открой репозиторий → **Settings → Pages**.
2. Выбери **Deploy from a branch**.
3. Укажи ветку `main` и папку `/ (root)`.
4. Сохрани настройки и дождись публикации.

Проект использует относительные пути (`./assets`, `./data`), поэтому подходит для GitHub Pages и репозитория, опубликованного как project site.

## 🔌 Подключение Supabase

1. Создай проект Supabase.
2. Выполни SQL миграцию `supabase/migrations/202611250001_initial_schema.sql` в SQL Editor.
3. В `config.js` укажи Project URL и публичный anon/publishable key.
4. В Supabase Authentication настрой Discord OAuth (или выбери другой поддерживаемый провайдер и измени `authProvider`).
5. Добавь адрес GitHub Pages и локальный адрес в список разрешённых Redirect URLs.
6. Назначь администратора по инструкции в [`docs/DATABASE.md`](docs/DATABASE.md).

`config.js` содержит только публичные клиентские параметры. **Никогда не помещай `service_role` key, database password или OAuth client secret в frontend, GitHub Pages или публичный репозиторий.** RLS и серверные функции должны защищать данные независимо от клиента.

Текущая страница всегда работает как демо: выбор хранится в localStorage и не является реальным голосованием. Данные страницы редактируются в `data/site.json` и `data/years/2026.json`. Подробности — в [руководстве по демо-сайту](docs/DEMO.md).

## 🗂️ Структура проекта

```text
furwards/
├── .github/                 # issue / pull request templates
├── assets/
│   ├── css/                 # дизайн-система и стили
│   ├── images/              # локальные изображения
│   └── js/
│       ├── core/            # инфраструктура приложения
│       ├── pages/           # страницы и UI rendering
│       ├── features/        # пользовательские сценарии
│       └── services/        # Supabase repositories и API
├── data/                    # JSON fallback для демо
├── docs/                    # архитектура, БД и контент-гайд
├── Dockerfile              # Nginx frontend image
├── compose.yaml            # local frontend container
├── Makefile                # make up / down / db-reset
├── supabase/
│   ├── config.toml         # Supabase CLI local Docker stack
│   ├── migrations/          # версия схемы БД
│   └── seed/                # стартовые данные
├── config.js               # публичная frontend-конфигурация
├── index.html
└── README.md
```

## 📚 Документация

- [Архитектура проекта](docs/ARCHITECTURE.md)
- [Схема базы данных и установка Supabase](docs/DATABASE.md)
- [Руководство по добавлению контента](docs/CONTENT_GUIDE.md)
- [Участие в разработке](CONTRIBUTING.md)
- [Политика безопасности](SECURITY.md)
- [История изменений](CHANGELOG.md)

## 🗳️ Модель голосования

Один авторизованный пользователь может иметь один актуальный голос в каждой категории одного сезона. Повторное голосование за другую кандидатуру заменяет предыдущий выбор. Вставка выполняется RPC `cast_vote`, а не прямой записью из браузера.

Это ограничивает повторные голоса с одного аккаунта, но само по себе не предотвращает регистрацию множества аккаунтов или автоматизированные атаки. Перед реальным конкурсом добавь CAPTCHA, rate limiting, правила допуска, модерацию и мониторинг.

## 🤝 Вклад

Предложения по номинациям, дизайну, доступности и функциональности приветствуются. Перед крупными изменениями создай issue, чтобы согласовать направление работы.

## 📄 License

Лицензия пока не выбрана. До добавления файла `LICENSE` права на исходный код остаются у правообладателя; не предполагай, что проект автоматически распространяется под MIT или другой open-source лицензией.
