begin;
set local search_path to public, extensions;
select plan(7);

-- ============================================================
-- Setup: Season A (voting) and Season B (draft)
-- ============================================================
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000030', 'voter30@test.local', '{}'::jsonb),
  ('00000000-0000-0000-0000-000000000031', 'admin31@test.local', '{}'::jsonb)
on conflict (id) do nothing;

set local session_replication_role = replica;
update public.profiles set role = 'admin'
where id = '00000000-0000-0000-0000-000000000031';
set local session_replication_role = origin;

insert into public.seasons (id, year, title, slug, status) values
  ('10000000-0000-0000-0000-000000000030', 2097, 'Publish test A', 'pub-a', 'voting'),
  ('10000000-0000-0000-0000-000000000031', 2096, 'Draft test B',   'pub-b', 'draft');

-- ============================================================
-- 1. Voter cannot call publish_season_results
-- ============================================================
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000030","role":"authenticated"}';
select throws_ok(
  $$select public.publish_season_results(
      '10000000-0000-0000-0000-000000000030')$$,
  '42501',
  'Administrator access required',
  'voter cannot publish season results'
);

-- ============================================================
-- 2. Anon cannot call publish_season_results
--    (anon has no EXECUTE → permission denied before function runs)
-- ============================================================
reset role;
set local role anon;
set local request.jwt.claims = '{}';
select throws_ok(
  $$select public.publish_season_results(
      '10000000-0000-0000-0000-000000000030')$$,
  '42501',
  'permission denied for function publish_season_results',
  'anon cannot publish season results'
);

-- ============================================================
-- 3. Admin publishes voting season — succeeds
-- ============================================================
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000031","role":"authenticated"}';
select lives_ok(
  $$select public.publish_season_results(
      '10000000-0000-0000-0000-000000000030')$$,
  'admin publishes voting season'
);

-- ============================================================
-- 4. Season status changed to completed
-- ============================================================
reset role;
select is(
  (select status::text from public.seasons
   where id = '10000000-0000-0000-0000-000000000030'),
  'completed',
  'season status changed to completed'
);

-- ============================================================
-- 5. results_published_at is set
-- ============================================================
select ok(
  (select results_published_at from public.seasons
   where id = '10000000-0000-0000-0000-000000000030') is not null,
  'results_published_at is set'
);

-- ============================================================
-- 6. Admin cannot publish a draft season
-- ============================================================
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000031","role":"authenticated"}';
select throws_ok(
  $$select public.publish_season_results(
      '10000000-0000-0000-0000-000000000031')$$,
  'P0002',
  'Season not found or cannot be published',
  'draft season cannot be published'
);

-- ============================================================
-- 7. Publishing an already-completed season is idempotent
-- ============================================================
select lives_ok(
  $$select public.publish_season_results(
      '10000000-0000-0000-0000-000000000030')$$,
  'publishing completed season is idempotent'
);

select * from finish();
rollback;