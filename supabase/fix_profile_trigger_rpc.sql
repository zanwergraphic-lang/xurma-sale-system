begin;

create extension if not exists pgcrypto;

create or replace function public.prevent_profile_privilege_escalation()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  trusted_server_context boolean := false;
  old_value jsonb;
  new_value jsonb;
  sensitive_key text;
  profile_key text;
  safe_profile_keys text[] := array[
    'id', 'email', 'full_name', 'shop_name', 'business_type',
    'profession_name', 'phone', 'updated_at'
  ];
  sensitive_keys text[] := array[
    'role', 'is_admin', 'is_super_admin', 'subscription_plan',
    'plan_type', 'subscription_status', 'subscription_blocked',
    'expires_at', 'enabled_modules', 'allowed_modules'
  ];
begin
  trusted_server_context :=
    current_user in ('postgres', 'supabase_admin')
    and coalesce(current_setting('app.bypass_profile_guard', true), '') = 'true';

  if trusted_server_context then
    return new;
  end if;

  old_value := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
  new_value := to_jsonb(new);

  if tg_op = 'INSERT' then
    if (new_value ->> 'role') is distinct from 'owner'
       and (new_value ->> 'role') is not null then
      raise exception 'Access denied: cannot insert privileged profile fields';
    end if;

    if coalesce((new_value ->> 'is_admin')::boolean, false)
       or coalesce((new_value ->> 'is_super_admin')::boolean, false)
       or coalesce((new_value ->> 'subscription_blocked')::boolean, false) then
      raise exception 'Access denied: cannot insert privileged profile fields';
    end if;

    if coalesce(new_value ->> 'subscription_plan', 'free') <> 'free' then
      raise exception 'Access denied: cannot insert privileged profile fields';
    end if;

    foreach sensitive_key in array sensitive_keys
    loop
      if sensitive_key in ('expires_at', 'enabled_modules', 'allowed_modules')
         and new_value ? sensitive_key
         and new_value -> sensitive_key is not null
         and new_value -> sensitive_key <> 'null'::jsonb then
        raise exception 'Access denied: cannot insert privileged profile fields';
      end if;
    end loop;

    return new;
  end if;

  foreach sensitive_key in array sensitive_keys
  loop
    if old_value ? sensitive_key
       and new_value ? sensitive_key
       and (old_value -> sensitive_key) is distinct from (new_value -> sensitive_key)
    then
      raise exception 'Access denied: cannot change privileged profile fields';
    end if;
  end loop;

  for profile_key in select jsonb_object_keys(new_value)
  loop
    if (old_value -> profile_key) is distinct from (new_value -> profile_key)
       and not (profile_key = any(safe_profile_keys))
    then
      raise exception 'Access denied: only safe profile fields may be updated';
    end if;
  end loop;

  return new;
end;
$$;

drop trigger if exists prevent_profile_privilege_escalation on public.profiles;
create trigger prevent_profile_privilege_escalation
  before insert or update on public.profiles
  for each row
  execute function public.prevent_profile_privilege_escalation();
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

  -- An auth account mapped in staff_members is not an owner/super-admin,
  -- regardless of its profile role or stale metadata.
  if exists (
    select 1
    from public.staff_members s
    where s.auth_user_id = v_actor
  ) then
    raise exception 'Only the shop owner may create or update staff accounts';
  end if;

  -- A non-staff authenticated account is automatically registered as an owner.
  if not exists (
    select 1
    from public.profiles p
    where p.id = v_actor
  ) then
    insert into public.profiles (
      id,
      email,
      role,
      is_admin,
      is_super_admin,
      subscription_plan,
      subscription_blocked,
      created_at,
      updated_at
    )
    select
      u.id,
      u.email,
      'owner',
      false,
      false,
      'free',
      false,
      coalesce(u.created_at, now()),
      now()
    from auth.users u
    where u.id = v_actor
    on conflict (id) do nothing;
  else
    update public.profiles p
    set role =
      case
        when coalesce((select u.raw_app_meta_data->>'role' from auth.users u where u.id = v_actor), '') = 'super_admin'
          or coalesce((select u.raw_user_meta_data->>'role' from auth.users u where u.id = v_actor), '') = 'super_admin'
          then 'super_admin'
        else 'owner'
      end,
        is_super_admin =
      case
        when coalesce((select u.raw_app_meta_data->>'role' from auth.users u where u.id = v_actor), '') = 'super_admin'
          or coalesce((select u.raw_user_meta_data->>'role' from auth.users u where u.id = v_actor), '') = 'super_admin'
          then true
        else false
      end,
        updated_at = now()
    where p.id = v_actor
      and p.role = 'staff';
  end if;

  select
    coalesce(p.role, 'owner'),
    coalesce(p.is_admin, false),
    coalesce(p.is_super_admin, false)
  into v_profile_role, v_profile_is_admin, v_profile_is_super_admin
  from public.profiles p
  where p.id = v_actor;

  if v_profile_role = 'super_admin'
     or v_profile_is_admin
     or v_profile_is_super_admin
  then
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

  perform set_config('app.bypass_profile_guard', 'true', true);

  if to_regclass('public.profiles') is not null then
    insert into public.profiles (
      id,
      email,
      role,
      is_admin,
      is_super_admin,
      subscription_plan,
      subscription_blocked
    ) values (
      v_auth_user_id,
      v_auth_email,
      'staff',
      false,
      false,
      'free',
      false
    )
    on conflict (id) do update
    set email = excluded.email,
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

revoke execute on function public.create_or_update_staff_account(text, text, jsonb, uuid) from public, anon;
grant execute on function public.create_or_update_staff_account(text, text, jsonb, uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
