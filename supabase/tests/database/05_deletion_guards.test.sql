begin;
set local search_path to public, extensions;
select plan(5);

-- ============================================================
-- Setup: one season with votes, one empty season
-- ============================================================
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000040', 'voter40@test.local', '{}'::jsonb)
on conflict (id) do nothing;

insert into public.seasons (id, year, title, slug, status, voting_starts_at, voting_ends_at)
values ('10000000-0000-0000-0000-000000000040', 2095, 'Guard test A', 'guard-a',
        'voting', now() - interval '1 day', now() + interval '1 day');

insert into public.seasons (id, year, title, slug, status)
values ('10000000-0000-0000-0000-000000000041', 2094, 'Empty season B', 'guard-b', 'draft');

insert into public.categories (id, season_id, title, slug, is_active)
values ('20000000-0000-0000-0000-000000000040',
        '10000000-0000-0000-0000-000000000040', 'Cat G', 'cat-g', true);

insert into public.fursonas (id, slug, display_name)
values ('30000000-0000-0000-0000-000000000040', 'fg', 'FG');

insert into public.nominees (id, season_id, category_id, fursona_id, is_approved)
values ('40000000-0000-0000-0000-000000000040',
        '10000000-0000-0000-0000-000000000040',
        '20000000-0000-0000-0000-000000000040',
        '30000000-0000-0000-0000-000000000040', true);

-- Cast a vote (via voter role)
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000040","role":"authenticated"}';
select public.cast_vote(
  '10000000-0000-0000-0000-000000000040'::uuid,
  '20000000-0000-0000-0000-000000000040'::uuid,
  '40000000-0000-0000-0000-000000000040'::uuid);
reset role;

-- ============================================================
-- 1. Cannot delete season with votes
-- ============================================================
select throws_ok(
  $$delete from public.seasons
    where id = '10000000-0000-0000-0000-000000000040'$$,
  '23503',
  'Cannot delete season with votes; archive it instead',
  'season with votes cannot be deleted'
);

-- ============================================================
-- 2. Cannot delete category with votes
-- ============================================================
select throws_ok(
  $$delete from public.categories
    where id = '20000000-0000-0000-0000-000000000040'$$,
  '23503',
  'Cannot delete category with votes',
  'category with votes cannot be deleted'
);

-- ============================================================
-- 3. Cannot delete nominee with votes
-- ============================================================
select throws_ok(
  $$delete from public.nominees
    where id = '40000000-0000-0000-0000-000000000040'$$,
  '23503',
  'Cannot delete nominee with votes',
  'nominee with votes cannot be deleted'
);

-- ============================================================
-- 4. Season without votes can be deleted
-- ============================================================
select lives_ok(
  $$delete from public.seasons
    where id = '10000000-0000-0000-0000-000000000041'$$,
  'season without votes can be deleted'
);

-- ============================================================
-- 5. Season with votes still exists after failed delete
-- ============================================================
select ok(
  exists (select 1 from public.seasons
          where id = '10000000-0000-0000-0000-000000000040'),
  'season with votes still exists after failed delete'
);

select * from finish();
rollback;