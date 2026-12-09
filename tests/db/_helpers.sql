-- Shared helpers for the database tests. The runner wraps every test file
-- in a transaction that is ROLLED BACK at the end, so test users and data
-- never stay in the database.

create temp table results (n serial, name text, ok boolean, detail text) on commit drop;
create temp table test_users (label text primary key, id uuid) on commit drop;

-- Record one check
create function pg_temp.check(p_name text, p_ok boolean, p_detail text default '')
returns void language sql as $$
  insert into results (name, ok, detail) values (p_name, coalesce(p_ok, false), p_detail);
$$;

-- Create a temporary account (and its profile) with an optional role
create function pg_temp.new_user(p_label text, p_role text default null)
returns uuid language plpgsql as $$
declare uid uuid := gen_random_uuid();
begin
  insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data,
    raw_user_meta_data, created_at, updated_at, email_confirmed_at)
  values (uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
    'dbtest-' || p_label || '-' || substr(uid::text, 1, 8) || '@ceoxb.test', '{}',
    json_build_object('name', 'DB Test ' || p_label), now(), now(), now());
  if p_role is not null then
    insert into public.user_roles (user_id, role) values (uid, p_role);
  end if;
  insert into test_users values (p_label, uid);
  return uid;
end $$;

create function pg_temp.uid(p_label text) returns uuid language sql as $$
  select id from test_users where label = p_label;
$$;

-- Act as a signed-in user (or a visitor when p_uid is null)
create function pg_temp.act_as(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', p_uid, 'role', case when p_uid is null then 'anon' else 'authenticated' end)::text, true);
  execute format('set local role %I', case when p_uid is null then 'anon' else 'authenticated' end);
end $$;

-- Run a statement as that user; returns 'ok' or '<sqlstate>: <message>'
create function pg_temp.run_as(p_uid uuid, p_sql text) returns text language plpgsql as $$
declare res text;
begin
  begin
    perform pg_temp.act_as(p_uid);
    execute p_sql;
    res := 'ok';
  exception when others then
    res := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return res;
end $$;

-- How many rows that user can see (-1 when access is denied outright)
create function pg_temp.count_as(p_uid uuid, p_sql text) returns int language plpgsql as $$
declare n int;
begin
  begin
    perform pg_temp.act_as(p_uid);
    execute 'select count(*) from (' || p_sql || ') s' into n;
  exception when insufficient_privilege then
    n := -1;
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return n;
end $$;

-- First value returned by a query run as that user (or the error)
create function pg_temp.value_as(p_uid uuid, p_sql text) returns text language plpgsql as $$
declare v text;
begin
  begin
    perform pg_temp.act_as(p_uid);
    execute p_sql into v;
  exception when others then
    v := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return v;
end $$;

-- Fresh read as the database owner. Plain subqueries reuse the snapshot
-- taken when the statement started, so checks that follow a change in the
-- same statement must read through this function instead.
create function pg_temp.q(p_sql text) returns text language plpgsql as $$
declare v text;
begin
  execute p_sql into v;
  return v;
end $$;
