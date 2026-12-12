-- Daily tasks for businesses that run their own Google profile.
--
-- owner_task_done.period was an India month ("2026-12"). Daily tasks (keys starting "day:")
-- are stored per India day ("2026-12-12"), so the period may now be either. Monthly rows are
-- unchanged.

alter table public.owner_task_done drop constraint owner_task_done_period_check;
alter table public.owner_task_done add constraint owner_task_done_period_check
  check (
    (task_key like 'day:%' and period ~ '^\d{4}-\d{2}-\d{2}$')
    or (task_key not like 'day:%' and period ~ '^\d{4}-\d{2}$')
  );

create index owner_task_done_client_period_idx on public.owner_task_done (client_id, period);
