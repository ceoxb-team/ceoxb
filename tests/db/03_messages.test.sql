-- DB-19..30: one-on-one messages (FR-5) and their privacy rules
select pg_temp.new_user('a', 'member');
select pg_temp.new_user('b', 'member');
select pg_temp.new_user('c', 'member');
select pg_temp.new_user('admin', 'admin');
select pg_temp.new_user('expert', 'expert');
select pg_temp.new_user('pending');

create temp table convo on commit drop as
  select pg_temp.value_as(pg_temp.uid('a'), format('select public.ceoxb_start_conversation(%L)', pg_temp.uid('b')))::uuid as id;

select pg_temp.check('DB-19 [FR-5] a member can start a conversation, and starting it again returns the same one',
  (select id from convo) is not null
  and pg_temp.value_as(pg_temp.uid('b'), format('select public.ceoxb_start_conversation(%L)', pg_temp.uid('a')))::uuid = (select id from convo));

select pg_temp.check('DB-20 [FR-5][NFR-Security] members cannot message accounts that are not approved',
  pg_temp.run_as(pg_temp.uid('a'), format('select public.ceoxb_start_conversation(%L)', pg_temp.uid('pending'))) like '42501%'
  and pg_temp.run_as(pg_temp.uid('pending'), format('select public.ceoxb_start_conversation(%L)', pg_temp.uid('a'))) like '42501%');

select pg_temp.run_as(pg_temp.uid('a'), format('insert into public.ceoxb_direct_messages (conversation_id, body) values (%L, %L)', (select id from convo), '  hello from A  '));

select pg_temp.check('DB-21 [FR-5] both people in the conversation can read the message (trimmed)',
  pg_temp.value_as(pg_temp.uid('b'), 'select body from public.ceoxb_direct_messages') = 'hello from A'
  and pg_temp.count_as(pg_temp.uid('a'), 'select * from public.ceoxb_direct_messages') = 1);

select pg_temp.check('DB-22 [FR-5][NFR-Privacy] other members, admins, experts and visitors cannot read it',
  pg_temp.count_as(pg_temp.uid('c'), 'select * from public.ceoxb_direct_messages') = 0
  and pg_temp.count_as(pg_temp.uid('admin'), 'select * from public.ceoxb_direct_messages') = 0
  and pg_temp.count_as(pg_temp.uid('expert'), 'select * from public.ceoxb_direct_messages') = 0
  and pg_temp.count_as(null, 'select * from public.ceoxb_direct_messages') <= 0
  and pg_temp.count_as(pg_temp.uid('c'), 'select id from public.ceoxb_conversations') = 0);

select pg_temp.check('DB-23 [FR-5][NFR-Security] nobody can send as someone else or into a conversation they are not in',
  pg_temp.run_as(pg_temp.uid('a'), format('insert into public.ceoxb_direct_messages (conversation_id, sender_id, body) values (%L, %L, %L)', (select id from convo), pg_temp.uid('b'), 'fake')) like '42501%'
  and pg_temp.run_as(pg_temp.uid('c'), format('insert into public.ceoxb_direct_messages (conversation_id, body) values (%L, %L)', (select id from convo), 'intruder')) like '42501%');

select pg_temp.check('DB-24 [FR-5] empty and over-2000-character messages are refused',
  pg_temp.run_as(pg_temp.uid('a'), format('insert into public.ceoxb_direct_messages (conversation_id, body) values (%L, %L)', (select id from convo), '   ')) like '23514%'
  and pg_temp.run_as(pg_temp.uid('a'), format('insert into public.ceoxb_direct_messages (conversation_id, body) values (%L, %L)', (select id from convo), repeat('x', 2001))) like '23514%');

select pg_temp.check('DB-25 [FR-5][FR-10] the unread count goes up for the recipient and back to zero once read',
  pg_temp.value_as(pg_temp.uid('b'), 'select public.ceoxb_unread_message_count()') = '1'
  and pg_temp.value_as(pg_temp.uid('a'), 'select public.ceoxb_unread_message_count()') = '0'
  and pg_temp.run_as(pg_temp.uid('b'), format('select public.ceoxb_mark_conversation_read(%L)', (select id from convo))) = 'ok'
  and pg_temp.value_as(pg_temp.uid('b'), 'select public.ceoxb_unread_message_count()') = '0');

select pg_temp.check('DB-26 [FR-5][NFR-Security] messages cannot be edited or deleted directly',
  pg_temp.run_as(pg_temp.uid('a'), 'update public.ceoxb_direct_messages set body = ''edited''') is not null
  and pg_temp.run_as(pg_temp.uid('a'), 'delete from public.ceoxb_direct_messages') is not null
  and pg_temp.q(format('select body from public.ceoxb_direct_messages where conversation_id = %L', (select id from convo))) = 'hello from A');

select pg_temp.check('DB-27 [FR-5] only the sender can delete a message for everyone, and its text is erased',
  pg_temp.run_as(pg_temp.uid('b'), format('select public.ceoxb_delete_message(%s)', (select id from public.ceoxb_direct_messages where conversation_id = (select id from convo)))) like '42501%'
  and pg_temp.run_as(pg_temp.uid('a'), format('select public.ceoxb_delete_message(%s)', (select id from public.ceoxb_direct_messages where conversation_id = (select id from convo)))) = 'ok'
  and pg_temp.q(format('select body = '''' and deleted_at is not null from public.ceoxb_direct_messages where conversation_id = %L', (select id from convo))) = 'true');

select pg_temp.run_as(pg_temp.uid('b'), format('insert into public.ceoxb_direct_messages (conversation_id, body) values (%L, %L)', (select id from convo), 'second message'));
select pg_temp.check('DB-28 [FR-5] clearing a conversation hides it only for the person who cleared it',
  pg_temp.run_as(pg_temp.uid('a'), format('select public.ceoxb_clear_conversation(%L)', (select id from convo))) = 'ok'
  and pg_temp.count_as(pg_temp.uid('a'), 'select * from public.ceoxb_direct_messages') = 0
  and pg_temp.count_as(pg_temp.uid('b'), 'select * from public.ceoxb_direct_messages') = 2);

select pg_temp.check('DB-29 [NFR-Privacy] the other person cannot see when the conversation was cleared',
  pg_temp.count_as(pg_temp.uid('b'), 'select cleared_at_a from public.ceoxb_conversations') = -1
  and pg_temp.count_as(pg_temp.uid('b'), 'select * from public.ceoxb_my_cleared_conversations()') = 0
  and pg_temp.count_as(pg_temp.uid('a'), 'select * from public.ceoxb_my_cleared_conversations()') = 1);

do $$
declare i int := 0; outcome text;
begin
  loop
    i := i + 1;
    outcome := pg_temp.run_as(pg_temp.uid('c'), format(
      'insert into public.ceoxb_direct_messages (conversation_id, body) values (%L, %L)',
      pg_temp.value_as(pg_temp.uid('c'), format('select public.ceoxb_start_conversation(%L)', pg_temp.uid('a'))), 'spam ' || i));
    exit when outcome <> 'ok' or i > 40;
  end loop;
  perform pg_temp.check('DB-30 [FR-5][NFR-Security] a member can send at most 30 messages a minute (RL003)',
    outcome like 'RL003%' and i = 31, 'stopped at message ' || i || ': ' || outcome);
end $$;
