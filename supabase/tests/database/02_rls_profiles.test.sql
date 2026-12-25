begin;
set local search_path to public, extensions;
select plan(5);

-- ============================================================
-- Setup (superuser): three users, one admin
-- ============================================================
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000010', 'user1@test.local',  '{}'::jsonb),
  ('00000000-0000-0000-0000-000000000011', 'user2@test.local',  '{}'::jsonb),
  ('00000000-0000-0000-0000-000000000012', 'admin@test.local',  '{}'::jsonb)
on conflict (id) do nothing;

set local session_replication_role = replica;
update public.profiles set role = 'admin'
where id = '00000000-0000-0000-0000-000000000012';
set local session_replication_role = origin;

-- ============================================================
-- 1. Anon sees no profiles (RLS filters all)
-- ============================================================
set local role anon;
set local request.jwt.claims = '{}';
select is(
  (select count(*) from public.profiles where id in (
    '00000000-0000-0000-0000-000000000010',
    '00000000-0000-0000-0000-000000000011',
    '00000000-0000-0000-0000-000000000012'
  )),
  0::bigint,
  'anon sees 0 profiles'
);

-- ============================================================
-- 2. Voter sees only own profile among test users
-- ============================================================
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000010","role":"authenticated"}';
select is(
  (select count(*) from public.profiles where id in (
    '00000000-0000-0000-0000-000000000010',
    '00000000-0000-0000-0000-000000000011',
    '00000000-0000-0000-0000-000000000012'
  )),
  1::bigint,
  'voter sees only own profile among test users'
);

-- ============================================================
-- 3. Voter cannot promote self to admin
-- ============================================================
select throws_ok(
  $$update public.profiles set role = 'admin'
    where id = '00000000-0000-0000-0000-000000000010'$$,
  'P0001',
  'Only an administrator can change user roles',
  'voter cannot promote self to admin'
);

-- ============================================================
-- 4. Voter cannot modify another profile (RLS filters row)
-- ============================================================
update public.profiles set display_name = 'hacked'
where id = '00000000-0000-0000-0000-000000000011';

reset role;
select is(
  (select display_name from public.profiles
   where id = '00000000-0000-0000-0000-000000000011'),
  'user2@test.local',
  'voter update of another profile is blocked by RLS'
);

-- ============================================================
-- 5. Admin sees all test profiles
-- ============================================================
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000012","role":"authenticated"}';
select is(
  (select count(*) from public.profiles where id in (
    '00000000-0000-0000-0000-000000000010',
    '00000000-0000-0000-0000-000000000011',
    '00000000-0000-0000-0000-000000000012'
  )),
  3::bigint,
  'admin sees all 3 test profiles'
);

select * from finish();
rollback;