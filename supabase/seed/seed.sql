-- Optional demo season. Safe to run once in a fresh Supabase project.
insert into public.seasons (year, title, slug, description, status)
values (2026, 'Furwards 2026', '2026', 'Первая демонстрационная премия Furwards.', 'nominations')
on conflict (year) do nothing;

-- Add demo categories and profiles through the Supabase dashboard or your own seed script.
-- Real nominee/profile data is intentionally not fabricated here.
