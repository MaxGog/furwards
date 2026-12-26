begin;
set local search_path to public, extensions;
select plan(20);

-- ============================================================
-- Setup: admin + voter + two seasons
-- ============================================================
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000070', 'admin70@test.local', '{}'::jsonb),
  ('00000000-0000-0000-0000-000000000071', 'voter71@test.local', '{}'::jsonb)
on conflict (id) do nothing;

set local session_replication_role = replica;
update public.profiles set role = 'admin'
where id = '00000000-0000-0000-0000-000000000070';
set local session_replication_role = origin;

insert into public.seasons (id, year, title, slug, status, voting_starts_at, voting_ends_at) values
  ('10000000-0000-0000-0000-000000000070', 2090, 'Season A', 'sa-2090',
   'voting', now() - interval '1 day', now() + interval '1 day'),
  ('10000000-0000-0000-0000-000000000071', 2091, 'Season B', 'sb-2091',
   'nominations', null, null);

-- ============================================================
-- 1. anon cannot call admin_open_voting
-- ============================================================
set local role anon;
set local request.jwt.claims = '{}';

select throws_ok(
  $$select public.admin_open_voting('10000000-0000-0000-0000-000000000071', 5)$$,
  '42501',
  'permission denied for function admin_open_voting',
  'anon cannot call admin_open_voting'
);

-- ============================================================
-- 2. voter cannot call admin_open_voting
-- ============================================================
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000071","role":"authenticated"}';

select throws_ok(
  $$select public.admin_open_voting('10000000-0000-0000-0000-000000000071', 5)$$,
  '42501',
  'Administrator access required',
  'voter cannot call admin_open_voting'
);

-- ============================================================
-- 3. admin opens voting on Season B; Season A is auto-closed
-- ============================================================
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000070","role":"authenticated"}';

select lives_ok(
  $$select public.admin_open_voting('10000000-0000-0000-0000-000000000071', 5)$$,
  'admin can open voting'
);

reset role;

-- 4. Season A auto-closed
select is(
  (select status::text from public.seasons where id = '10000000-0000-0000-0000-000000000070'),
  'completed',
  'Season A was auto-closed to completed'
);

-- 5. Season B voting
select is(
  (select status::text from public.seasons where id = '10000000-0000-0000-0000-000000000071'),
  'voting',
  'Season B is now voting'
);

-- 6. Season B has voting window
select ok(
  (select voting_ends_at > voting_starts_at from public.seasons
   where id = '10000000-0000-0000-0000-000000000071'),
  'Season B has voting window set'
);

-- 7. audit log open_voting
select is(
  (select count(*) from public.admin_audit_log where action = 'season.open_voting'),
  1::bigint,
  'audit log for open_voting'
);

-- 8. audit log auto_closed
select is(
  (select count(*) from public.admin_audit_log where action = 'season.auto_closed'),
  1::bigint,
  'audit log for auto_closed'
);

-- ============================================================
-- 9. invalid duration rejected
-- ============================================================
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000070","role":"authenticated"}';

select throws_ok(
  $$select public.admin_open_voting('10000000-0000-0000-0000-000000000071', 0)$$,
  '22023',
  'duration_days must be between 1 and 365',
  'duration 0 rejected'
);

-- ============================================================
-- 10. close_voting works
-- ============================================================
select lives_ok(
  $$select public.admin_close_voting('10000000-0000-0000-0000-000000000071')$$,
  'admin can close voting'
);

reset role;

-- 11. Season B completed
select is(
  (select status::text from public.seasons where id = '10000000-0000-0000-0000-000000000071'),
  'completed',
  'Season B is completed after close_voting'
);

-- ============================================================
-- 12. close_voting fails from completed
-- ============================================================
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000070","role":"authenticated"}';

select throws_ok(
  $$select public.admin_close_voting('10000000-0000-0000-0000-000000000071')$$,
  '22023',
  'Only a voting season can be closed',
  'cannot close already-completed season'
);

-- ============================================================
-- 13. archive_season from completed
-- ============================================================
select lives_ok(
  $$select public.admin_archive_season('10000000-0000-0000-0000-000000000071')$$,
  'admin can archive a completed season'
);

reset role;

-- 14. Season B archived
select is(
  (select status::text from public.seasons where id = '10000000-0000-0000-0000-000000000071'),
  'archived',
  'Season B is archived'
);

-- ============================================================
-- 15. archive fails from archived
-- ============================================================
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000070","role":"authenticated"}';

select throws_ok(
  $$select public.admin_archive_season('10000000-0000-0000-0000-000000000071')$$,
  '22023',
  'Only a voting or completed season can be archived',
  'cannot archive an already-archived season'
);

-- ============================================================
-- 16-18. unpublish_results
-- ============================================================
reset role;
update public.seasons
set results_published_at = now()
where id = '10000000-0000-0000-0000-000000000070';

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000070","role":"authenticated"}';

select lives_ok(
  $$select public.admin_unpublish_results('10000000-0000-0000-0000-000000000070')$$,
  'admin can unpublish results'
);

reset role;

select ok(
  (select results_published_at from public.seasons
   where id = '10000000-0000-0000-0000-000000000070') is null,
  'results_published_at is null after unpublish'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000070","role":"authenticated"}';

select throws_ok(
  $$select public.admin_unpublish_results('10000000-0000-0000-0000-000000000070')$$,
  '22023',
  'Results are not published',
  'cannot unpublish when not published'
);

-- ============================================================
-- 19-20. admin_get_fursona_participation
-- ============================================================
reset role;

insert into public.fursonas (id, slug, display_name)
values ('30000000-0000-0000-0000-000000000070', 'part-fursona', 'Part Fursona');

insert into public.categories (id, season_id, title, slug, is_active)
values ('20000000-0000-0000-0000-000000000070',
        '10000000-0000-0000-0000-000000000070',
        'Cat 1', 'cat-1-70', true);

insert into public.nominees (id, season_id, category_id, fursona_id, is_approved)
values ('40000000-0000-0000-0000-000000000070',
        '10000000-0000-0000-0000-000000000070',
        '20000000-0000-0000-0000-000000000070',
        '30000000-0000-0000-0000-000000000070',
        true);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000070","role":"authenticated"}';

select is(
  (select count(*) from public.admin_get_fursona_participation('30000000-0000-0000-0000-000000000070')),
  1::bigint,
  'admin_get_fursona_participation returns 1 row'
);

select is(
  (select category_title from public.admin_get_fursona_participation('30000000-0000-0000-0000-000000000070')),
  'Cat 1',
  'participation includes category title'
);

select * from finish();
rollback;