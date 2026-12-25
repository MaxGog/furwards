-- Furwards: fix handle_new_user username fallback collision.
-- Previous fallback used a UUID prefix, which collides for UUIDs
-- sharing a common prefix (notably test fixtures). Use md5 hash.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_username text;
  v_display_name text;
begin
  v_display_name := coalesce(
    nullif(new.raw_user_meta_data->>'display_name', ''),
    nullif(new.raw_user_meta_data->>'full_name', ''),
    nullif(new.raw_user_meta_data->>'name', ''),
    new.email
  );

  v_username := lower(regexp_replace(
    coalesce(new.raw_user_meta_data->>'username', ''),
    '[^a-zA-Z0-9_.-]', '', 'g'
  ));
  v_username := left(v_username, 32);

  if v_username is null or length(v_username) < 2 then
    v_username := 'user_' || left(md5(new.id::text), 20);
  end if;

  begin
    insert into public.profiles(id, username, display_name)
    values (new.id, v_username, v_display_name);
  exception when unique_violation then
    insert into public.profiles(id, username, display_name)
    values (new.id, 'user_' || left(md5(new.id::text), 20), v_display_name);
  end;

  return new;
end;
$$;