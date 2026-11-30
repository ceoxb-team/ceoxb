-- One-on-one messaging (FR-5): private conversations between two approved
-- members. Only the two participants can read a conversation (not even
-- admins). Safe to run more than once.

begin;

-- ---------------------------------------------------------------
-- Conversations: one row per pair of members. member_a < member_b so
-- the same two people always share a single conversation.
-- ---------------------------------------------------------------
create table if not exists public.ceoxb_conversations (
  id uuid primary key default gen_random_uuid(),
  member_a uuid not null references public.profiles on delete cascade,
  member_b uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  last_message_at timestamptz,
  check (member_a < member_b),
  unique (member_a, member_b)
);

create index if not exists ceoxb_conversations_member_b_idx
  on public.ceoxb_conversations (member_b);

create table if not exists public.ceoxb_direct_messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null
    references public.ceoxb_conversations on delete cascade,
  sender_id uuid not null default auth.uid()
    references public.profiles on delete cascade,
  body text not null check (char_length(btrim(body, E' \t\r\n')) between 1 and 2000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists ceoxb_direct_messages_conversation_idx
  on public.ceoxb_direct_messages (conversation_id, created_at);

alter table public.ceoxb_conversations enable row level security;
alter table public.ceoxb_direct_messages enable row level security;

-- Reads go through RLS; writes only through the policy below or the
-- functions in this file
revoke all on public.ceoxb_conversations, public.ceoxb_direct_messages
  from anon, authenticated;
revoke all on sequence public.ceoxb_direct_messages_id_seq
  from anon, authenticated;
grant select on public.ceoxb_conversations to authenticated;
grant select, insert on public.ceoxb_direct_messages to authenticated;

-- With no anon policy, RLS returns nothing, so Realtime silently drops
-- events for signed-out listeners instead of telling them a message
-- was sent
grant select on public.ceoxb_direct_messages to anon;

-- True when the signed-in user is one of the conversation's two members
create or replace function public.in_conversation(cid uuid)
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select exists (
    select 1 from public.ceoxb_conversations
    where id = cid and (select auth.uid()) in (member_a, member_b)
  );
$$;

revoke execute on function public.in_conversation(uuid) from public, anon;
grant execute on function public.in_conversation(uuid) to authenticated;

drop policy if exists "participants read conversations" on public.ceoxb_conversations;
create policy "participants read conversations" on public.ceoxb_conversations
  for select to authenticated
  using (
    (select auth.uid()) in (member_a, member_b)
    and (select public.is_member())
  );

drop policy if exists "participants read messages" on public.ceoxb_direct_messages;
create policy "participants read messages" on public.ceoxb_direct_messages
  for select to authenticated
  using (
    public.in_conversation(conversation_id)
    and (select public.is_member())
  );

-- Members can only send as themselves, into their own conversation,
-- and only while the other person is still an approved member
drop policy if exists "participants send messages" on public.ceoxb_direct_messages;
create policy "participants send messages" on public.ceoxb_direct_messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and read_at is null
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

-- ---------------------------------------------------------------
-- Spam limit and conversation ordering
-- ---------------------------------------------------------------
create or replace function public.ceoxb_direct_message_guard()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  -- One sender at a time, so parallel requests can't slip past the limit
  perform pg_advisory_xact_lock(hashtext(new.sender_id::text));

  if (select count(*) from public.ceoxb_direct_messages
      where sender_id = new.sender_id
        and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'You''re sending messages too quickly. Please wait a moment.'
      using errcode = 'RL003';
  end if;

  new.body := btrim(new.body, E' \t\r\n');
  new.created_at := now();
  new.read_at := null;
  return new;
end;
$$;

create or replace function public.ceoxb_direct_message_touch()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  update public.ceoxb_conversations
  set last_message_at = new.created_at
  where id = new.conversation_id;
  return new;
end;
$$;

revoke execute on function public.ceoxb_direct_message_guard() from public, anon, authenticated;
revoke execute on function public.ceoxb_direct_message_touch() from public, anon, authenticated;

drop trigger if exists ceoxb_direct_message_guard on public.ceoxb_direct_messages;
create trigger ceoxb_direct_message_guard
  before insert on public.ceoxb_direct_messages
  for each row execute function public.ceoxb_direct_message_guard();

drop trigger if exists ceoxb_direct_message_touch on public.ceoxb_direct_messages;
create trigger ceoxb_direct_message_touch
  after insert on public.ceoxb_direct_messages
  for each row execute function public.ceoxb_direct_message_touch();

-- ---------------------------------------------------------------
-- Actions the page calls
-- ---------------------------------------------------------------

-- Opens (or creates) the conversation with another approved member
create or replace function public.ceoxb_start_conversation(other uuid)
returns uuid
language plpgsql
security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  first_id uuid;
  second_id uuid;
  cid uuid;
begin
  if me is null or not public.is_member() then
    raise exception 'Only approved members can send messages.' using errcode = '42501';
  end if;

  if other is null or other = me or not public.is_member_user(other) then
    raise exception 'That member isn''t available.' using errcode = '42501';
  end if;

  first_id := least(me, other);
  second_id := greatest(me, other);

  insert into public.ceoxb_conversations (member_a, member_b)
  values (first_id, second_id)
  on conflict (member_a, member_b) do nothing;

  select id into cid from public.ceoxb_conversations
  where member_a = first_id and member_b = second_id;

  return cid;
end;
$$;

-- Marks the other person's messages in a conversation as read
create or replace function public.ceoxb_mark_conversation_read(cid uuid)
returns void
language plpgsql
security definer set search_path = ''
as $$
begin
  if not public.is_member() or not public.in_conversation(cid) then
    raise exception 'You can''t open this conversation.' using errcode = '42501';
  end if;

  update public.ceoxb_direct_messages
  set read_at = now()
  where conversation_id = cid
    and sender_id <> auth.uid()
    and read_at is null;
end;
$$;

-- Unread messages for the signed-in member (for the nav badge)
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
    and m.read_at is null;
$$;

revoke execute on function public.ceoxb_start_conversation(uuid),
  public.ceoxb_mark_conversation_read(uuid),
  public.ceoxb_unread_message_count() from public, anon;
grant execute on function public.ceoxb_start_conversation(uuid),
  public.ceoxb_mark_conversation_read(uuid),
  public.ceoxb_unread_message_count() to authenticated;

-- ---------------------------------------------------------------
-- Live updates: new messages are pushed to the open page (Supabase
-- Realtime still applies the read policies above)
-- ---------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'ceoxb_direct_messages'
     ) then
    alter publication supabase_realtime add table public.ceoxb_direct_messages;
  end if;
end;
$$;

commit;
