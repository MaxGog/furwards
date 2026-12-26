-- Furwards: forbid deletion of entities that already have votes.
--
-- Applies on top of 20261125000002_staff_and_visibility.sql.
--
-- Instead of losing vote history via ON DELETE CASCADE, seasons /
-- categories / nominees that have votes raise 23503 and must be
-- archived or unpublished. Archive is the intended "remove from
-- public" path; deleting is only allowed while no votes exist.

create or replace function public.prevent_delete_with_votes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_table_name = 'seasons'
     and exists (select 1 from public.votes v where v.season_id = old.id) then
    raise exception 'Cannot delete season with votes; archive it instead'
      using errcode = '23503';
  elsif tg_table_name = 'categories'
     and exists (select 1 from public.votes v where v.category_id = old.id) then
    raise exception 'Cannot delete category with votes'
      using errcode = '23503';
  elsif tg_table_name = 'nominees'
     and exists (select 1 from public.votes v where v.nominee_id = old.id) then
    raise exception 'Cannot delete nominee with votes'
      using errcode = '23503';
  end if;

  return old;
end;
$$;

drop trigger if exists prevent_delete_season_with_votes on public.seasons;
create trigger prevent_delete_season_with_votes
before delete on public.seasons
for each row execute function public.prevent_delete_with_votes();

drop trigger if exists prevent_delete_category_with_votes on public.categories;
create trigger prevent_delete_category_with_votes
before delete on public.categories
for each row execute function public.prevent_delete_with_votes();

drop trigger if exists prevent_delete_nominee_with_votes on public.nominees;
create trigger prevent_delete_nominee_with_votes
before delete on public.nominees
for each row execute function public.prevent_delete_with_votes();