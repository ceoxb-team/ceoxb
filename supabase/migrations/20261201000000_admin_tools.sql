-- Admin tools (FR-11, FR-14): manage members, post announcements and add
-- learning resources. Safe to run more than once.

begin;

-- ---------------------------------------------------------------
-- Role safety: applies to every role change made from the website
-- (the Admin page and the cohort panel), but not to the SQL editor or
-- service role, which have no signed-in user.
-- ---------------------------------------------------------------
create or replace function public.ceoxb_role_change_guard()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    return coalesce(new, old);
  end if;

  if tg_op = 'UPDATE' and new.user_id <> old.user_id then
    raise exception 'That change isn''t allowed.' using errcode = '42501';
  end if;

  if old.user_id = me and (tg_op = 'DELETE' or new.role <> old.role) then
    raise exception 'You can''t change your own role.' using errcode = '42501';
  end if;

  -- One admin change at a time, so two admins can't demote each other
  -- at the same moment and leave none
  perform pg_advisory_xact_lock(hashtext('ceoxb_admins'));

  if old.role = 'admin'
     and (tg_op = 'DELETE' or new.role <> 'admin')
     and not exists (
       select 1 from public.user_roles
       where role = 'admin' and user_id <> old.user_id
     ) then
    raise exception 'CEO XB needs at least one admin.' using errcode = '42501';
  end if;

  return coalesce(new, old);
end;
$$;

revoke execute on function public.ceoxb_role_change_guard() from public, anon, authenticated;

drop trigger if exists ceoxb_role_change_guard on public.user_roles;
create trigger ceoxb_role_change_guard
  before update or delete on public.user_roles
  for each row execute function public.ceoxb_role_change_guard();

-- ---------------------------------------------------------------
-- Members: list, change role, remove access (admins only)
-- ---------------------------------------------------------------
drop function if exists public.ceoxb_admin_list_members();
create or replace function public.ceoxb_admin_list_members()
returns table (
  user_id uuid,
  email text,
  name text,
  role text,
  granted_at timestamptz,
  last_sign_in_at timestamptz,
  invited_at timestamptz,
  set_up boolean
)
language plpgsql
stable
security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can manage members.' using errcode = '42501';
  end if;

  return query
    select r.user_id, u.email::text, nullif(p.name, ''), r.role,
           r.granted_at, u.last_sign_in_at, u.invited_at,
           -- Has finished setting up: has a password and has signed in
           (u.encrypted_password is not null and u.encrypted_password <> ''
             and u.last_sign_in_at is not null)
    from public.user_roles r
    join auth.users u on u.id = r.user_id
    left join public.profiles p on p.id = r.user_id
    order by r.role, p.name nulls last, u.email;
end;
$$;

create or replace function public.ceoxb_admin_set_role(target uuid, new_role text)
returns void
language plpgsql
security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can manage members.' using errcode = '42501';
  end if;

  if new_role is null or new_role not in ('member', 'facilitator', 'admin', 'expert') then
    raise exception 'Choose member, facilitator, admin or expert.' using errcode = '22023';
  end if;

  update public.user_roles set role = new_role where user_id = target;

  if not found then
    raise exception 'That member wasn''t found.' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.ceoxb_admin_remove_member(target uuid)
returns void
language plpgsql
security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can manage members.' using errcode = '42501';
  end if;

  delete from public.user_roles where user_id = target;

  if not found then
    raise exception 'That member wasn''t found.' using errcode = '42501';
  end if;

  -- They're no longer part of any cohort
  delete from public.ceoxb_cohort_members where user_id = target;
end;
$$;

-- For the admin-members Edge Function only (service role): has this
-- member finished setting up their account?
create or replace function public.ceoxb_member_is_set_up(target uuid)
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select coalesce((
    select encrypted_password is not null and encrypted_password <> ''
           and last_sign_in_at is not null
    from auth.users where id = target
  ), false);
$$;

revoke execute on function public.ceoxb_member_is_set_up(uuid)
  from public, anon, authenticated;
grant execute on function public.ceoxb_member_is_set_up(uuid) to service_role;

revoke execute on function public.ceoxb_admin_list_members(),
  public.ceoxb_admin_set_role(uuid, text),
  public.ceoxb_admin_remove_member(uuid) from public, anon;
grant execute on function public.ceoxb_admin_list_members(),
  public.ceoxb_admin_set_role(uuid, text),
  public.ceoxb_admin_remove_member(uuid) to authenticated;

-- ---------------------------------------------------------------
-- Announcements: admins post, members read (shown on the Dashboard)
-- ---------------------------------------------------------------
create table if not exists public.ceoxb_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (
    char_length(title) <= 150 and char_length(btrim(title, E' \t\r\n')) between 1 and 120),
  body text not null check (
    char_length(body) <= 2100 and char_length(btrim(body, E' \t\r\n')) between 1 and 2000),
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ceoxb_announcements_created_idx
  on public.ceoxb_announcements (created_at desc);

-- ---------------------------------------------------------------
-- Learning resources: admins add, members read (shown on Learn)
-- ---------------------------------------------------------------
create table if not exists public.ceoxb_resources (
  id uuid primary key default gen_random_uuid(),
  title text not null check (
    char_length(title) <= 180 and char_length(btrim(title, E' \t\r\n')) between 1 and 150),
  url text not null check (
    char_length(url) <= 500 and url ~* '^https://[^\s/$.?#][^\s]*$'
  ),
  category text not null
    check (category in ('Leadership', 'Strategy', 'Finance', 'Operations')),
  description text not null default ''
    check (char_length(description) <= 500),
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ceoxb_resources_created_idx
  on public.ceoxb_resources (created_at desc);

alter table public.ceoxb_announcements enable row level security;
alter table public.ceoxb_resources enable row level security;

revoke all on public.ceoxb_announcements, public.ceoxb_resources from anon, authenticated;
grant select, insert, update, delete
  on public.ceoxb_announcements, public.ceoxb_resources to authenticated;

drop policy if exists "members read announcements" on public.ceoxb_announcements;
create policy "members read announcements" on public.ceoxb_announcements
  for select to authenticated using ((select public.is_member()));

drop policy if exists "admins manage announcements" on public.ceoxb_announcements;
create policy "admins manage announcements" on public.ceoxb_announcements
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "members read resources" on public.ceoxb_resources;
create policy "members read resources" on public.ceoxb_resources
  for select to authenticated using ((select public.is_member()));

drop policy if exists "admins manage resources" on public.ceoxb_resources;
create policy "admins manage resources" on public.ceoxb_resources
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- Keep the author and timestamps honest
create or replace function public.ceoxb_admin_content_stamp()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    new.created_at := now();
  else
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function public.ceoxb_admin_content_stamp() from public, anon, authenticated;

drop trigger if exists ceoxb_announcements_stamp on public.ceoxb_announcements;
create trigger ceoxb_announcements_stamp
  before insert or update on public.ceoxb_announcements
  for each row execute function public.ceoxb_admin_content_stamp();

drop trigger if exists ceoxb_resources_stamp on public.ceoxb_resources;
create trigger ceoxb_resources_stamp
  before insert or update on public.ceoxb_resources
  for each row execute function public.ceoxb_admin_content_stamp();

commit;
