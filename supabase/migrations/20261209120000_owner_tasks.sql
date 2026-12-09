-- Who looks after a client's Google profile, and the owner's completed dashboard tasks.
--
-- clients.managed_by: 'team' (our team does the work; the owner only sends photos, approves
-- posts and asks for reviews) or 'owner' (the business runs its own profile; its dashboard
-- lists every improvement the profile needs). Only an admin can change it.
--
-- owner_task_done: one row per task the owner finished in a month (IST), so the dashboard
-- can show it as completed. Written only by server code, after it has checked the login
-- belongs to the business.

alter table public.clients
  add column managed_by text not null default 'team'
    check (managed_by in ('team', 'owner'));

create or replace function app.guard_client_managed_by()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if auth.uid() is not null
     and app.user_role() is distinct from 'admin'
     and new.managed_by is distinct from old.managed_by then
    raise exception 'Only an admin can change who manages the profile' using errcode = '42501';
  end if;
  return new;
end
$$;

create trigger clients_guard_managed_by before update on public.clients
  for each row execute function app.guard_client_managed_by();

create table public.owner_task_done (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  task_key text not null check (char_length(task_key) between 1 and 40),
  period text not null check (period ~ '^\d{4}-\d{2}$'),   -- IST month, e.g. 2026-12
  how text not null check (how in ('auto', 'manual')),
  done_by uuid references public.profiles (id) on delete set null,
  done_at timestamptz not null default now(),
  unique (client_id, task_key, period)
);

alter table public.owner_task_done enable row level security;
revoke insert, update, delete on public.owner_task_done from authenticated;

create policy "owner_task_done: read if client is accessible" on public.owner_task_done
  for select to authenticated using (app.can_access_client(client_id));
