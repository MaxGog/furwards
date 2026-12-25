begin;
set local search_path to public, extensions;
select plan(7);

-- ============================================================
-- Setup
-- ============================================================
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000020', 'voter@test.local', '{}'::jsonb),
  ('00000000-0000-0000-0000-000000000021', 'admin@test.local', '{}'::jsonb)
on conflict (id) do nothing;

set local session_replication_role = replica;
update public.profiles set role = 'admin'
where id = '00000000-0000-0000-0000-000000000021';
set local session_replication_role = origin;

insert into public.seasons (id, year, title, slug, status, voting_starts_at, voting_ends_at)
values ('10000000-0000-0000-0000-000000000020', 2098, 'Visibility test', 'vis-2098',
        'voting', now() - interval '1 day', now() + interval '1 day');

insert into public.categories (id, season_id, title, slug, is_active)
values ('20000000-0000-0000-0000-000000000020',
        '10000000-0000-0000-0000-000000000020', 'Cat V', 'cat-v', true);

insert into public.fursonas (id, slug, display_name)
values ('30000000-0000-0000-0000-000000000020', 'fv', 'FV');

insert into public.nominees (id, season_id, category_id, fursona_id, is_approved)
values ('40000000-0000-0000-0000-000000000020',
        '10000000-0000-0000-0000-000000000020',
        '20000000-0000-0000-0000-000000000020',
        '30000000-0000-0000-0000-000000000020', true);

-- Setup: cast one vote as voter (не тест, просто подготовка данных)
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000020","role":"authenticated"}';
select public.cast_vote(
  '10000000-0000-0000-0000-000000000020'::uuid,
  '20000000-0000-0000-0000-000000000020'::uuid,
  '40000000-0000-0000-0000-000000000020'::uuid);

-- ============================================================
-- 1. Voter cannot call admin_vote_results
--    (authenticated passes EXECUTE check, fails is_admin() → 42501)
-- ============================================================
select throws_ok(
  $$select * from public.admin_vote_results(
      '10000000-0000-0000-0000-000000000020')$$,
  '42501',
  'Administrator access required',
  'voter cannot call admin_vote_results'
);

-- ============================================================
-- 2. Anon cannot call admin_vote_results
--    (anon has no EXECUTE → permission denied before function runs)
-- ============================================================
reset role;
set local role anon;
set local request.jwt.claims = '{}';
select throws_ok(
  $$select * from public.admin_vote_results(
      '10000000-0000-0000-0000-000000000020')$$,
  '42501',
  'permission denied for function admin_vote_results',
  'anon cannot call admin_vote_results'
);

-- ============================================================
-- 3. Admin can call admin_vote_results
-- ============================================================
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000021","role":"authenticated"}';
select lives_ok(
  $$select * from public.admin_vote_results(
      '10000000-0000-0000-0000-000000000020')$$,
  'admin can call admin_vote_results'
);

-- ============================================================
-- 4. Admin sees non-zero live vote count
-- ============================================================
select ok(
  (select count(*) from public.admin_vote_results(
     '10000000-0000-0000-0000-000000000020')) > 0,
  'admin_vote_results returns rows for active season'
);

-- ============================================================
-- 5. Before publish: anon sees 0 rows in public_vote_results
-- ============================================================
reset role;
set local role anon;
set local request.jwt.claims = '{}';
select is(
  (select count(*) from public.public_vote_results
   where season_id = '10000000-0000-0000-0000-000000000020'),
  0::bigint,
  'anon sees 0 results before publish'
);

-- ============================================================
-- Publish season (superuser bypasses RLS)
-- ============================================================
reset role;
update public.seasons
set status = 'completed', results_published_at = now()
where id = '10000000-0000-0000-0000-000000000020';

-- ============================================================
-- 6. After publish: anon sees results
-- ============================================================
set local role anon;
set local request.jwt.claims = '{}';
select isnt(
  (select count(*) from public.public_vote_results
   where season_id = '10000000-0000-0000-0000-000000000020'),
  0::bigint,
  'anon sees results after publish'
);

-- ============================================================
-- 7. Superuser sees results via the view
-- ============================================================
reset role;
select ok(
  (select count(*) from public.public_vote_results
   where season_id = '10000000-0000-0000-0000-000000000020') > 0,
  'public_vote_results returns rows after publish'
);

select * from finish();
rollback;