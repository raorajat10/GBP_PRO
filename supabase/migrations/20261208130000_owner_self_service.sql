-- Owner self-service: a business's own logins (role client) post on their Google profile
-- and reply to reviews themselves, without the team asking for approval.
--
-- The database rule stays: a post is scheduled or published only with an approved row in
-- public.approvals. When a business's own login makes or approves a post, that row is
-- written with channel / responded_via 'owner' and the login in sent_by.

alter table public.approvals drop constraint approvals_channel_check;
alter table public.approvals add constraint approvals_channel_check
  check (channel in ('whatsapp', 'web', 'standing', 'owner'));
alter table public.approvals drop constraint approvals_responded_via_check;
alter table public.approvals add constraint approvals_responded_via_check
  check (responded_via in ('whatsapp', 'web', 'standing', 'owner'));

alter table public.reviews drop constraint reviews_replied_by_check;
alter table public.reviews add constraint reviews_replied_by_check
  check (replied_by in ('auto', 'team', 'owner'));

-- A post written by the business's own login: approve and schedule it. Checks in the
-- database that the login belongs to the post's business. Server code only.
create or replace function public.owner_approve_post(p_post_id uuid, p_by uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_post public.posts%rowtype;
  v_id uuid;
begin
  select * into v_post from public.posts where id = p_post_id for update;
  if not found then
    raise exception 'post not found' using errcode = 'no_data_found';
  end if;
  if not exists (select 1 from public.client_users cu
                 where cu.client_id = v_post.client_id and cu.user_id = p_by) then
    raise exception 'not this business''s login' using errcode = '42501';
  end if;
  if v_post.status not in ('draft', 'changes_requested', 'expired') then
    raise exception 'post is %', v_post.status using errcode = 'check_violation';
  end if;
  if char_length(btrim(v_post.body)) = 0 then
    raise exception 'post has no text' using errcode = 'check_violation';
  end if;

  insert into public.approvals (subject_id, client_id, token_hash, channel, status,
                                responded_at, responded_via, expires_at, sent_by)
  values (p_post_id, v_post.client_id, 'owner:' || gen_random_uuid()::text, 'owner',
          'approved', now(), 'owner', now(), p_by)
  returning id into v_id;

  update public.posts
     set status = 'scheduled',
         scheduled_for = case when scheduled_for is null or scheduled_for < now()
                              then now() else scheduled_for end
   where id = p_post_id;
  return v_id;
end $$;

-- The business's own login approves a post the team sent, from the portal instead of
-- WhatsApp. Returns the approval's status afterwards. Server code only.
create or replace function public.owner_approve_pending(p_post_id uuid, p_by uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_a public.approvals%rowtype;
begin
  select a.* into v_a from public.approvals a
   where a.subject_id = p_post_id and a.status = 'pending'
   for update;
  if not found then
    return 'none';
  end if;
  if not exists (select 1 from public.client_users cu
                 where cu.client_id = v_a.client_id and cu.user_id = p_by) then
    raise exception 'not this business''s login' using errcode = '42501';
  end if;
  return public.respond_to_post_approval(v_a.id, 'approved', null, 'owner');
end $$;

revoke all on function public.owner_approve_post(uuid, uuid) from public, anon, authenticated;
revoke all on function public.owner_approve_pending(uuid, uuid) from public, anon, authenticated;
grant execute on function public.owner_approve_post(uuid, uuid) to service_role;
grant execute on function public.owner_approve_pending(uuid, uuid) to service_role;
