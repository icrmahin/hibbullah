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


-- Upgrade the allowlist from mutable email addresses to immutable Supabase Auth UUIDs.
-- Existing owner accounts are seeded once; future admins must be explicitly inserted
-- by a trusted database administrator. No client role can read or mutate this table.
create table if not exists public.admin_allowlist (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
revoke all on table public.admin_allowlist from public, anon, authenticated;
grant all on table public.admin_allowlist to service_role;

insert into public.admin_allowlist (user_id)
select u.id
from auth.users u
where public.is_admin_email(u.email)
on conflict (user_id) do nothing;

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
    join public.admin_allowlist a on a.user_id = u.id
    where u.id = auth.uid()
      and u.email_confirmed_at is not null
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
  if exists (select 1 from public.admin_allowlist a where a.user_id = new.id)
     and new.email_confirmed_at is not null then
    v_role := 'admin';
  end if;
  v_phone := nullif(coalesce(new.raw_user_meta_data->>'phone', ''), '');
  insert into public.profiles (id, name, email, phone, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
          new.email, v_phone, v_role)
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
  v_role text := 'customer';
begin
  if new.email_confirmed_at is not null
     and exists (select 1 from public.admin_allowlist a where a.user_id = new.id) then
    v_role := 'admin';
  end if;
  update public.profiles
     set email = new.email, role = v_role, updated_at = now()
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
  v_user_id uuid;
begin
  v_user_id := (event->>'user_id')::uuid;
  if exists (
    select 1 from auth.users u
    join public.admin_allowlist a on a.user_id = u.id
    where u.id = v_user_id
      and u.email_confirmed_at is not null
      and event->'claims'->>'aal' = 'aal2'
  ) then
    v_role := 'admin';
  end if;
  event := jsonb_set(event, '{claims,app_role}', to_jsonb(v_role));
  event := jsonb_set(event, '{claims,is_admin}', to_jsonb(v_role = 'admin'));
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
begin
  select u.email_confirmed_at into v_confirmed_at
  from auth.users u where u.id = new.id;
  if v_confirmed_at is not null
     and exists (select 1 from public.admin_allowlist a where a.user_id = new.id) then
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

create or replace function public.sync_profile_on_email_confirmation()
returns trigger
language plpgsql
security definer
set search_path = 'public', 'auth', 'pg_catalog'
as $fn$
declare
  v_role text := 'customer';
begin
  if new.email_confirmed_at is not null
     and exists (select 1 from public.admin_allowlist a where a.user_id = new.id) then
    v_role := 'admin';
  end if;
  if new.email_confirmed_at is distinct from old.email_confirmed_at
     or new.email is distinct from old.email then
    update public.profiles set email = new.email, role = v_role, updated_at = now()
    where id = new.id;
  end if;
  return new;
end;
$fn$;

create or replace function public.transition_order_status(p_order_id uuid, p_new_status text, p_admin_id uuid)
returns boolean
language plpgsql
security definer
set search_path = 'public', 'auth', 'pg_catalog'
as $fn$
declare
  v_current_status text;
  v_allowed boolean := false;
begin
  if not public.is_admin() then
    raise exception 'Only admins can change order status';
  end if;
  if p_admin_id is distinct from auth.uid() then
    raise exception 'Admin ID must match authenticated user';
  end if;
  if not exists (
    select 1 from public.admin_allowlist a
    join auth.users u on u.id = a.user_id
    where a.user_id = p_admin_id and u.email_confirmed_at is not null
  ) then
    raise exception 'Only allowlisted admins can change order status';
  end if;
  select status into v_current_status from public.orders where id = p_order_id;
  if not found then raise exception 'Order not found'; end if;
  v_allowed := (
    (v_current_status = 'PENDING' and p_new_status in ('CONFIRMED', 'CANCELLED')) or
    (v_current_status = 'CONFIRMED' and p_new_status in ('PROCESSING', 'CANCELLED')) or
    (v_current_status = 'PROCESSING' and p_new_status in ('OUT_FOR_DELIVERY', 'CANCELLED')) or
    (v_current_status = 'OUT_FOR_DELIVERY' and p_new_status in ('DELIVERED')) or
    (v_current_status = 'DELIVERED' and p_new_status in ('RETURNED'))
  );
  if not v_allowed then
    raise exception 'Invalid status transition from % to %', v_current_status, p_new_status;
  end if;
  update public.orders
     set status = p_new_status,
         updated_at = now(),
         timeline = coalesce(timeline, '[]'::jsonb) || jsonb_build_array(
           jsonb_build_object('label', 'STATUS_CHANGED', 'time', now()::text,
                              'note', v_current_status || ' → ' || p_new_status)
         )
   where id = p_order_id;
  return true;
end;
$fn$;

-- Existing profiles are reconciled against UUID membership, never their mutable role.
update public.profiles p
   set role = case
     when u.email_confirmed_at is not null
      and exists (select 1 from public.admin_allowlist a where a.user_id = u.id)
     then 'admin' else 'customer' end,
       updated_at = now()
  from auth.users u
 where u.id = p.id
   and p.role is distinct from case
     when u.email_confirmed_at is not null
      and exists (select 1 from public.admin_allowlist a where a.user_id = u.id)
     then 'admin' else 'customer' end;

-- Keep the email predicate private for migration compatibility only; authorization
-- decisions now use admin_allowlist.user_id.
revoke all on function public.is_admin_email(text) from public, anon, authenticated;
grant execute on function public.is_admin_email(text) to service_role;


-- Administrator access requires a verified email AND an AAL2 session. TOTP is
-- supported by Supabase Auth; the client must complete the challenge before admin RPCs
-- and RLS policies grant privileged access.
create or replace function public.is_admin_account()
returns boolean
language sql
stable
security definer
set search_path = 'public', 'auth', 'pg_catalog'
as $fn$
  select exists (
    select 1 from auth.users u
    join public.admin_allowlist a on a.user_id = u.id
    where u.id = auth.uid() and u.email_confirmed_at is not null
  )
$fn$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = 'public', 'auth', 'pg_catalog'
as $fn$
  select coalesce(auth.jwt()->>'aal' = 'aal2', false)
     and public.is_admin_account()
$fn$;

revoke all on function public.is_admin_account() from public, anon;
grant execute on function public.is_admin_account() to authenticated, service_role;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;


-- Email addresses are used only as one-time invitations for known owners who have
-- not created an Auth account yet. Once a verified address claims an invitation,
-- authorization is UUID-only through admin_allowlist.
create table if not exists public.admin_invites (
  email text primary key check (email = lower(email)),
  created_at timestamptz not null default now(),
  claimed_by uuid unique references auth.users(id) on delete set null,
  claimed_at timestamptz
);
revoke all on table public.admin_invites from public, anon, authenticated;
grant all on table public.admin_invites to service_role;

insert into public.admin_invites (email)
values
  ('icrmahin@gmail.com'),
  ('hibbullah82026@gmail.com'),
  ('hibbullah2027@gmail.com')
on conflict (email) do nothing;

create or replace function public.claim_admin_invite(p_user_id uuid, p_email text)
returns boolean
language plpgsql
security definer
set search_path = 'public', 'auth', 'pg_catalog'
as $fn$
declare
  v_claimed boolean := false;
begin
  if p_user_id is null or p_email is null then
    return false;
  end if;
  update public.admin_invites
     set claimed_by = p_user_id,
         claimed_at = now()
   where email = lower(p_email)
     and (claimed_by is null or claimed_by = p_user_id);
  v_claimed := found;
  if v_claimed then
    insert into public.admin_allowlist (user_id)
    values (p_user_id)
    on conflict (user_id) do nothing;
  end if;
  return v_claimed;
end;
$fn$;
revoke all on function public.claim_admin_invite(uuid, text) from public, anon, authenticated;
grant execute on function public.claim_admin_invite(uuid, text) to service_role;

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
  if new.email_confirmed_at is not null then
    perform public.claim_admin_invite(new.id, new.email);
  end if;
  if new.email_confirmed_at is not null
     and exists (select 1 from public.admin_allowlist a where a.user_id = new.id) then
    v_role := 'admin';
  end if;
  v_phone := nullif(coalesce(new.raw_user_meta_data->>'phone', ''), '');
  insert into public.profiles (id, name, email, phone, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
          new.email, v_phone, v_role)
  on conflict (id) do update set
    email = excluded.email,
    role = excluded.role,
    name = coalesce(public.profiles.name, excluded.name),
    phone = coalesce(public.profiles.phone, excluded.phone),
    updated_at = now();
  return new;
end;
$fn$;

create or replace function public.sync_profile_on_email_confirmation()
returns trigger
language plpgsql
security definer
set search_path = 'public', 'auth', 'pg_catalog'
as $fn$
declare
  v_role text := 'customer';
begin
  if new.email_confirmed_at is not null then
    perform public.claim_admin_invite(new.id, new.email);
  end if;
  if new.email_confirmed_at is not null
     and exists (select 1 from public.admin_allowlist a where a.user_id = new.id) then
    v_role := 'admin';
  end if;
  if new.email_confirmed_at is distinct from old.email_confirmed_at
     or new.email is distinct from old.email then
    update public.profiles set email = new.email, role = v_role, updated_at = now()
    where id = new.id;
  end if;
  return new;
end;
$fn$;


-- Close legacy policies that still trusted the Postgres role claim instead of the
-- verified AAL2 administrator predicate.
drop policy if exists "Admins can view all delivery cycle items" on public.delivery_cycle_items;
create policy "Admins can view all delivery cycle items"
  on public.delivery_cycle_items for select
  using (public.is_admin());

drop policy if exists "Admins can delete audit entries" on public.audit_entries;
create policy "Admins can delete audit entries"
  on public.audit_entries for delete
  using (public.is_admin());

-- The original SECURITY DEFINER RPC was executable by anon and authenticated and
-- deleted the entire audit log without checking the caller. Require AAL2 admin access.
create or replace function public.clear_audit_entries()
returns void
language plpgsql
security definer
set search_path = 'public', 'auth', 'pg_catalog'
as $fn$
begin
  if not public.is_admin() then
    raise exception 'Only verified administrators can clear audit entries'
      using errcode = '42501';
  end if;
  delete from public.audit_entries;
end;
$fn$;
revoke all on function public.clear_audit_entries() from public, anon;
grant execute on function public.clear_audit_entries() to authenticated, service_role;


-- Internal trigger functions are not client RPCs. Remove their default PUBLIC EXECUTE
-- grants; Supabase Auth alone may invoke the custom access-token hook.
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.sync_profile_on_email_change() from public, anon, authenticated;
revoke all on function public.enforce_profile_role() from public, anon, authenticated;
revoke all on function public.sync_profile_on_email_confirmation() from public, anon, authenticated;
revoke all on function public.custom_access_token_hook(jsonb) from public, anon, authenticated;
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;


-- Carry forward the order-integrity guarded status transition while replacing email checks with UUID membership.
create or replace function public.transition_order_status(
  p_order_id uuid,
  p_new_status text,
  p_admin_id uuid
)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'auth', 'pg_catalog'
as $$
declare
  v_current_status text;
  v_allowed boolean := false;
  v_line record;
  v_note text := '';
begin
  if not public.is_admin() then
    raise exception 'Only admins can change order status';
  end if;

  if p_admin_id is distinct from auth.uid() then
    raise exception 'Admin ID must match authenticated user';
  end if;

  if not exists (
    select 1
    from auth.users u
    join public.admin_allowlist a on a.user_id = u.id
    where u.id = p_admin_id
      and u.email_confirmed_at is not null
  ) then
    raise exception 'Only allowlisted admins can change order status';
  end if;

  -- Lock before reading status. A concurrent transition waits, then validates
  -- against the newly committed state instead of the stale previous state.
  select status
  into v_current_status
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'Order not found';
  end if;

  v_allowed := (
       (v_current_status = 'PENDING' and p_new_status in ('CONFIRMED', 'CANCELLED'))
    or (v_current_status = 'CONFIRMED' and p_new_status in ('PROCESSING', 'CANCELLED'))
    or (v_current_status = 'PROCESSING' and p_new_status in ('OUT_FOR_DELIVERY', 'CANCELLED'))
    or (v_current_status = 'OUT_FOR_DELIVERY' and p_new_status = 'DELIVERED')
  );
  -- DELIVERED -> RETURNED deliberately absent: it restocked nothing and
  -- double-subtracted profit when a return existed. Returns flow through
  -- return_requests approval instead.

  if not v_allowed then
    raise exception 'Invalid status transition from % to %',
      v_current_status, p_new_status;
  end if;

  update public.orders
  set status = p_new_status,
      updated_at = now(),
      timeline = coalesce(timeline, '[]'::jsonb) ||
        jsonb_build_array(
          jsonb_build_object(
            'label', 'STATUS_CHANGED',
            'time', now()::text,
            'note', v_current_status || ' → ' || p_new_status
          )
        )
  where id = p_order_id;

  if p_new_status = 'CANCELLED' then
    for v_line in
      select id, quantity
      from public.order_items
      where order_id = p_order_id
    loop
      v_note := v_note ||
        public.restock_order_lines(
          p_order_id,
          v_line.id,
          v_line.quantity,
          'order cancelled'
        ) || '; ';
    end loop;

    update public.orders
    set timeline = coalesce(timeline, '[]'::jsonb) ||
      jsonb_build_array(
        jsonb_build_object(
          'label', 'STOCK_RESTOCKED',
          'time', now()::text,
          'note', v_note
        )
      )
    where id = p_order_id;
  end if;

  return true;
end;
$$;

revoke all on function public.transition_order_status(uuid, text, uuid) from public, anon;
grant execute on function public.transition_order_status(uuid, text, uuid) to authenticated, service_role;
