-- Standing approval: for a client whose owner has given the team permission to post
-- without asking each time, the team approves its own posts.
--
-- The database rule stays the same: a post can be scheduled or published only when it has
-- an approved row in public.approvals. A standing approval writes that row itself, with
-- channel 'standing' and the team member in sent_by, so every post still has a record of
-- who approved it and when. Only an admin can switch standing approval on or off.

alter table public.clients
  add column posts_preapproved_at timestamptz,   -- null = every post needs the owner's OK
  add column posts_preapproved_by uuid references public.profiles (id) on delete set null;

alter table public.approvals drop constraint approvals_channel_check;
alter table public.approvals add constraint approvals_channel_check
  check (channel in ('whatsapp', 'web', 'standing'));
alter table public.approvals drop constraint approvals_responded_via_check;
alter table public.approvals add constraint approvals_responded_via_check
  check (responded_via in ('whatsapp', 'web', 'standing'));

-- Only an admin (or the server) may switch standing approval; an assigned manager can
-- otherwise update their client's row.
create or replace function app.guard_client_preapproval()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if auth.uid() is not null
     and app.user_role() is distinct from 'admin'
     and (new.posts_preapproved_at is distinct from old.posts_preapproved_at
          or new.posts_preapproved_by is distinct from old.posts_preapproved_by) then
    raise exception 'Only an admin can change standing approval' using errcode = '42501';
  end if;
  return new;
end
$$;

create trigger clients_guard_preapproval before update on public.clients
  for each row execute function app.guard_client_preapproval();

-- Approve a post under the client's standing approval and schedule it. Called only by
-- server code after it has checked the team member manages the client.
create or replace function public.self_approve_post(p_post_id uuid, p_by uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_post public.posts%rowtype;
  v_id uuid;
begin
  select * into v_post from public.posts where id = p_post_id for update;
  if not found then
    raise exception 'post not found' using errcode = 'no_data_found';
  end if;
  if not exists (select 1 from public.clients c
                 where c.id = v_post.client_id and c.posts_preapproved_at is not null) then
    raise exception 'client has no standing approval' using errcode = 'check_violation';
  end if;
  if v_post.status not in ('draft', 'changes_requested', 'expired') then
    raise exception 'post is %', v_post.status using errcode = 'check_violation';
  end if;
  if char_length(btrim(v_post.body)) = 0 then
    raise exception 'post has no text' using errcode = 'check_violation';
  end if;

  -- token_hash must be unique and not null; no link exists, so store a random value.
  insert into public.approvals (subject_id, client_id, token_hash, channel, status,
                                responded_at, responded_via, expires_at, sent_by)
  values (p_post_id, v_post.client_id, 'standing:' || gen_random_uuid()::text, 'standing',
          'approved', now(), 'standing', now(), p_by)
  returning id into v_id;

  update public.posts
     set status = 'scheduled',
         scheduled_for = case when scheduled_for is null or scheduled_for < now()
                              then now() else scheduled_for end
   where id = p_post_id;
  return v_id;
end $$;

revoke all on function public.self_approve_post(uuid, uuid) from public, anon, authenticated;
grant execute on function public.self_approve_post(uuid, uuid) to service_role;
