begin;

create extension if not exists pgcrypto;

create table if not exists public.owner_security_controls (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  action_pin_hash text not null,
  action_pin_salt text not null,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.owner_security_controls enable row level security;
alter table public.owner_security_controls force row level security;

drop policy if exists owner_security_controls_owner_only on public.owner_security_controls;
create policy owner_security_controls_owner_only
  on public.owner_security_controls
  for all
  to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

revoke all on public.owner_security_controls from public, anon;
grant select on public.owner_security_controls to authenticated;

drop function if exists public.set_action_pin(text);
create or replace function public.set_action_pin(candidate_pin text)
returns boolean
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_actor uuid := auth.uid();
  v_salt text;
begin
  if v_actor is null then
    raise exception 'Authentication is required';
  end if;
  if exists (
    select 1
    from public.staff_members s
    where s.auth_user_id = v_actor
  ) then
    raise exception 'Only the shop owner may set the Master Delete Password';
  end if;
  if candidate_pin is null or length(btrim(candidate_pin)) < 6 then
    raise exception 'Action PIN must contain at least 6 characters';
  end if;

  v_salt := gen_salt('bf', 12);
  insert into public.owner_security_controls (
    owner_id, action_pin_hash, action_pin_salt, failed_attempts, locked_until, updated_at
  ) values (
    v_actor, crypt(candidate_pin, v_salt), v_salt, 0, null, now()
  )
  on conflict (owner_id) do update
  set action_pin_hash = excluded.action_pin_hash,
      action_pin_salt = excluded.action_pin_salt,
      failed_attempts = 0,
      locked_until = null,
      updated_at = now();

  return true;
end;
$$;

drop function if exists public.clear_action_pin();
create or replace function public.clear_action_pin()
returns boolean
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null then
    raise exception 'Authentication is required';
  end if;
  if exists (
    select 1
    from public.staff_members s
    where s.auth_user_id = v_actor
  ) then
    raise exception 'Only the shop owner may clear the Master Delete Password';
  end if;

  delete from public.owner_security_controls
  where owner_id = v_actor;

  return true;
end;
$$;

drop function if exists public.verify_action_pin(text);
create or replace function public.verify_action_pin(candidate_pin text)
returns boolean
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_actor uuid := auth.uid();
  v_control public.owner_security_controls%rowtype;
  v_valid boolean;
begin
  if v_actor is null then
    raise exception 'Authentication is required';
  end if;
  if exists (
    select 1
    from public.staff_members s
    where s.auth_user_id = v_actor
  ) then
    raise exception 'Only the shop owner may verify the Master Delete Password';
  end if;

  select *
  into v_control
  from public.owner_security_controls
  where owner_id = v_actor
  for update;

  if v_control.owner_id is null then
    return false;
  end if;
  if v_control.locked_until is not null and v_control.locked_until > now() then
    return false;
  end if;

  v_valid := crypt(coalesce(candidate_pin, ''), v_control.action_pin_salt) = v_control.action_pin_hash;
  if v_valid then
    update public.owner_security_controls
    set failed_attempts = 0, locked_until = null, updated_at = now()
    where owner_id = v_actor;
    return true;
  end if;

  update public.owner_security_controls
  set failed_attempts = failed_attempts + 1,
      locked_until = case
        when failed_attempts + 1 >= 5 then now() + interval '15 minutes'
        else locked_until
      end,
      updated_at = now()
  where owner_id = v_actor;

  return false;
end;
$$;

revoke execute on function public.set_action_pin(text) from public, anon;
grant execute on function public.set_action_pin(text) to authenticated;
revoke execute on function public.clear_action_pin() from public, anon;
grant execute on function public.clear_action_pin() to authenticated;
revoke execute on function public.verify_action_pin(text) from public, anon;
grant execute on function public.verify_action_pin(text) to authenticated;

create table if not exists public.staff_members (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  auth_user_id uuid references auth.users(id) on delete cascade,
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
  add column if not exists auth_user_id uuid references auth.users(id) on delete cascade,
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

create table if not exists public.store_data (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  store_id text not null default 'default',
  payload jsonb not null default '{}'::jsonb,
  revision bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, store_id)
);

alter table public.store_data enable row level security;
alter table public.store_data force row level security;

drop policy if exists store_data_owner_or_active_staff on public.store_data;
create policy store_data_owner_or_active_staff
  on public.store_data
  for all
  to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1
      from public.staff_members s
      where s.auth_user_id = auth.uid()
        and s.active = true
        and s.owner_id = public.store_data.user_id
    )
  )
  with check (
    user_id = auth.uid()
    or exists (
      select 1
      from public.staff_members s
      where s.auth_user_id = auth.uid()
        and s.active = true
        and s.owner_id = public.store_data.user_id
    )
  );

-- Trusted server-only profile updates from staff RPCs.
create or replace function public.prevent_profile_privilege_escalation()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  old_value jsonb := '{}'::jsonb;
  new_value jsonb := to_jsonb(new);
  sensitive_key text;
begin
  if coalesce(current_setting('app.bypass_profile_guard', true), '') = 'true' then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    old_value := to_jsonb(old);
  else
    if coalesce(new_value->>'role','owner') <> 'owner'
       or coalesce((new_value->>'is_admin')::boolean,false)
       or coalesce((new_value->>'is_super_admin')::boolean,false)
       or coalesce((new_value->>'subscription_blocked')::boolean,false)
       or coalesce(new_value->>'subscription_plan','free') <> 'free' then
      raise exception 'Access denied: cannot insert privileged profile fields';
    end if;
    return new;
  end if;
  foreach sensitive_key in array array[
    'role','is_admin','is_super_admin','subscription_plan',
    'subscription_blocked','enabled_modules','allowed_modules','expires_at'
  ] loop
    if (old_value->sensitive_key) is distinct from (new_value->sensitive_key)
       and ((old_value ? sensitive_key) or (new_value ? sensitive_key)) then
      raise exception 'Access denied: cannot change privileged profile fields';
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists prevent_profile_privilege_escalation on public.profiles;
create trigger prevent_profile_privilege_escalation
  before insert or update on public.profiles
  for each row execute function public.prevent_profile_privilege_escalation();

-- GoTrue compatibility: never leave string token columns NULL for staff users.
update auth.users u
set confirmation_token = '',
    recovery_token = '',
    email_change_token_new = '',
    email_change = ''
where u.id in (
  select s.auth_user_id
  from public.staff_members s
  where s.auth_user_id is not null
);

drop function if exists public.create_or_update_staff_account(text, text, jsonb, uuid);
drop function if exists public.create_or_update_staff_account(text, text, jsonb, text);

create or replace function public.create_or_update_staff_account(
  p_staff_name text,
  p_password text,
  p_permissions jsonb default '{}'::jsonb,
  p_staff_id text default null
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
  v_legacy_id text := nullif(btrim(coalesce(p_staff_id, '')), '');
  v_staff_id uuid;
  v_auth_user_id uuid;
  v_auth_email text;
  v_pin_salt text;
  v_existing public.staff_members%rowtype;
begin
  if v_actor is null then
    raise exception 'Authentication is required';
  end if;
  if exists (
    select 1
    from public.staff_members s
    where s.auth_user_id = v_actor
  ) then
    raise exception 'Only the shop owner may manage staff accounts';
  end if;

  perform set_config('app.bypass_profile_guard', 'true', true);
  insert into public.profiles (id, email, role)
  select u.id, u.email, 'owner'
  from auth.users u
  where u.id = v_actor
  on conflict (id) do nothing;

  if v_name = '' then
    raise exception 'Staff name is required';
  end if;
  if v_password = '' and v_legacy_id is null then
    raise exception 'Password / PIN is required';
  end if;
  if v_password <> '' and length(v_password) < 4 then
    raise exception 'Password / PIN must contain at least 4 characters';
  end if;

  if v_legacy_id is not null then
    select s.*
    into v_existing
    from public.staff_members s
    where s.owner_id = v_owner
      and (s.id::text = v_legacy_id or lower(btrim(s.display_name)) = lower(v_name))
    limit 1;

    if v_existing.id is not null then
      v_staff_id := v_existing.id;
      v_auth_user_id := v_existing.auth_user_id;
    else
      v_staff_id := (
        substr(md5(v_owner::text || ':' || v_legacy_id), 1, 8) || '-' ||
        substr(md5(v_owner::text || ':' || v_legacy_id), 9, 4) || '-' ||
        substr(md5(v_owner::text || ':' || v_legacy_id), 13, 4) || '-' ||
        substr(md5(v_owner::text || ':' || v_legacy_id), 17, 4) || '-' ||
        substr(md5(v_owner::text || ':' || v_legacy_id), 21, 12)
      )::uuid;
    end if;
  else
    v_staff_id := gen_random_uuid();
  end if;

  v_auth_email := coalesce(
    (select u.email from auth.users u where u.id = v_auth_user_id),
    'staff-' || md5(v_owner::text || ':' || lower(v_name)) || '@staff.xurma-sale.local'
  );

  if v_auth_user_id is null then
    select u.id
    into v_auth_user_id
    from auth.users u
    where lower(u.email) = lower(v_auth_email)
    limit 1;
  end if;

  if v_auth_user_id is null then
    v_auth_user_id := gen_random_uuid();
    insert into auth.users (
      id, aud, role, email, encrypted_password, email_confirmed_at,
      confirmation_sent_at, confirmation_token, recovery_token,
      email_change_token_new, email_change,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at
    ) values (
      v_auth_user_id, 'authenticated', 'authenticated', v_auth_email,
      crypt(v_password, gen_salt('bf')), now(), now(),
      '', '', '', '',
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
      now(), now()
    );

    insert into auth.identities (
      id, user_id, identity_data, provider, provider_id,
      last_sign_in_at, created_at, updated_at
    ) values (
      gen_random_uuid(), v_auth_user_id,
      jsonb_build_object(
        'sub', v_auth_user_id::text,
        'email', v_auth_email,
        'email_verified', true,
        'phone_verified', false
      ),
      'email', v_auth_user_id::text, null, now(), now()
    ) on conflict do nothing;
  else
    update auth.users
    set email = v_auth_email,
        encrypted_password = case
          when v_password <> '' then crypt(v_password, gen_salt('bf'))
          else encrypted_password
        end,
        email_confirmed_at = coalesce(email_confirmed_at, now()),
        confirmation_sent_at = coalesce(confirmation_sent_at, now()),
        confirmation_token = '',
        recovery_token = '',
        email_change_token_new = '',
        email_change = '',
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
  end if;

  v_pin_salt := gen_salt('bf', 12);

  insert into public.staff_members (
    id, owner_id, auth_user_id, display_name, active, permissions,
    pin_hash, pin_salt, failed_attempts, locked_until, created_at, updated_at
  ) values (
    v_staff_id, v_owner, v_auth_user_id, v_name, true, v_permissions,
    case when v_password <> '' then crypt(v_password, v_pin_salt) else null end,
    case when v_password <> '' then v_pin_salt else v_existing.pin_salt end,
    0, null, coalesce(v_existing.created_at, now()), now()
  )
  on conflict (id) do update
  set owner_id = v_owner,
      auth_user_id = v_auth_user_id,
      display_name = v_name,
      active = true,
      permissions = v_permissions,
      pin_hash = case
        when v_password <> '' then crypt(v_password, v_pin_salt)
        else public.staff_members.pin_hash
      end,
      pin_salt = case
        when v_password <> '' then v_pin_salt
        else public.staff_members.pin_salt
      end,
      failed_attempts = 0,
      locked_until = null,
      updated_at = now();

  insert into public.profiles (
    id, email, role, is_admin, is_super_admin,
    subscription_plan, subscription_blocked
  ) values (
    v_auth_user_id, v_auth_email, 'staff',
    false, false, 'free', false
  )
  on conflict (id) do update
  set email = excluded.email,
      role = 'staff',
      is_admin = false,
      is_super_admin = false,
      updated_at = now();

  return jsonb_build_object(
    'staff_id', v_staff_id,
    'owner_id', v_owner,
    'auth_user_id', v_auth_user_id,
    'auth_email', v_auth_email,
    'name', v_name,
    'active', true,
    'permissions', v_permissions
  );
end;
$$;

drop function if exists public.authenticate_staff_account(text, text);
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
  where lower(btrim(s.display_name)) = lower(v_name)
  order by s.updated_at desc
  limit 1;

  if v_staff.id is null then
    raise exception 'کارمەند نەدۆزرایەوە';
  end if;
  if not v_staff.active then
    raise exception 'ئەژماری کارمەند ناچالاککراوە';
  end if;
  if v_staff.pin_hash is null or v_staff.pin_salt is null then
    raise exception 'وشەی نهێنی کارمەند دانەنراوە';
  end if;
  if v_staff.locked_until is not null and v_staff.locked_until > now() then
    raise exception 'ئەژماری کارمەند بۆ ماوەیەکی کاتی قفڵکراوە';
  end if;
  if crypt(v_password, v_staff.pin_salt) <> v_staff.pin_hash then
    update public.staff_members
    set failed_attempts = failed_attempts + 1,
        locked_until = case
          when failed_attempts + 1 >= 5 then now() + interval '15 minutes'
          else locked_until
        end,
        updated_at = now()
    where id = v_staff.id;
    raise exception 'ناوی کارمەند یان PIN هەڵەیە';
  end if;

  select u.email
  into v_auth_email
  from auth.users u
  where u.id = v_staff.auth_user_id
    and (u.banned_until is null or u.banned_until <= now());

  if v_auth_email is null then
    raise exception 'ئەژماری GoTrue ـی کارمەند بەردەست نییە';
  end if;

  update public.staff_members
  set failed_attempts = 0,
      locked_until = null,
      updated_at = now()
  where id = v_staff.id;

  return jsonb_build_object(
    'ok', true,
    'staff_id', v_staff.id,
    'owner_id', v_staff.owner_id,
    'auth_user_id', v_staff.auth_user_id,
    'email', v_auth_email,
    'auth_email', v_auth_email,
    'name', v_staff.display_name,
    'active', true,
    'permissions', v_staff.permissions
  );
end;
$$;

revoke execute on function public.create_or_update_staff_account(text,text,jsonb,text) from public, anon;
grant execute on function public.create_or_update_staff_account(text,text,jsonb,text) to authenticated;
revoke execute on function public.authenticate_staff_account(text,text) from public, anon;
grant execute on function public.authenticate_staff_account(text,text) to anon, authenticated;

drop function if exists public.set_staff_account_active(uuid, boolean);
drop function if exists public.set_staff_account_active(text, boolean);
create or replace function public.set_staff_account_active(p_staff_id text, p_active boolean)
returns boolean
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_actor uuid := auth.uid();
  v_staff public.staff_members%rowtype;
  v_legacy jsonb;
  v_name text;
  v_permissions jsonb;
  v_legacy_id uuid;
begin
  if v_actor is null then
    raise exception 'Authentication is required';
  end if;
  if exists (
    select 1 from public.staff_members s
    where s.auth_user_id = v_actor
  ) then
    raise exception 'Only the shop owner may change staff account status';
  end if;

  perform set_config('app.bypass_profile_guard', 'true', true);
  insert into public.profiles (id, email, role)
  select u.id, u.email, 'owner'
  from auth.users u
  where u.id = v_actor
  on conflict (id) do nothing;

  select s.*
  into v_staff
  from public.staff_members s
  where s.owner_id = v_actor
    and (s.id::text = p_staff_id or lower(btrim(s.display_name)) = lower(btrim(p_staff_id)))
  limit 1;

  if v_staff.id is null then
    select value
    into v_legacy
    from public.store_data sd
    cross join lateral jsonb_array_elements(
      coalesce(sd.payload->'settings'->'xurmaSale'->'staffUsers', '[]'::jsonb)
    ) value
    where sd.user_id = v_actor
      and (value->>'id' = p_staff_id or lower(btrim(value->>'name')) = lower(btrim(p_staff_id)))
    limit 1;
    if v_legacy is null then
      raise exception 'Staff account not found';
    end if;
    v_name := btrim(coalesce(v_legacy->>'name', ''));
    v_permissions := coalesce(v_legacy->'permissions', '{}'::jsonb);
    v_legacy_id := (
      substr(md5(v_actor::text || ':' || coalesce(v_legacy->>'id', p_staff_id)), 1, 8) || '-' ||
      substr(md5(v_actor::text || ':' || coalesce(v_legacy->>'id', p_staff_id)), 9, 4) || '-' ||
      substr(md5(v_actor::text || ':' || coalesce(v_legacy->>'id', p_staff_id)), 13, 4) || '-' ||
      substr(md5(v_actor::text || ':' || coalesce(v_legacy->>'id', p_staff_id)), 17, 4) || '-' ||
      substr(md5(v_actor::text || ':' || coalesce(v_legacy->>'id', p_staff_id)), 21, 12)
    )::uuid;
    insert into public.staff_members (
      id, owner_id, display_name, active, permissions, created_at, updated_at
    ) values (
      v_legacy_id, v_actor, v_name, coalesce(p_active, false), v_permissions, now(), now()
    )
    on conflict (id) do update
    set active = excluded.active,
        permissions = excluded.permissions,
        display_name = excluded.display_name,
        updated_at = now()
    returning * into v_staff;
  end if;

  update public.staff_members
  set active = coalesce(p_active, false),
      permissions = case
        when coalesce(p_active, false) then permissions
        else '{}'::jsonb
      end,
      updated_at = now()
  where id = v_staff.id;

  update auth.users
  set banned_until = case
        when coalesce(p_active, false) then null
        else now() + interval '100 years'
      end,
      updated_at = now()
  where id = v_staff.auth_user_id;

  update public.store_data sd
  set payload = jsonb_set(
    coalesce(sd.payload, '{}'::jsonb),
    '{settings,xurmaSale,staffUsers}',
    coalesce((
      select jsonb_agg(
        case
          when value->>'id' = p_staff_id
            or lower(btrim(value->>'name')) = lower(btrim(p_staff_id))
          then value
            || jsonb_build_object(
              'active', coalesce(p_active, false),
              'permissions', case
                when coalesce(p_active, false) then coalesce(value->'permissions', '{}'::jsonb)
                else '{}'::jsonb
              end,
              'updatedAt', now()
            )
          else value
        end
      )
      from jsonb_array_elements(
        coalesce(sd.payload->'settings'->'xurmaSale'->'staffUsers', '[]'::jsonb)
      ) value
    ), '[]'::jsonb)
  ),
  updated_at = now()
  where sd.user_id = v_actor;

  return true;
end;
$$;

drop function if exists public.delete_staff_member(uuid);
drop function if exists public.delete_staff_member(text);
create or replace function public.delete_staff_member(p_staff_id text)
returns boolean
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_actor uuid := auth.uid();
  v_staff public.staff_members%rowtype;
  v_legacy jsonb;
  v_legacy_id uuid;
begin
  if v_actor is null then
    raise exception 'Authentication is required';
  end if;
  if exists (
    select 1 from public.staff_members s
    where s.auth_user_id = v_actor
  ) then
    raise exception 'Only the shop owner may delete staff accounts';
  end if;

  perform set_config('app.bypass_profile_guard', 'true', true);
  insert into public.profiles (id, email, role)
  select u.id, u.email, 'owner'
  from auth.users u
  where u.id = v_actor
  on conflict (id) do nothing;

  select s.*
  into v_staff
  from public.staff_members s
  where s.owner_id = v_actor
    and (s.id::text = p_staff_id or lower(btrim(s.display_name)) = lower(btrim(p_staff_id)))
  limit 1;

  if v_staff.id is null then
    select value
    into v_legacy
    from public.store_data sd
    cross join lateral jsonb_array_elements(
      coalesce(sd.payload->'settings'->'xurmaSale'->'staffUsers', '[]'::jsonb)
    ) value
    where sd.user_id = v_actor
      and (value->>'id' = p_staff_id or lower(btrim(value->>'name')) = lower(btrim(p_staff_id)))
    limit 1;
    if v_legacy is null then
      raise exception 'Staff account not found';
    end if;
    v_legacy_id := (
      substr(md5(v_actor::text || ':' || coalesce(v_legacy->>'id', p_staff_id)), 1, 8) || '-' ||
      substr(md5(v_actor::text || ':' || coalesce(v_legacy->>'id', p_staff_id)), 9, 4) || '-' ||
      substr(md5(v_actor::text || ':' || coalesce(v_legacy->>'id', p_staff_id)), 13, 4) || '-' ||
      substr(md5(v_actor::text || ':' || coalesce(v_legacy->>'id', p_staff_id)), 17, 4) || '-' ||
      substr(md5(v_actor::text || ':' || coalesce(v_legacy->>'id', p_staff_id)), 21, 12)
    )::uuid;
  end if;

  if v_staff.auth_user_id is not null then
    delete from public.profiles where id = v_staff.auth_user_id;
    delete from auth.users where id = v_staff.auth_user_id;
  end if;
  delete from public.staff_members
  where id = coalesce(v_staff.id, v_legacy_id);

  update public.store_data sd
  set payload = jsonb_set(
    coalesce(sd.payload, '{}'::jsonb),
    '{settings,xurmaSale,staffUsers}',
    coalesce((
      select jsonb_agg(value)
      from jsonb_array_elements(
        coalesce(sd.payload->'settings'->'xurmaSale'->'staffUsers', '[]'::jsonb)
      ) value
      where value->>'id' <> coalesce(v_legacy->>'id', p_staff_id)
    ), '[]'::jsonb)
  ),
  updated_at = now()
  where sd.user_id = v_actor;

  return true;
end;
$$;

revoke execute on function public.set_staff_account_active(text, boolean) from public, anon;
grant execute on function public.set_staff_account_active(text, boolean) to authenticated;
revoke execute on function public.delete_staff_member(text) from public, anon;
grant execute on function public.delete_staff_member(text) to authenticated;

drop function if exists public.verify_staff_switch(uuid, text, text);
create or replace function public.verify_staff_switch(
  p_owner_id uuid,
  p_staff_name text,
  p_password text
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_actor uuid := auth.uid();
  v_owner uuid := p_owner_id;
  v_name text := btrim(coalesce(p_staff_name, ''));
  v_password text := coalesce(p_password, '');
  v_staff public.staff_members%rowtype;
begin
  if v_actor is null then
    return jsonb_build_object('ok', false, 'error', 'تۆکۆتەوەی هەژمار پێویستە.');
  end if;
  if v_owner is null or v_owner <> v_actor then
    return jsonb_build_object('ok', false, 'error', 'تەنها خاوەن فرۆشگا دەتوانێت کارمەند بگۆڕێت.');
  end if;
  if exists (
    select 1 from public.staff_members s
    where s.auth_user_id = v_actor
  ) then
    return jsonb_build_object('ok', false, 'error', 'تەنها خاوەن فرۆشگا دەتوانێت کارمەند بگۆڕێت.');
  end if;
  if v_name = '' or v_password = '' then
    return jsonb_build_object('ok', false, 'error', 'ناوی کارمەند و PIN پێویستن.');
  end if;

  select *
  into v_staff
  from public.staff_members s
  where s.owner_id = v_owner
    and s.active = true
    and lower(btrim(s.display_name)) = lower(v_name)
  order by s.updated_at desc
  limit 1;

  if v_staff.id is null then
    return jsonb_build_object('ok', false, 'error', 'کارمەند نەدۆزرایەوە یان ناچالاکە.');
  end if;
  if v_staff.locked_until is not null and v_staff.locked_until > now() then
    return jsonb_build_object('ok', false, 'error', 'ئەژماری کارمەند قفڵکراوە.');
  end if;
  if v_staff.pin_hash is null or v_staff.pin_salt is null
     or crypt(v_password, v_staff.pin_salt) <> v_staff.pin_hash then
    update public.staff_members
    set failed_attempts = failed_attempts + 1,
        locked_until = case
          when failed_attempts + 1 >= 5 then now() + interval '15 minutes'
          else locked_until
        end,
        updated_at = now()
    where id = v_staff.id;
    return jsonb_build_object('ok', false, 'error', 'ناوی کارمەند یان PIN هەڵەیە.');
  end if;

  update public.staff_members
  set failed_attempts = 0,
      locked_until = null,
      updated_at = now()
  where id = v_staff.id;

  return jsonb_build_object(
    'ok', true,
    'id', v_staff.id,
    'name', v_staff.display_name,
    'permissions', v_staff.permissions
  );
end;
$$;

revoke execute on function public.verify_staff_switch(uuid, text, text) from public, anon;
grant execute on function public.verify_staff_switch(uuid, text, text) to authenticated;

notify pgrst, 'reload schema';
commit;
