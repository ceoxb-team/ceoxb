-- DB-37..46: profiles, profile pictures, cohorts, check-ins and coffee chats
-- (FR-4, FR-6, FR-7, FR-8, FR-9, NFR privacy)
select pg_temp.new_user('a', 'member');
select pg_temp.new_user('b', 'member');
select pg_temp.new_user('outsider', 'member');
select pg_temp.new_user('expert', 'expert');
select pg_temp.new_user('pending');
select pg_temp.new_user('admin', 'admin');

select pg_temp.check('DB-37 [FR-4][FR-6] approved members can see other approved members'' profiles',
  pg_temp.count_as(pg_temp.uid('a'), format('select * from public.profiles where id = %L', pg_temp.uid('b'))) = 1);

select pg_temp.check('DB-38 [NFR-Privacy] pending applicants, experts and visitors cannot see member profiles',
  pg_temp.count_as(pg_temp.uid('pending'), 'select * from public.profiles') = 0
  and pg_temp.count_as(pg_temp.uid('expert'), 'select * from public.profiles') = 0
  and pg_temp.count_as(null, 'select * from public.profiles') <= 0);

select pg_temp.check('DB-39 [NFR-Privacy] members never see profiles of people who are not approved',
  pg_temp.count_as(pg_temp.uid('a'), format('select * from public.profiles where id = %L', pg_temp.uid('pending'))) = 0);

select pg_temp.check('DB-40 [FR-4] members can edit only their own profile',
  pg_temp.run_as(pg_temp.uid('a'), format('update public.profiles set name = %L where id = %L', 'Edited A', pg_temp.uid('a'))) = 'ok'
  and pg_temp.run_as(pg_temp.uid('a'), format('update public.profiles set name = %L where id = %L', 'Hacked', pg_temp.uid('b'))) = 'ok'
  and pg_temp.q(format('select name from public.profiles where id = %L', pg_temp.uid('a'))) = 'Edited A'
  and pg_temp.q(format('select name from public.profiles where id = %L', pg_temp.uid('b'))) <> 'Hacked');

select pg_temp.check('DB-41 [FR-4][NFR-Security] the profile picture bucket is private, max 2 MB, images only',
  (select not public and file_size_limit = 2097152
     and allowed_mime_types @> array['image/jpeg','image/png','image/webp']
     and cardinality(allowed_mime_types) = 3
   from storage.buckets where id = 'avatars'));

select pg_temp.check('DB-42 [FR-4][NFR-Security] members can upload a picture only into their own folder',
  pg_temp.run_as(pg_temp.uid('a'), format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'avatars', pg_temp.uid('a') || '/avatar.jpg')) = 'ok'
  and pg_temp.run_as(pg_temp.uid('a'), format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'avatars', pg_temp.uid('b') || '/avatar.jpg')) like '42501%'
  and pg_temp.run_as(pg_temp.uid('pending'), format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'avatars', pg_temp.uid('pending') || '/avatar.jpg')) like '42501%');

-- Cohort set up by an admin (FR-7)
select pg_temp.run_as(pg_temp.uid('admin'), $q$insert into public.ceoxb_cohorts (id, name) values ('00000000-0000-4000-8000-0000000000c2', 'DB Cohort')$q$);
select pg_temp.run_as(pg_temp.uid('admin'), format('insert into public.ceoxb_cohort_members (cohort_id, user_id) values (%L, %L), (%L, %L)',
  '00000000-0000-4000-8000-0000000000c2', pg_temp.uid('a'), '00000000-0000-4000-8000-0000000000c2', pg_temp.uid('b')));

select pg_temp.check('DB-43 [FR-7] admins create cohorts and assign members; members see only their own cohort',
  pg_temp.count_as(pg_temp.uid('a'), $q$select * from public.ceoxb_cohorts where id = '00000000-0000-4000-8000-0000000000c2'$q$) = 1
  and pg_temp.count_as(pg_temp.uid('outsider'), $q$select * from public.ceoxb_cohorts where id = '00000000-0000-4000-8000-0000000000c2'$q$) = 0
  and pg_temp.run_as(pg_temp.uid('a'), $q$insert into public.ceoxb_cohorts (name) values ('member cohort')$q$) like '42501%');

select pg_temp.check('DB-44 [FR-6][NFR-Privacy] only cohort members can read and post in the cohort chat',
  pg_temp.run_as(pg_temp.uid('a'), $q$insert into public.ceoxb_cohort_messages (cohort_id, body) values ('00000000-0000-4000-8000-0000000000c2', 'hello cohort')$q$) = 'ok'
  and pg_temp.count_as(pg_temp.uid('b'), 'select * from public.ceoxb_cohort_messages where cohort_id = ''00000000-0000-4000-8000-0000000000c2''') = 1
  and pg_temp.count_as(pg_temp.uid('outsider'), 'select * from public.ceoxb_cohort_messages where cohort_id = ''00000000-0000-4000-8000-0000000000c2''') = 0
  and pg_temp.run_as(pg_temp.uid('outsider'), $q$insert into public.ceoxb_cohort_messages (cohort_id, body) values ('00000000-0000-4000-8000-0000000000c2', 'intruder')$q$) like '42501%');

select pg_temp.check('DB-45 [FR-8] members submit their own monthly check-in, in the right format, and cannot write anyone else''s',
  pg_temp.run_as(pg_temp.uid('a'), $q$insert into public.ceoxb_monthly_updates (month, win, focus, ask) values ('2026-12', 'Closed a round', 'Hiring', 'Intros')$q$) = 'ok'
  and pg_temp.run_as(pg_temp.uid('a'), format('insert into public.ceoxb_monthly_updates (user_id, month, win, focus, ask) values (%L, %L, %L, %L, %L)', pg_temp.uid('b'), '2026-12', 'w', 'f', 'a')) like '42501%'
  and pg_temp.run_as(pg_temp.uid('a'), $q$insert into public.ceoxb_monthly_updates (month, win, focus, ask) values ('December', 'w', 'f', 'a')$q$) like '23514%'
  and pg_temp.count_as(pg_temp.uid('expert'), 'select * from public.ceoxb_monthly_updates') = 0);

select pg_temp.check('DB-46 [FR-9] coffee chats: members can request other members, never themselves, and only the two people see it',
  pg_temp.run_as(pg_temp.uid('a'), format('insert into public.ceoxb_coffee_requests (recipient_id, starts_at) values (%L, now() + interval %L)', pg_temp.uid('b'), '3 days')) = 'ok'
  and pg_temp.run_as(pg_temp.uid('a'), format('insert into public.ceoxb_coffee_requests (recipient_id, starts_at) values (%L, now() + interval %L)', pg_temp.uid('a'), '3 days')) not like 'ok'
  and pg_temp.count_as(pg_temp.uid('b'), 'select * from public.ceoxb_coffee_requests') = 1
  and pg_temp.count_as(pg_temp.uid('outsider'), 'select * from public.ceoxb_coffee_requests') = 0);
