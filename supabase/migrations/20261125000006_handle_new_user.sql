-- Furwards: single-source handle_new_user with collision-free fallback.
--
-- Applies on top of 20261125000005_updated_at_triggers.sql.
--
-- Replaces the trigger function installed by initial_schema.sql.
-- CREATE OR REPLACE keeps the on_auth_user_created trigger attached,
-- so this is a body swap only.
--
-- Rules:
--   1. display_name: first non-empty of display_name / full_name / name,
--      otherwise email.
--   2. username: lowercased + sanitized version of raw_user_meta_data.username,
--      truncated to 32 chars. If missing or < 2 chars → 'user_' || md5(uuid)[:20].
--   3. On unique_violation (someone else already owns the desired username),
--      fall back to the md5 form. md5 is used (not a UUID prefix) because
--      prefix-based fallbacks collide for UUIDs sharing a common prefix
--      (e.g. test fixtures).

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