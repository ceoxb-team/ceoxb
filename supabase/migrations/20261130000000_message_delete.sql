-- Deleting messages: senders can delete their own messages for everyone
-- (the text is erased, a "deleted" marker stays), and either member can
-- clear a conversation from their own view. Safe to run more than once.

begin;

-- ---------------------------------------------------------------
-- Delete for everyone: keep the row, erase the text
-- ---------------------------------------------------------------
alter table public.ceoxb_direct_messages
  add column if not exists deleted_at timestamptz;

-- A deleted message has an empty body; every other message needs text
alter table public.ceoxb_direct_messages
  drop constraint if exists ceoxb_direct_messages_body_check,
  drop constraint if exists ceoxb_direct_messages_body_rules;

alter table public.ceoxb_direct_messages
  add constraint ceoxb_direct_messages_body_rules check (
    (deleted_at is null and char_length(btrim(body, E' \t\r\n')) between 1 and 2000)
    or (deleted_at is not null and body = '')
  );

-- New messages can't arrive already deleted
drop policy if exists "participants send messages" on public.ceoxb_direct_messages;
create policy "participants send messages" on public.ceoxb_direct_messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and read_at is null
    and deleted_at is null
    and (select public.is_member())
    and exists (
      select 1 from public.ceoxb_conversations c
      where c.id = conversation_id
        and (select auth.uid()) in (c.member_a, c.member_b)
        and public.is_member_user(
          case when c.member_a = (select auth.uid()) then c.member_b
               else c.member_a end
        )
    )
  );

create or replace function public.ceoxb_delete_message(mid bigint)
returns void
language plpgsql
security definer set search_path = ''
as $$
begin
  if not public.is_member() then
    raise exception 'Only approved members can delete messages.' using errcode = '42501';
  end if;

  update public.ceoxb_direct_messages
  set body = '', deleted_at = now()
  where id = mid
    and sender_id = auth.uid()
    and deleted_at is null;

  if not found then
    raise exception 'You can only delete your own messages.' using errcode = '42501';
  end if;
end;
$$;

-- ---------------------------------------------------------------
-- Clear conversation (only for the member who clears it)
-- ---------------------------------------------------------------
alter table public.ceoxb_conversations
  add column if not exists cleared_at_a timestamptz,
  add column if not exists cleared_at_b timestamptz;

-- The other person can't see when you cleared the conversation: the page
-- may only read these columns, and gets its own clear time from
-- ceoxb_my_cleared_conversations() below
revoke select on public.ceoxb_conversations from authenticated;
grant select (id, member_a, member_b, created_at, last_message_at)
  on public.ceoxb_conversations to authenticated;

create or replace function public.ceoxb_my_cleared_conversations()
returns table (conversation_id uuid, cleared_at timestamptz)
language sql
stable
security definer set search_path = ''
as $$
  select id,
         case when member_a = (select auth.uid()) then cleared_at_a
              else cleared_at_b end
  from public.ceoxb_conversations
  where public.is_member()
    and (select auth.uid()) in (member_a, member_b)
    and case when member_a = (select auth.uid()) then cleared_at_a
             else cleared_at_b end is not null;
$$;

-- When the signed-in member last cleared this conversation, if ever
create or replace function public.conversation_cleared_at(cid uuid)
returns timestamptz
language sql
stable
security definer set search_path = ''
as $$
  select case when member_a = (select auth.uid()) then cleared_at_a
              else cleared_at_b end
  from public.ceoxb_conversations
  where id = cid and (select auth.uid()) in (member_a, member_b);
$$;

-- Messages from before you cleared the conversation are hidden from you
drop policy if exists "participants read messages" on public.ceoxb_direct_messages;
create policy "participants read messages" on public.ceoxb_direct_messages
  for select to authenticated
  using (
    public.in_conversation(conversation_id)
    and (select public.is_member())
    and created_at > coalesce(public.conversation_cleared_at(conversation_id), '-infinity')
  );

create or replace function public.ceoxb_clear_conversation(cid uuid)
returns void
language plpgsql
security definer set search_path = ''
as $$
begin
  if not public.is_member() or not public.in_conversation(cid) then
    raise exception 'You can''t clear this conversation.' using errcode = '42501';
  end if;

  update public.ceoxb_conversations
  set cleared_at_a = case when member_a = auth.uid() then now() else cleared_at_a end,
      cleared_at_b = case when member_b = auth.uid() then now() else cleared_at_b end
  where id = cid;

  -- Nothing left to read on your side
  update public.ceoxb_direct_messages
  set read_at = now()
  where conversation_id = cid
    and sender_id <> auth.uid()
    and read_at is null;
end;
$$;

revoke execute on function public.ceoxb_delete_message(bigint),
  public.conversation_cleared_at(uuid),
  public.ceoxb_clear_conversation(uuid),
  public.ceoxb_my_cleared_conversations() from public, anon;
grant execute on function public.ceoxb_delete_message(bigint),
  public.conversation_cleared_at(uuid),
  public.ceoxb_clear_conversation(uuid),
  public.ceoxb_my_cleared_conversations() to authenticated;

-- Unread count ignores deleted messages and anything you cleared
create or replace function public.ceoxb_unread_message_count()
returns bigint
language sql
stable
security definer set search_path = ''
as $$
  select count(*)
  from public.ceoxb_direct_messages m
  join public.ceoxb_conversations c on c.id = m.conversation_id
  where public.is_member()
    and (select auth.uid()) in (c.member_a, c.member_b)
    and m.sender_id <> (select auth.uid())
    and m.read_at is null
    and m.deleted_at is null
    and m.created_at > coalesce(
      case when c.member_a = (select auth.uid()) then c.cleared_at_a
           else c.cleared_at_b end,
      '-infinity');
$$;

commit;
