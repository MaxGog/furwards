-- Furwards: admin action audit log.
--
-- Applies on top of 20261125000006_handle_new_user.sql.
--
-- Append-only table. Admins read; writes come from backend / service_role
-- RPCs. No user-facing policy for insert so end users cannot forge entries.
-- ON DELETE SET NULL for actor_id keeps audit rows even after a user is
-- removed.

create table if not exists public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.admin_audit_log enable row level security;

drop policy if exists "Admins read audit log" on public.admin_audit_log;
create policy "Admins read audit log"
on public.admin_audit_log for select
using (public.is_admin());

revoke all on public.admin_audit_log from anon, authenticated;
grant select on public.admin_audit_log to authenticated;