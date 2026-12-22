# Security Policy

## Reporting a vulnerability

Не публикуй эксплуатационные детали уязвимости в открытом Issue. Свяжись с владельцем репозитория приватным способом, указанным в GitHub profile.

## Security expectations

- В браузере допустим только Supabase anon/publishable key.
- `service_role`, database password и OAuth secrets никогда не попадают в Git.
- Все таблицы с пользовательскими данными должны иметь проверенные RLS policies.
- Запись голосов выполняется через серверную RPC функцию.
- Административные роли назначаются только доверенным администратором.
- Не доверяй проверкам, которые существуют только в JavaScript.
- Перед запуском публичного голосования проверь RLS, RPC, Storage policies, OAuth redirect URLs и защиту от автоматизированных запросов.
