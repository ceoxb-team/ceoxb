-- DB-01..08: applications table (FR-1, FR-2, NFR privacy)
select pg_temp.new_user('admin', 'admin');
select pg_temp.new_user('member', 'member');

select pg_temp.check('DB-01 [FR-1][NFR-Security] visitors cannot insert applications directly (only the Edge Function can)',
  pg_temp.run_as(null, $q$insert into public.applications (first_name,last_name,title,email,linkedin_url,phone,city,country,company_name,company_website,company_country,industry,funding,funding_stage,number_of_employees)
    values ('a','b','c','dbtest-anon@ceoxb.test','https://x','1','c','c','c','https://x','c','c','c','c','c')$q$) like '42501%');

select pg_temp.check('DB-02 [FR-1][NFR-Security] signed-in members cannot insert applications directly either',
  pg_temp.run_as(pg_temp.uid('member'), $q$insert into public.applications (first_name,last_name,title,email,linkedin_url,phone,city,country,company_name,company_website,company_country,industry,funding,funding_stage,number_of_employees)
    values ('a','b','c','dbtest-m@ceoxb.test','https://x','1','c','c','c','https://x','c','c','c','c','c')$q$) like '42501%');

-- The Edge Function inserts with the service role; simulate that here
insert into public.applications (first_name,last_name,title,email,linkedin_url,phone,city,country,company_name,company_website,company_country,industry,funding,funding_stage,number_of_employees,status)
values ('DB','Test','CEO','dbtest-apply@ceoxb.test','https://linkedin.com/in/x','555','Irvine','USA','Co','https://co.example','USA','Tech','$1M','Seed','1-10','approved');

select pg_temp.check('DB-03 [FR-1][NFR-Security] new applications are always saved as pending, whatever is sent',
  (select status from public.applications where email = 'dbtest-apply@ceoxb.test') = 'pending');

do $$
begin
  insert into public.applications (first_name,last_name,title,email,linkedin_url,phone,city,country,company_name,company_website,company_country,industry,funding,funding_stage,number_of_employees)
  values ('DB','Again','CEO','DBTEST-APPLY@ceoxb.test','https://x','5','c','c','c','https://x','c','c','c','c','c');
  perform pg_temp.check('DB-04 [NFR-Security] one application per email per day, any capitalisation (rate limit RL001)', false, 'second insert was accepted');
exception when sqlstate 'RL001' then
  perform pg_temp.check('DB-04 [NFR-Security] one application per email per day, any capitalisation (rate limit RL001)', true);
end $$;

do $$
declare i int := 0;
begin
  loop
    i := i + 1;
    insert into public.applications (first_name,last_name,title,email,linkedin_url,phone,city,country,company_name,company_website,company_country,industry,funding,funding_stage,number_of_employees)
    values ('DB','Flood','CEO','dbtest-flood' || i || '@ceoxb.test','https://x','5','c','c','c','https://x','c','c','c','c','c');
    exit when i > 40;
  end loop;
  perform pg_temp.check('DB-05 [NFR-Security] at most 30 applications per hour overall (rate limit RL002)', false, 'accepted 41');
exception when sqlstate 'RL002' then
  perform pg_temp.check('DB-05 [NFR-Security] at most 30 applications per hour overall (rate limit RL002)', i <= 31, 'refused at insert ' || i);
end $$;

do $$
declare outcomes text := '';
begin
  begin
    update public.applications set email = 'not-an-email' where email = 'dbtest-apply@ceoxb.test';
    outcomes := outcomes || 'email accepted;';
  exception when check_violation then null; end;
  begin
    update public.applications set first_name = repeat('x', 101) where email = 'dbtest-apply@ceoxb.test';
    outcomes := outcomes || 'long name accepted;';
  exception when check_violation then null; end;
  begin
    update public.applications set status = 'hacked' where email = 'dbtest-apply@ceoxb.test';
    outcomes := outcomes || 'status accepted;';
  exception when check_violation then null; end;
  perform pg_temp.check('DB-06 [FR-1] invalid emails, overlong fields and unknown statuses are refused by constraints',
    outcomes = '', outcomes);
end $$;

select pg_temp.check('DB-07 [FR-11][NFR-Privacy] members and visitors cannot see any applications',
  pg_temp.count_as(pg_temp.uid('member'), 'select * from public.applications') = 0
  and pg_temp.count_as(null, 'select * from public.applications') <= 0);

select pg_temp.check('DB-08 [FR-11] admins can see applications to review them',
  pg_temp.count_as(pg_temp.uid('admin'), $q$select * from public.applications where email = 'dbtest-apply@ceoxb.test'$q$) = 1);
