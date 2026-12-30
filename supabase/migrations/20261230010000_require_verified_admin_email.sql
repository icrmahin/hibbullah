-- Security hardening: an allowlisted email is not an administrator until Supabase
-- has verified ownership of that email address.
--
-- This migration deliberately keeps the existing email allowlist to avoid locking out
-- current owners, but every authorization decision now requires email_confirmed_at.
-- For a stronger long-term model, migrate the allowlist to immutable auth user UUIDs.

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = 'public', 'auth', 'pg_catalog'
as $fn$
  select exists (
    select 1
    from auth.users u
    where u.id = auth.uid()
      and u.email_confirmed_at is not null
      and public.is_admin_email(u.email)
  )
$fn$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = 'public', 'auth', 'pg_catalog'
as $fn$
declare
  v_role text := 'customer';
  v_phone text;
begin
  if new.email_confirmed_at is not null and public.is_admin_email(new.email) then
    v_role := 'admin';
  end if;

  v_phone := coalesce(new.raw_user_meta_data->>'phone', '');
  if v_phone = '' and v_role = 'admin' then
    v_phone := null;
  end if;

  insert into public.profiles (id, name, email, phone, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.email,
    v_phone,
    v_role
  )
  on conflict (id) do update set
    email = excluded.email,
    role = excluded.role,
    name = coalesce(public.profiles.name, excluded.name),
    phone = coalesce(public.profiles.phone, excluded.phone),
    updated_at = now();
  return new;
end;
$fn$;

create or replace function public.sync_profile_on_email_change()
returns trigger
language plpgsql
security definer
set search_path = 'public', 'auth', 'pg_catalog'
as $fn$
declare
  v_new_role text := 'customer';
begin
  if new.email_confirmed_at is not null and public.is_admin_email(new.email) then
    v_new_role := 'admin';
  end if;

  update public.profiles
     set email = new.email,
         role = v_new_role,
         updated_at = now()
   where id = new.id;
  return new;
end;
$fn$;

create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'auth', 'pg_catalog'
as $fn$
declare
  v_role text := 'customer';
begin
  select case
           when u.email_confirmed_at is not null and public.is_admin_email(u.email)
             then 'admin'
           else 'customer'
         end
    into v_role
    from auth.users u
   where u.id = (event->>'user_id')::uuid;

  event := jsonb_set(event, '{claims,app_role}', to_jsonb(coalesce(v_role, 'customer')));
  event := jsonb_set(event, '{claims,is_admin}', to_jsonb(coalesce(v_role, 'customer') = 'admin'));
  return event;
exception when others then
  return event;
end;
$fn$;

create or replace function public.enforce_profile_role()
returns trigger
language plpgsql
security definer
set search_path = 'public', 'auth', 'pg_catalog'
as $fn$
declare
  v_allowed_role text := 'customer';
  v_confirmed_at timestamptz;
  v_auth_email text;
begin
  select lower(u.email), u.email_confirmed_at
    into v_auth_email, v_confirmed_at
    from auth.users u
   where u.id = new.id;

  if v_confirmed_at is not null and public.is_admin_email(v_auth_email) then
    v_allowed_role := 'admin';
  end if;

  new.role := v_allowed_role;
  if v_allowed_role = 'admin' and (new.phone is null or new.phone = '') then
    new.phone := null;
  end if;
  new.updated_at := now();
  return new;
end;
$fn$;

-- Auth confirmation updates do not necessarily change the email column. This trigger
-- synchronizes the profile role after ownership is proven by Supabase Auth.
create or replace function public.sync_profile_on_email_confirmation()
returns trigger
language plpgsql
security definer
set search_path = 'public', 'auth', 'pg_catalog'
as $fn$
declare
  v_role text := 'customer';
begin
  if new.email_confirmed_at is not null and public.is_admin_email(new.email) then
    v_role := 'admin';
  end if;

  if new.email_confirmed_at is distinct from old.email_confirmed_at
     or new.email is distinct from old.email then
    update public.profiles
       set email = new.email,
           role = v_role,
           updated_at = now()
     where id = new.id;
  end if;
  return new;
end;
$fn$;

drop trigger if exists trg_sync_profile_on_email_confirmation on auth.users;
create trigger trg_sync_profile_on_email_confirmation
after update of email, email_confirmed_at on auth.users
for each row
when (old.email is distinct from new.email
   or old.email_confirmed_at is distinct from new.email_confirmed_at)
execute function public.sync_profile_on_email_confirmation();

-- Reconcile existing rows so an unverified allowlisted account is never left admin.
update public.profiles p
   set role = case
                when u.email_confirmed_at is not null and public.is_admin_email(u.email)
                  then 'admin'
                else 'customer'
              end,
       updated_at = now()
  from auth.users u
 where u.id = p.id
   and p.role is distinct from case
     when u.email_confirmed_at is not null and public.is_admin_email(u.email)
       then 'admin'
     else 'customer'
   end;

-- The allowlist predicate is an internal authorization primitive. Clients must not be
-- able to enumerate which arbitrary email addresses are allowlisted.
revoke all on function public.is_admin_email(text) from public, anon, authenticated;
grant execute on function public.is_admin_email(text) to service_role;
