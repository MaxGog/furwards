begin;
  set local session_replication_role = replica;
  update public.profiles
  set role = 'admin'
  where id = (select id from auth.users where email = 'admin@furwards.local');
  set local session_replication_role = origin;
commit;