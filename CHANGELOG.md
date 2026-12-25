# Changelog

Все заметные изменения проекта фиксируются здесь.

Формат основан на [Keep a Changelog](https://keepachangelog.com/ru/1.1.0/),
проект придерживается [Semantic Versioning](https://semver.org/lang/ru/).

## [Unreleased]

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
