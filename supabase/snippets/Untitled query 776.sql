insert into public.seasons (year, title, slug, status, description, voting_starts_at, voting_ends_at)
values (
  2026,
  'Furwards 2026',
  '2026',
  'voting',
  'Первая демонстрационная премия Furwards.',
  now() - interval '1 day',
  now() + interval '7 days'
)
on conflict (year) do update
set title = excluded.title,
    status = excluded.status,
    voting_starts_at = excluded.voting_starts_at,
    voting_ends_at = excluded.voting_ends_at;