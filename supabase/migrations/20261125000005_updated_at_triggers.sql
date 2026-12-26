-- Furwards: keep updated_at in sync on mutable entities.
--
-- Applies on top of 20261125000004_publication.sql.
--
-- profiles already had inline updated_at maintenance in
-- protect_profile_role_before_update; the tables below get a generic
-- before-update trigger.

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_updated_at_seasons on public.seasons;
create trigger set_updated_at_seasons
before update on public.seasons
for each row execute function public.set_updated_at();

drop trigger if exists set_updated_at_categories on public.categories;
create trigger set_updated_at_categories
before update on public.categories
for each row execute function public.set_updated_at();

drop trigger if exists set_updated_at_fursonas on public.fursonas;
create trigger set_updated_at_fursonas
before update on public.fursonas
for each row execute function public.set_updated_at();