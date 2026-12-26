begin;
set local search_path to public, extensions;
select plan(16);

-- ============================================================
-- Setup: admin + voter
-- ============================================================
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000060', 'admin60@test.local', '{}'::jsonb),
  ('00000000-0000-0000-0000-000000000061', 'voter61@test.local', '{}'::jsonb)
on conflict (id) do nothing;

set local session_replication_role = replica;
update public.profiles set role = 'admin'
where id = '00000000-0000-0000-0000-000000000060';
set local session_replication_role = origin;

-- ============================================================
-- 1. anon cannot call admin_create_season
-- ============================================================
set local role anon;
set local request.jwt.claims = '{}';

select throws_ok(
  $$select public.admin_create_season(2199, 'Test', 'test-2199', 'desc', 'draft')$$,
  '42501',
  'permission denied for function admin_create_season',
  'anon cannot call admin_create_season'
);

-- ============================================================
-- 2. voter cannot call admin_create_season
-- ============================================================
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000061","role":"authenticated"}';

select throws_ok(
  $$select public.admin_create_season(2199, 'Test', 'test-2199', 'desc', 'draft')$$,
  '42501',
  'Administrator access required',
  'voter cannot call admin_create_season'
);

-- ============================================================
-- 3. admin creates season
-- ============================================================
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000060","role":"authenticated"}';

select lives_ok(
  $$select public.admin_create_season(2199, 'Test Season', 'test-2199', 'Description')$$,
  'admin can create season'
);

-- ============================================================
-- 4. audit log row for season.create
-- ============================================================
select is(
  (select count(*) from public.admin_audit_log where action = 'season.create'),
  1::bigint,
  'audit log row written for season.create'
);

-- ============================================================
-- 5. duplicate year rejected
-- ============================================================
select throws_ok(
  $$select public.admin_create_season(2199, 'Duplicate', 'test-2199-dup', 'desc')$$,
  '23505',
  'duplicate key value violates unique constraint "seasons_year_key"',
  'duplicate year is rejected'
);

-- ============================================================
-- 6. update to voting without voting_ends_at rejected
-- ============================================================
select throws_ok(
  $$select public.admin_update_season(
      (select id from public.seasons where year = 2199),
      'Test Season', 'Description', 'voting',
      now(), null,
      null, null, null, null, null, null, null, null
    )$$,
  '22023',
  'voting_ends_at is required when status = voting',
  'voting without voting_ends_at is rejected'
);

-- ============================================================
-- 7. update to voting with dates succeeds
-- ============================================================
select lives_ok(
  $$select public.admin_update_season(
      (select id from public.seasons where year = 2199),
      'Test Season', 'Description', 'voting',
      now() - interval '1 day', now() + interval '1 day',
      null, null, null, null, null, null, null, null
    )$$,
  'admin can open voting with dates'
);

-- ============================================================
-- 8. audit log row for season.update
-- ============================================================
select is(
  (select count(*) from public.admin_audit_log where action = 'season.update'),
  1::bigint,
  'audit log row written for season.update'
);

-- ============================================================
-- 9. admin creates category
-- ============================================================
select lives_ok(
  $$select public.admin_create_category(
      (select id from public.seasons where year = 2199),
      'Test Category', 'test-cat', 'desc', '🎥', null, 0
    )$$,
  'admin can create category'
);

-- ============================================================
-- 10. admin creates fursona
-- ============================================================
select lives_ok(
  $$select public.admin_create_fursona(
      'test-fursona', 'Test Fursona', 'Owner', 'short bio', 'full bio', null, null, null
    )$$,
  'admin can create fursona'
);

-- ============================================================
-- 11. admin adds nominee
-- ============================================================
select lives_ok(
  $$select public.admin_add_nominee(
      (select id from public.seasons where year = 2199),
      (select id from public.categories where slug = 'test-cat'),
      (select id from public.fursonas where slug = 'test-fursona'),
      0, 'note'
    )$$,
  'admin can add nominee'
);

-- ============================================================
-- 12. new nominee is not approved by default
-- ============================================================
select is(
  (select is_approved from public.nominees
   where season_id = (select id from public.seasons where year = 2199)
     and category_id = (select id from public.categories where slug = 'test-cat')),
  false,
  'new nominee is not approved by default'
);

-- ============================================================
-- 13. admin approves nominee
-- ============================================================
select lives_ok(
  $$select public.admin_set_nominee_approved(
      (select id from public.nominees
       where season_id = (select id from public.seasons where year = 2199)
         and category_id = (select id from public.categories where slug = 'test-cat')),
      true
    )$$,
  'admin can approve nominee'
);

-- ============================================================
-- 14. admin_get_season returns nested fursona
-- ============================================================
select ok(
  (select public.admin_get_season((select id from public.seasons where year = 2199)))
    #>> '{categories,0,nominees,0,fursona,display_name}'
  = 'Test Fursona',
  'admin_get_season returns nested fursona'
);

-- ============================================================
-- 15. admin_list_seasons returns voting season
-- ============================================================
select is(
  (select count(*) from public.admin_list_seasons() where status = 'voting'),
  1::bigint,
  'admin_list_seasons returns voting season'
);

-- ============================================================
-- 16. voter cannot call admin_list_seasons
-- ============================================================
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000061","role":"authenticated"}';

select throws_ok(
  $$select * from public.admin_list_seasons()$$,
  '42501',
  'Administrator access required',
  'voter cannot call admin_list_seasons'
);

select * from finish();
rollback;