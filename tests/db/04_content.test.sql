-- DB-31..36: announcements and learning resources (FR-11, FR-14)
select pg_temp.new_user('admin', 'admin');
select pg_temp.new_user('member', 'member');
select pg_temp.new_user('pending');

select pg_temp.check('DB-31 [FR-11] admins can post announcements, and the author is always stamped as the admin',
  pg_temp.run_as(pg_temp.uid('admin'), format('insert into public.ceoxb_announcements (title, body, created_by) values (%L, %L, %L)', '[DB] Title', 'Body', pg_temp.uid('member'))) = 'ok'
  and pg_temp.q($q$select created_by::text from public.ceoxb_announcements where title = '[DB] Title'$q$) = pg_temp.uid('admin')::text);

select pg_temp.check('DB-32 [FR-11] members can read announcements but not post, edit or delete them',
  pg_temp.count_as(pg_temp.uid('member'), $q$select * from public.ceoxb_announcements where title = '[DB] Title'$q$) = 1
  and pg_temp.run_as(pg_temp.uid('member'), $q$insert into public.ceoxb_announcements (title, body) values ('x', 'y')$q$) like '42501%'
  and pg_temp.run_as(pg_temp.uid('member'), $q$update public.ceoxb_announcements set body = 'hacked'$q$) is not null
  and pg_temp.run_as(pg_temp.uid('member'), $q$delete from public.ceoxb_announcements$q$) is not null
  and pg_temp.q($q$select body from public.ceoxb_announcements where title = '[DB] Title'$q$) = 'Body');

select pg_temp.check('DB-33 [NFR-Privacy] accounts that are not approved cannot read announcements or resources',
  pg_temp.count_as(pg_temp.uid('pending'), 'select * from public.ceoxb_announcements') = 0
  and pg_temp.count_as(pg_temp.uid('pending'), 'select * from public.ceoxb_resources') = 0
  and pg_temp.count_as(null, 'select * from public.ceoxb_announcements') <= 0);

select pg_temp.check('DB-34 [FR-14] admins can add a resource with an https link and a valid category',
  pg_temp.run_as(pg_temp.uid('admin'), $q$insert into public.ceoxb_resources (title, url, category) values ('[DB] Guide', 'https://hbr.org/guide', 'Leadership')$q$) = 'ok'
  and pg_temp.count_as(pg_temp.uid('member'), $q$select * from public.ceoxb_resources where title = '[DB] Guide'$q$) = 1);

select pg_temp.check('DB-35 [FR-14][NFR-Security] resource links must be https (no http, javascript: or data: links)',
  pg_temp.run_as(pg_temp.uid('admin'), $q$insert into public.ceoxb_resources (title, url, category) values ('[DB] x', 'http://hbr.org', 'Finance')$q$) like '23514%'
  and pg_temp.run_as(pg_temp.uid('admin'), $q$insert into public.ceoxb_resources (title, url, category) values ('[DB] x', 'javascript:alert(1)', 'Finance')$q$) like '23514%'
  and pg_temp.run_as(pg_temp.uid('admin'), $q$insert into public.ceoxb_resources (title, url, category) values ('[DB] x', 'data:text/html,hi', 'Finance')$q$) like '23514%');

select pg_temp.check('DB-36 [FR-14] only the four categories are allowed and titles have limits',
  pg_temp.run_as(pg_temp.uid('admin'), $q$insert into public.ceoxb_resources (title, url, category) values ('[DB] x', 'https://a.example', 'Gossip')$q$) like '23514%'
  and pg_temp.run_as(pg_temp.uid('admin'), $q$insert into public.ceoxb_announcements (title, body) values ('   ', 'body')$q$) like '23514%'
  and pg_temp.run_as(pg_temp.uid('admin'), format('insert into public.ceoxb_announcements (title, body) values (%L, %L)', repeat('x', 121), 'body')) like '23514%');
