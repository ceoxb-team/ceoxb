-- DB-09..18: roles, approval status and admin member tools (FR-2, FR-3, FR-7, FR-11)
select pg_temp.new_user('admin', 'admin');
select pg_temp.new_user('admin2', 'admin');
select pg_temp.new_user('member', 'member');
select pg_temp.new_user('facilitator', 'facilitator');
select pg_temp.new_user('expert', 'expert');
select pg_temp.new_user('pending');   -- account with no role (not approved)

select pg_temp.check('DB-09 [FR-3][NFR-Security] is_member() is true only for member, facilitator and admin',
  pg_temp.value_as(pg_temp.uid('member'), 'select public.is_member()') = 'true'
  and pg_temp.value_as(pg_temp.uid('facilitator'), 'select public.is_member()') = 'true'
  and pg_temp.value_as(pg_temp.uid('admin'), 'select public.is_member()') = 'true'
  and pg_temp.value_as(pg_temp.uid('expert'), 'select public.is_member()') = 'false'
  and pg_temp.value_as(pg_temp.uid('pending'), 'select public.is_member()') = 'false');

select pg_temp.check('DB-10 [NFR-Security] members cannot make themselves admin',
  pg_temp.run_as(pg_temp.uid('member'), format('update public.user_roles set role = %L where user_id = %L', 'admin', pg_temp.uid('member'))) = 'ok'
  and pg_temp.q(format('select role from public.user_roles where user_id = %L', pg_temp.uid('member'))) = 'member');

select pg_temp.check('DB-11 [NFR-Security] accounts without a role cannot grant themselves one',
  pg_temp.run_as(pg_temp.uid('pending'), format('insert into public.user_roles (user_id, role) values (%L, %L)', pg_temp.uid('pending'), 'member')) like '42501%');

select pg_temp.check('DB-12 [FR-11] only admins can list members',
  pg_temp.run_as(pg_temp.uid('member'), 'select * from public.ceoxb_admin_list_members()') like '42501%'
  and pg_temp.count_as(pg_temp.uid('admin'), 'select * from public.ceoxb_admin_list_members()') >= 5);

select pg_temp.check('DB-13 [FR-11] admins can change another member''s role',
  pg_temp.run_as(pg_temp.uid('admin'), format('select public.ceoxb_admin_set_role(%L, %L)', pg_temp.uid('member'), 'facilitator')) = 'ok'
  and pg_temp.q(format('select role from public.user_roles where user_id = %L', pg_temp.uid('member'))) = 'facilitator');

select pg_temp.check('DB-14 [FR-11] only the four real roles can be given',
  pg_temp.run_as(pg_temp.uid('admin'), format('select public.ceoxb_admin_set_role(%L, %L)', pg_temp.uid('member'), 'owner')) like '22023%');

select pg_temp.check('DB-15 [FR-11][NFR-Security] admins cannot change or remove their own role',
  pg_temp.run_as(pg_temp.uid('admin'), format('select public.ceoxb_admin_set_role(%L, %L)', pg_temp.uid('admin'), 'member')) like '42501%own role%'
  and pg_temp.run_as(pg_temp.uid('admin'), format('select public.ceoxb_admin_remove_member(%L)', pg_temp.uid('admin'))) like '42501%own role%');

-- Last-admin guard: make our two test admins the only admins (inside this
-- rolled-back transaction), then remove one admin as if a request slipped
-- past the page checks
delete from public.user_roles where role = 'admin' and user_id not in (pg_temp.uid('admin'), pg_temp.uid('admin2'));
select pg_temp.check('DB-16 [FR-11] an admin can remove another admin while at least one admin remains',
  pg_temp.run_as(pg_temp.uid('admin'), format('select public.ceoxb_admin_remove_member(%L)', pg_temp.uid('admin2'))) = 'ok'
  and pg_temp.q('select count(*) from public.user_roles where role = ''admin''') = '1');
do $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.uid('member'))::text, true);
  delete from public.user_roles where user_id = pg_temp.uid('admin');
  perform pg_temp.check('DB-16b [FR-11][NFR-Security] the last admin can never be removed (role guard trigger)', false, 'deleted');
exception when insufficient_privilege then
  perform pg_temp.check('DB-16b [FR-11][NFR-Security] the last admin can never be removed (role guard trigger)', sqlerrm like '%at least one admin%', sqlerrm);
end $$;
select set_config('request.jwt.claims', '', true);

-- Cohort membership is removed together with access
insert into public.ceoxb_cohorts (id, name) values ('00000000-0000-4000-8000-0000000000c1', 'DB Test Cohort');
insert into public.ceoxb_cohort_members (cohort_id, user_id) values ('00000000-0000-4000-8000-0000000000c1', pg_temp.uid('facilitator'));
select pg_temp.check('DB-17 [FR-11][FR-7] removing a member also removes their role and cohort memberships',
  pg_temp.run_as(pg_temp.uid('admin'), format('select public.ceoxb_admin_remove_member(%L)', pg_temp.uid('facilitator'))) = 'ok'
  and pg_temp.q(format('select count(*) from public.user_roles where user_id = %L', pg_temp.uid('facilitator'))) = '0'
  and pg_temp.q(format('select count(*) from public.ceoxb_cohort_members where user_id = %L', pg_temp.uid('facilitator'))) = '0');

select pg_temp.check('DB-18 [FR-11] the set-up check used by Resend invite is not callable from the website',
  pg_temp.run_as(pg_temp.uid('admin'), format('select public.ceoxb_member_is_set_up(%L)', pg_temp.uid('member'))) like '42501%');
