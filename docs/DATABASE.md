# База данных Furwards

Используется PostgreSQL в Supabase. Полная начальная схема находится в `supabase/migrations/202611250001_initial_schema.sql`.

## Таблицы

| Таблица | Назначение | Ключевые связи |
|---|---|---|
| `profiles` | Аккаунт и роль пользователя | `auth.users.id` |
| `seasons` | Год и состояние премии | — |
| `categories` | Номинации сезона | `season_id → seasons.id` |
| `fursonas` | Переиспользуемые публичные профили | — |
| `social_links` | Ссылки профиля | `fursona_id → fursonas.id` |
| `gallery_items` | Портфолио профиля | `fursona_id → fursonas.id` |
| `nominees` | Участие fursona в категории | сезон + категория + fursona |
| `votes` | Голос пользователя | сезон + категория + nominee + voter |

## Основные правила целостности

- Год сезона уникален.
- Slug категории уникален в пределах сезона.
- Slug профиля уникален глобально.
- Один fursona не может быть добавлен дважды в одну категорию одного сезона.
- Один пользователь имеет один актуальный голос в категории сезона.
- Составной внешний ключ голоса не позволит проголосовать за номинанта из другой категории или сезона.

## Установка

1. Создайте проект Supabase.
2. Откройте SQL Editor.
3. Выполните миграцию `supabase/migrations/202611250001_initial_schema.sql`.
4. При необходимости выполните `supabase/seed/seed.sql`.
5. В Storage появится публичный bucket `furwards-media` с ограничением на изображения до 10 MiB.
6. В Authentication настройте нужный способ входа и разрешённые redirect URLs.

## Локальная разработка в Docker

Для локального Supabase используется Supabase CLI, который запускает сервисы backend в Docker-контейнерах. Установите Docker Desktop и [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started), затем из корня проекта выполните:

```bash
make backend
make db-reset
```

API будет доступен на `http://127.0.0.1:54321`, Postgres — на `127.0.0.1:54322`, Studio — на `http://127.0.0.1:54323`. `make up` дополнительно запускает фронтенд в Nginx-контейнере на `http://127.0.0.1:8080`; `make down` останавливает frontend и локальный Supabase. Конфигурация локального стека находится в `supabase/config.toml`, миграции и seed автоматически применяются командой `make db-reset`.

Сейчас frontend остаётся демо-режимом: он читает контент из JSON и хранит выбор в `localStorage`. Наличие запущенного Supabase само по себе не подключает страницу к API; клиентская интеграция и авторизация настраиваются отдельно.

## Назначение администратора

После того как пользователь хотя бы один раз зарегистрировался, найдите его UUID в Authentication → Users и выполните в SQL Editor:

```sql
update public.profiles
set role = 'admin'
where id = 'UUID_ПОЛЬЗОВАТЕЛЯ';
```

Не выполняйте эту команду с непроверенным UUID. Роль `admin` нельзя назначить из браузера: триггер `protect_profile_role` запрещает пользователю повысить собственные привилегии.

## Пример добавления номинации

```sql
-- Сначала найдите season_id:
select id, year from public.seasons order by year desc;

insert into public.categories (season_id, title, slug, description, icon, sort_order)
values ('SEASON_UUID', 'Фурри-стример года', 'furry-streamer', 'Самый яркий стример сезона', '🎥', 40)
returning id;
```

Затем создайте или найдите `fursonas`, добавьте ссылки и галерею, после чего создайте `nominees` с `season_id`, `category_id` и `fursona_id`. Публикуйте номинанта только после проверки данных, выставив `is_approved = true`.

## Изображения

Загружайте файлы в Storage bucket `furwards-media`. В таблицах храните публичный URL или путь объекта. Для больших/персональных файлов публичный bucket не подходит — используйте приватный bucket и signed URLs. Не используйте внешние изображения без разрешения автора.

## Результаты

View `public_vote_results` возвращает агрегированные голоса только после публикации сезона (`results_published_at IS NOT NULL`). Публичный доступ к исходным голосам закрыт. Проверяйте права и поведение view в тестовом проекте перед реальным запуском.
