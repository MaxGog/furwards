begin;
select plan(7);

-- ============================================================
-- Фикстуры (создаём как superuser до смены роли)
-- ============================================================
insert into auth.users (id, email, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000001', 'voter@test.local', '{}'::jsonb)
on conflict (id) do nothing;

insert into public.profiles (id, username, display_name, role)
values ('00000000-0000-0000-0000-000000000001', 'test_voter', 'Test Voter', 'voter')
on conflict (id) do nothing;

insert into public.seasons (id, year, title, slug, status, voting_starts_at, voting_ends_at)
values ('10000000-0000-0000-0000-000000000001', 2099, 'Test season', 'test-2099',
        'voting', now() - interval '1 day', now() + interval '1 day');

insert into public.categories (id, season_id, title, slug, is_active)
values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
        'Cat A', 'cat-a', true),
       ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001',
        'Cat B', 'cat-b', true),
       ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001',
        'Cat inactive', 'cat-inactive', false);

insert into public.fursonas (id, slug, display_name)
values ('30000000-0000-0000-0000-000000000001', 'f1', 'F1'),
       ('30000000-0000-0000-0000-000000000002', 'f2', 'F2'),
       ('30000000-0000-0000-0000-000000000003', 'f3', 'F3');

insert into public.nominees (id, season_id, category_id, fursona_id, is_approved)
values
  ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', true),
  ('40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', true),
  ('40000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000003', true),
  ('40000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003', false);

-- ============================================================
-- Тесты как voter
-- ============================================================
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';

-- 1) Первый голос принимается
select lives_ok(
  $$select public.cast_vote(
      '10000000-0000-0000-0000-000000000001'::uuid,
      '20000000-0000-0000-0000-000000000001'::uuid,
      '40000000-0000-0000-0000-000000000001'::uuid)$$,
  'voter casts first vote in category A'
);

-- 2) Повтор в ту же категорию — дубликат
select throws_ok(
  $$select public.cast_vote(
      '10000000-0000-0000-0000-000000000001'::uuid,
      '20000000-0000-0000-0000-000000000001'::uuid,
      '40000000-0000-0000-0000-000000000002'::uuid)$$,
  '23505',
  'You have already voted in this category',
  'duplicate vote in same category is rejected'
);

-- 3) Голос в другую активную категорию — успех
select lives_ok(
  $$select public.cast_vote(
      '10000000-0000-0000-0000-000000000001'::uuid,
      '20000000-0000-0000-0000-000000000002'::uuid,
      '40000000-0000-0000-0000-000000000003'::uuid)$$,
  'voter casts vote in category B'
);

-- 4) Неодобренный номинант — отказ
select throws_ok(
  $$select public.cast_vote(
      '10000000-0000-0000-0000-000000000001'::uuid,
      '20000000-0000-0000-0000-000000000001'::uuid,
      '40000000-0000-0000-0000-000000000004'::uuid)$$,
  '22023',
  'Nominee is not available in this category',
  'unapproved nominee is rejected'
);

-- 5) Неактивная категория — отказ
select throws_ok(
  $$select public.cast_vote(
      '10000000-0000-0000-0000-000000000001'::uuid,
      '20000000-0000-0000-0000-000000000003'::uuid,
      '40000000-0000-0000-0000-000000000001'::uuid)$$,
  '22023',
  'Category is not active in this season',
  'inactive category is rejected'
);

reset role;

-- 6) Anon — отказ (permission denied, потому что RPC отозвана у anon)
set local role anon;
set local request.jwt.claims = '{}';
select throws_ok(
  $$select public.cast_vote(
      '10000000-0000-0000-0000-000000000001'::uuid,
      '20000000-0000-0000-0000-000000000002'::uuid,
      '40000000-0000-0000-0000-000000000003'::uuid)$$,
  '42501',
  'permission denied for function cast_vote',
  'anonymous user cannot cast a vote'
);
reset role;

-- 7) Голос не изменился после попыток переголосовать
select is(
  (select nominee_id::text from public.votes
   where voter_id = '00000000-0000-0000-0000-000000000001'
     and category_id = '20000000-0000-0000-0000-000000000001'),
  '40000000-0000-0000-0000-000000000001',
  'original vote is preserved after duplicate attempts'
);

select * from finish();
rollback;