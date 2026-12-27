-- 1. Открыть голосование
update public.seasons
set status = 'voting',
    voting_starts_at = now() - interval '1 day',
    voting_ends_at   = now() + interval '7 days',
    results_published_at = null
where year = 2026;

-- 2. Категория
insert into public.categories (season_id, title, slug, description, icon, sort_order, is_active)
select id, 'Лучший стример', 'best-streamer', 'Самый яркий стример сезона', '🎥', 10, true
from public.seasons where year = 2026
on conflict (season_id, slug) do nothing;

-- 3. Fursona
insert into public.fursonas (slug, display_name, short_bio)
values ('test-fursona', 'Test Fursona', 'Тестовый участник')
on conflict (slug) do nothing;

insert into public.fursonas (slug, display_name, short_bio)
values ('test-fursona-1', 'Test Fursona 1', 'Тестовый участник 1')
on conflict (slug) do nothing;

-- 4. Одобренный номинант
insert into public.nominees (season_id, category_id, fursona_id, sort_order, is_approved)
select s.id, c.id, f.id, 10, true
from public.seasons s
join public.categories c on c.season_id = s.id and c.slug = 'best-streamer'
join public.fursonas f on f.slug = 'test-fursona'
where s.year = 2026
on conflict (season_id, category_id, fursona_id) do nothing;