begin;

create extension if not exists pgcrypto;

create table if not exists public.staff_members (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  auth_user_id uuid references auth.users(id) on delete set null,
  display_name text not null,
  active boolean not null default true,
  permissions jsonb not null default '{}'::jsonb,
  pin_hash text,
  pin_salt text,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.staff_members
  add column if not exists auth_user_id uuid references auth.users(id) on delete set null,
  add column if not exists pin_hash text,
  add column if not exists pin_salt text,
  add column if not exists failed_attempts integer not null default 0,
  add column if not exists locked_until timestamptz;

alter table public.staff_members enable row level security;
alter table public.staff_members force row level security;

drop policy if exists staff_members_owner_only on public.staff_members;
create policy staff_members_owner_only
  on public.staff_members
  for all
  to authenticated
  using (owner_id = auth.uid() or auth_user_id = auth.uid())
  with check (owner_id = auth.uid());

revoke all on public.staff_members from public, anon;
grant select on public.staff_members to authenticated;

create or replace function public.create_or_update_staff_account(
  p_staff_name text,
  p_password text,
  p_permissions jsonb default '{}'::jsonb,
  p_staff_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_actor uuid := auth.uid();
  v_owner uuid := auth.uid();
  v_name text := btrim(coalesce(p_staff_name, ''));
  v_password text := coalesce(p_password, '');
  v_permissions jsonb := coalesce(p_permissions, '{}'::jsonb);
  v_staff_id uuid := p_staff_id;
  v_auth_user_id uuid;
  v_auth_email text;
  v_pin_salt text;
  v_existing public.staff_members%rowtype;
  v_profile_role text;
  v_profile_is_admin boolean := false;
  v_profile_is_super_admin boolean := false;
begin
  if v_actor is null then
    raise exception 'Authentication is required';
  end if;

  select
    coalesce(p.role, 'owner'),
    coalesce(p.is_admin, false),
    coalesce(p.is_super_admin, false)
    into v_profile_role, v_profile_is_admin, v_profile_is_super_admin
    from public.profiles p
   where p.id = v_actor;

  if v_profile_role is null then v_profile_role := 'owner'; end if;

  if not exists (
    select 1
    from public.profiles p
   where p.id = v_actor
  ) then
    insert into public.profiles (
      id, email, role, is_admin, is_super_admin, subscription_plan, subscription_blocked
    )
    select u.id, u.email, 'owner', false, false, 'free', false
      from auth.users u
     where u.id = v_actor
    on conflict (id) do nothing;

    select coalesce(p.role, 'owner'),
           coalesce(p.is_admin, false),
           coalesce(p.is_super_admin, false)
      into v_profile_role, v_profile_is_admin, v_profile_is_super_admin
      from public.profiles p
     where p.id = v_actor;

    if v_profile_role is null then v_profile_role := 'owner'; end if;
  end if;

  if exists (
    select 1
    from public.staff_members s
    where s.auth_user_id = v_actor
      and s.active
  ) then
    if not (
      v_profile_role = 'super_admin'
      or v_profile_is_admin
      or v_profile_is_super_admin
    ) then
      raise exception 'Only the shop owner may create or update staff accounts';
    end if;
  end if;

  if not (
    v_profile_role in ('owner', 'super_admin')
    or v_profile_is_admin
    or v_profile_is_super_admin
  ) then
    raise exception 'Only the shop owner may create or update staff accounts';
  end if;

  if v_profile_role = 'super_admin'
     or v_profile_is_admin
     or v_profile_is_super_admin then
    if p_staff_id is not null then
      select s.owner_id
        into v_owner
        from public.staff_members s
       where s.id = p_staff_id;
    end if;
  end if;

  if v_name = '' then
    raise exception 'Staff name is required';
  end if;
  if v_password = '' and v_staff_id is null then
    raise exception 'Password / PIN is required';
  end if;
  if v_password <> '' and length(v_password) < 4 then
    raise exception 'Password / PIN must contain at least 4 characters';
  end if;

  if v_staff_id is not null then
    select *
      into v_existing
      from public.staff_members
     where id = v_staff_id
       and owner_id = v_owner;
  end if;

  if v_existing.id is null then
    select *
      into v_existing
      from public.staff_members
     where owner_id = v_owner
       and lower(display_name) = lower(v_name)
     limit 1;
  end if;

  if v_existing.id is not null then
    v_staff_id := v_existing.id;
    v_auth_user_id := v_existing.auth_user_id;
  else
    v_staff_id := coalesce(v_staff_id, gen_random_uuid());
  end if;

  if exists (
    select 1
    from public.staff_members s
    where s.owner_id <> v_owner
      and s.id <> v_staff_id
      and lower(s.display_name) = lower(v_name)
  ) then
    raise exception 'Staff name is already used by another shop';
  end if;

  v_auth_email := 'staff-' || md5(v_owner::text || ':' || lower(v_name)) || '@staff.xurma-sale.local';

  if v_auth_user_id is null then
    select u.id
      into v_auth_user_id
      from auth.users u
     where lower(u.email) = lower(v_auth_email)
     limit 1;
  end if;

  if v_auth_user_id is null then
    insert into auth.users (
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      confirmation_sent_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at
    ) values (
      gen_random_uuid(),
      'authenticated',
      'authenticated',
      v_auth_email,
      crypt(v_password, gen_salt('bf')),
      now(),
      now(),
      jsonb_build_object(
        'provider', 'email',
        'providers', jsonb_build_array('email'),
        'role', 'staff',
        'owner_id', v_owner::text,
        'staff_id', v_staff_id::text
      ),
      jsonb_build_object(
        'role', 'staff',
        'staff_name', v_name,
        'owner_id', v_owner::text,
        'staff_id', v_staff_id::text
      ),
      now(),
      now()
    )
    returning id into v_auth_user_id;

    insert into auth.identities (
      id,
      user_id,
      identity_data,
      provider,
      provider_id,
      last_sign_in_at,
      created_at,
      updated_at
    ) values (
      gen_random_uuid(),
      v_auth_user_id,
      jsonb_build_object(
        'sub', v_auth_user_id::text,
        'email', v_auth_email,
        'email_verified', true,
        'phone_verified', false
      ),
      'email',
      v_auth_user_id::text,
      null,
      now(),
      now()
    );
  else
    update auth.users
       set email = v_auth_email,
           encrypted_password =
             case
               when v_password <> '' then crypt(v_password, gen_salt('bf'))
               else encrypted_password
             end,
           email_confirmed_at = coalesce(email_confirmed_at, now()),
           confirmation_sent_at = coalesce(confirmation_sent_at, now()),
           raw_app_meta_data = jsonb_build_object(
             'provider', 'email',
             'providers', jsonb_build_array('email'),
             'role', 'staff',
             'owner_id', v_owner::text,
             'staff_id', v_staff_id::text
           ),
           raw_user_meta_data = jsonb_build_object(
             'role', 'staff',
             'staff_name', v_name,
             'owner_id', v_owner::text,
             'staff_id', v_staff_id::text
           ),
           banned_until = null,
           updated_at = now()
     where id = v_auth_user_id;

    update auth.identities
       set identity_data = jsonb_build_object(
             'sub', v_auth_user_id::text,
             'email', v_auth_email,
             'email_verified', true,
             'phone_verified', false
           ),
           provider_id = v_auth_user_id::text,
           updated_at = now()
     where user_id = v_auth_user_id
       and provider = 'email';
  end if;

  v_pin_salt := gen_salt('bf', 12);

  insert into public.staff_members (
    id,
    owner_id,
    auth_user_id,
    display_name,
    active,
    permissions,
    pin_hash,
    pin_salt,
    failed_attempts,
    locked_until,
    created_at,
    updated_at
  ) values (
    v_staff_id,
    v_owner,
    v_auth_user_id,
    v_name,
    true,
    v_permissions,
    case when v_password <> '' then crypt(v_password, v_pin_salt) else null end,
    case when v_password <> '' then v_pin_salt else v_existing.pin_salt end,
    0,
    null,
    coalesce(v_existing.created_at, now()),
    now()
  )
  on conflict (id) do update
  set owner_id = v_owner,
      auth_user_id = v_auth_user_id,
      display_name = v_name,
      active = true,
      permissions = v_permissions,
      pin_hash =
        case
          when v_password <> '' then crypt(v_password, v_pin_salt)
          else public.staff_members.pin_hash
        end,
      pin_salt =
        case
          when v_password <> '' then v_pin_salt
          else public.staff_members.pin_salt
        end,
      failed_attempts = 0,
      locked_until = null,
      updated_at = now()
  where public.staff_members.owner_id = v_owner;

  if to_regclass('public.profiles') is not null then
    insert into public.profiles (
      id,
      email,
      full_name,
      role,
      is_admin,
      is_super_admin,
      subscription_plan,
      subscription_blocked
    ) values (
      v_auth_user_id,
      v_auth_email,
      v_name,
      'staff',
      false,
      false,
      'free',
      false
    )
    on conflict (id) do update
    set email = excluded.email,
        full_name = excluded.full_name,
        role = 'staff',
        is_admin = false,
        is_super_admin = false,
        updated_at = now();
  end if;

  return jsonb_build_object(
    'staff_id', v_staff_id,
    'auth_user_id', v_auth_user_id,
    'auth_email', v_auth_email,
    'name', v_name,
    'active', true,
    'permissions', v_permissions
  );
end;
$$;

create or replace function public.authenticate_staff_account(
  p_staff_name text,
  p_password text
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_name text := btrim(coalesce(p_staff_name, ''));
  v_password text := coalesce(p_password, '');
  v_staff public.staff_members%rowtype;
  v_auth_email text;
begin
  if v_name = '' or v_password = '' then
    raise exception 'Staff name and password / PIN are required';
  end if;

  select *
    into v_staff
    from public.staff_members s
   where s.active
     and lower(s.display_name) = lower(v_name)
   order by s.updated_at desc
   limit 1;

  if v_staff.id is null
     or v_staff.pin_hash is null
     or v_staff.pin_salt is null then
    raise exception 'Invalid staff name or password / PIN';
  end if;

  if v_staff.locked_until is not null
     and v_staff.locked_until > now() then
    raise exception 'Staff account is temporarily locked';
  end if;

  if crypt(v_password, v_staff.pin_salt) <> v_staff.pin_hash then
    update public.staff_members
       set failed_attempts = failed_attempts + 1,
           locked_until =
             case
               when failed_attempts + 1 >= 5
                 then now() + interval '15 minutes'
               else locked_until
             end,
           updated_at = now()
     where id = v_staff.id;

    raise exception 'Invalid staff name or password / PIN';
  end if;

  update public.staff_members
     set failed_attempts = 0,
         locked_until = null,
         updated_at = now()
   where id = v_staff.id;

  select u.email
    into v_auth_email
    from auth.users u
   where u.id = v_staff.auth_user_id
     and u.banned_until is null;

  if v_auth_email is null then
    raise exception 'هەژماری چوونەژوورەوەی کارمەند بەردەست نییە؛ خاوەن کار دەبێت هەژمارەکە نوێ بکاتەوە.';
  end if;

  return jsonb_build_object(
    'staff_id', v_staff.id,
    'auth_user_id', v_staff.auth_user_id,
    'auth_email', v_auth_email,
    'name', v_staff.display_name,
    'active', true,
    'permissions', v_staff.permissions
  );
end;
$$;

create or replace function public.set_staff_account_active(
  p_staff_id uuid,
  p_active boolean
)
returns boolean
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_actor uuid := auth.uid();
  v_owner uuid := auth.uid();
  v_auth_user_id uuid;
  v_profile_role text;
  v_profile_is_admin boolean := false;
  v_profile_is_super_admin boolean := false;
begin
  if v_actor is null then
    raise exception 'Authentication is required';
  end if;

  select
    coalesce(p.role, 'owner'),
    coalesce(p.is_admin, false),
    coalesce(p.is_super_admin, false)
    into v_profile_role, v_profile_is_admin, v_profile_is_super_admin
    from public.profiles p
   where p.id = v_actor;

  if v_profile_role is null then v_profile_role := 'owner'; end if;

  if not exists (
    select 1
    from public.profiles p
   where p.id = v_actor
  ) then
    insert into public.profiles (
      id, email, role, is_admin, is_super_admin, subscription_plan, subscription_blocked
    )
    select u.id, u.email, 'owner', false, false, 'free', false
      from auth.users u
     where u.id = v_actor
    on conflict (id) do nothing;

    select coalesce(p.role, 'owner'),
           coalesce(p.is_admin, false),
           coalesce(p.is_super_admin, false)
      into v_profile_role, v_profile_is_admin, v_profile_is_super_admin
      from public.profiles p
     where p.id = v_actor;

    if v_profile_role is null then v_profile_role := 'owner'; end if;
  end if;

  if exists (
    select 1
    from public.staff_members s
    where s.auth_user_id = v_actor
      and s.active
  ) then
    if not (
      v_profile_role = 'super_admin'
      or v_profile_is_admin
      or v_profile_is_super_admin
    ) then
      raise exception 'Only the shop owner may change staff account status';
    end if;
  end if;

  if not (
    v_profile_role in ('owner', 'super_admin')
    or v_profile_is_admin
    or v_profile_is_super_admin
  ) then
    raise exception 'Only the shop owner may change staff account status';
  end if;

  if v_profile_role = 'super_admin'
     or v_profile_is_admin
     or v_profile_is_super_admin then
    select s.owner_id
      into v_owner
      from public.staff_members s
     where s.id = p_staff_id;
  end if;

  select auth_user_id
    into v_auth_user_id
    from public.staff_members
   where id = p_staff_id
     and owner_id = v_owner;

  if v_auth_user_id is null then
    raise exception 'Staff account not found';
  end if;

  update public.staff_members
     set active = coalesce(p_active, false),
         permissions =
           case
             when coalesce(p_active, false) then permissions
             else '{}'::jsonb
           end,
         updated_at = now()
   where id = p_staff_id
     and owner_id = v_owner;

  update auth.users
     set banned_until =
           case
             when coalesce(p_active, false) then null
             else now() + interval '100 years'
           end,
         updated_at = now()
   where id = v_auth_user_id;

  return true;
end;
$$;

revoke all on function public.create_or_update_staff_account(text, text, jsonb, uuid) from public, anon;
grant execute on function public.create_or_update_staff_account(text, text, jsonb, uuid) to authenticated;

revoke all on function public.authenticate_staff_account(text, text) from public, anon;
grant execute on function public.authenticate_staff_account(text, text) to anon, authenticated;

revoke all on function public.set_staff_account_active(uuid, boolean) from public, anon;
grant execute on function public.set_staff_account_active(uuid, boolean) to authenticated;

notify pgrst, 'reload schema';

commit;
