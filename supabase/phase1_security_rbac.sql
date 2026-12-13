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
alter table public.staff_members enable row level security;
alter table public.staff_members force row level security;

drop policy if exists owner_security_controls_owner_only on public.owner_security_controls;
create policy owner_security_controls_owner_only
  on public.owner_security_controls
  for all
  to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists staff_members_owner_only on public.staff_members;
create policy staff_members_owner_only
  on public.staff_members
  for all
  to authenticated
  using (
    owner_id = auth.uid()
    or auth_user_id = auth.uid()
  )
  with check (owner_id = auth.uid());

revoke all on public.owner_security_controls from public, anon;
revoke all on public.staff_members from public, anon;
grant select on public.owner_security_controls to authenticated;
grant select on public.staff_members to authenticated;

create or replace function public.is_owner()
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_role text;
  v_is_admin boolean := false;
  v_is_super_admin boolean := false;
begin
  if v_actor is null then
    return false;
  end if;

  if exists (
    select 1
    from public.staff_members s
    where s.auth_user_id = v_actor
      and s.active
  ) then
    return false;
  end if;

  if to_regclass('public.profiles') is not null
     and not exists (select 1 from public.profiles p where p.id = v_actor) then
    insert into public.profiles (
      id, email, role, is_admin, is_super_admin, subscription_plan, subscription_blocked
    )
    select u.id, u.email, 'owner', false, false, 'free', false
      from auth.users u
     where u.id = v_actor
    on conflict (id) do nothing;
  end if;

  if to_regclass('public.profiles') is not null then
    select coalesce(p.role, 'owner'),
           coalesce(p.is_admin, false),
           coalesce(p.is_super_admin, false)
      into v_role, v_is_admin, v_is_super_admin
      from public.profiles p
     where p.id = v_actor;
  end if;
  if v_role is null then v_role := 'owner'; end if;

  return v_role in ('owner', 'super_admin')
         or v_is_admin
         or v_is_super_admin;
$$;

create or replace function public.is_staff_member(owner_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select auth.uid() is not null
  and exists (
    select 1
    from public.staff_members s
    where s.owner_id = owner_user_id
      and s.auth_user_id = auth.uid()
      and s.active
  );
$$;

create or replace function public.set_action_pin(candidate_pin text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  salt text;
begin
  if auth.uid() is null or not public.is_owner() then
    raise exception 'Only the shop owner may set the action PIN';
  end if;
  if candidate_pin is null or length(candidate_pin) < 6 then
    raise exception 'Action PIN must contain at least 6 characters';
  end if;

  salt := gen_salt('bf', 12);
  insert into public.owner_security_controls (
    owner_id, action_pin_hash, action_pin_salt, failed_attempts, locked_until, updated_at
  ) values (
    auth.uid(), crypt(candidate_pin, salt), salt, 0, null, now()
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

create or replace function public.verify_action_pin(candidate_pin text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  control_row public.owner_security_controls%rowtype;
  valid boolean;
begin
  if auth.uid() is null or not public.is_owner() then
    raise exception 'Only the shop owner may verify the action PIN';
  end if;

  select *
  into control_row
  from public.owner_security_controls
  where owner_id = auth.uid()
  for update;

  if control_row.owner_id is null then
    return false;
  end if;
  if control_row.locked_until is not null and control_row.locked_until > now() then
    return false;
  end if;

  valid := crypt(candidate_pin, control_row.action_pin_salt) = control_row.action_pin_hash;
  if valid then
    update public.owner_security_controls
    set failed_attempts = 0, locked_until = null, updated_at = now()
    where owner_id = auth.uid();
    return true;
  end if;

  update public.owner_security_controls
  set failed_attempts = failed_attempts + 1,
      locked_until = case
        when failed_attempts + 1 >= 5 then now() + interval '15 minutes'
        else locked_until
      end,
      updated_at = now()
  where owner_id = auth.uid();

  return false;
end;
$$;

create or replace function public.manage_staff(
  staff_id uuid,
  auth_identity uuid,
  display_name text,
  permissions jsonb,
  active_state boolean
)
returns public.staff_members
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  result public.staff_members%rowtype;
begin
  if auth.uid() is null or not public.is_owner() then
    raise exception 'Only the shop owner may manage staff';
  end if;
  if display_name is null or length(btrim(display_name)) = 0 then
    raise exception 'Staff display name is required';
  end if;
  if auth_identity is not null and exists (
    select 1 from public.staff_members s
    where s.auth_user_id = auth_identity
      and s.owner_id <> auth.uid()
      and s.id <> staff_id
  ) then
    raise exception 'Staff identity is already assigned to another shop';
  end if;

  insert into public.staff_members (
    id, owner_id, auth_user_id, display_name, active, permissions, updated_at
  ) values (
    staff_id, auth.uid(), auth_identity, btrim(display_name), active_state,
    coalesce(permissions, '{}'::jsonb), now()
  )
  on conflict (id) do update
  set owner_id = auth.uid(),
      auth_user_id = excluded.auth_user_id,
      display_name = excluded.display_name,
      active = excluded.active,
      permissions = excluded.permissions,
      updated_at = now()
  where public.staff_members.owner_id = auth.uid()
  returning * into result;

  if result.id is null then
    raise exception 'Staff account not found';
  end if;
  return result;
end;
$$;

create or replace function public.verify_staff_pin(
  staff_id uuid,
  candidate_pin text
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  staff_row public.staff_members%rowtype;
begin
  select *
  into staff_row
  from public.staff_members
  where id = staff_id
    and active
    and (
      owner_id = auth.uid()
      or auth_user_id = auth.uid()
    )
  for update;

  if staff_row.id is null or staff_row.pin_hash is null or staff_row.pin_salt is null then
    return false;
  end if;
  if staff_row.locked_until is not null and staff_row.locked_until > now() then
    return false;
  end if;

  if crypt(candidate_pin, staff_row.pin_salt) = staff_row.pin_hash then
    update public.staff_members
    set failed_attempts = 0, locked_until = null, updated_at = now()
    where id = staff_id;
    return true;
  end if;

  update public.staff_members
  set failed_attempts = failed_attempts + 1,
      locked_until = case
        when failed_attempts + 1 >= 5 then now() + interval '15 minutes'
        else locked_until
      end,
      updated_at = now()
  where id = staff_id;
  return false;
end;
$$;

create or replace function public.set_staff_pin(
  staff_id uuid,
  candidate_pin text
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  salt text;
begin
  if auth.uid() is null or not public.is_owner() then
    raise exception 'Only the shop owner may set staff PINs';
  end if;
  if candidate_pin is null or length(candidate_pin) < 4 then
    raise exception 'Staff PIN must contain at least 4 characters';
  end if;
  salt := gen_salt('bf', 12);
  update public.staff_members
  set pin_hash = crypt(candidate_pin, salt),
      pin_salt = salt,
      failed_attempts = 0,
      locked_until = null,
      updated_at = now()
  where id = staff_id
    and owner_id = auth.uid();
  if not found then
    raise exception 'Staff account not found';
  end if;
  return true;
end;
$$;

create or replace function public.delete_sale(
  sale_id uuid,
  candidate_pin text
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.verify_action_pin(candidate_pin) then
    raise exception 'Invalid or locked action PIN';
  end if;
  update public.store_data
  set payload = jsonb_set(payload, '{sales}', coalesce(
    (select jsonb_agg(value)
     from jsonb_array_elements(coalesce(payload->'sales', '[]'::jsonb)) value
     where value->>'id' <> sale_id::text),
    '[]'::jsonb
  )),
  updated_at = now()
  where user_id = auth.uid();
  return true;
end;
$$;

create or replace function public.delete_product(
  product_id uuid,
  candidate_pin text
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.verify_action_pin(candidate_pin) then
    raise exception 'Invalid or locked action PIN';
  end if;
  update public.store_data
  set payload = jsonb_set(payload, '{products}', coalesce(
    (select jsonb_agg(value)
     from jsonb_array_elements(coalesce(payload->'products', '[]'::jsonb)) value
     where value->>'id' <> product_id::text),
    '[]'::jsonb
  )),
  updated_at = now()
  where user_id = auth.uid();
  return true;
end;
$$;

create or replace function public.update_product(
  product_id uuid,
  changes jsonb,
  candidate_pin text
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  updated_payload jsonb;
begin
  if not public.verify_action_pin(candidate_pin) then
    raise exception 'Invalid or locked action PIN';
  end if;
  select jsonb_agg(
    case
      when value->>'id' = product_id::text then value || changes
      else value
    end
  )
  into updated_payload
  from jsonb_array_elements(coalesce((select payload->'products'
                                      from public.store_data
                                      where user_id = auth.uid()),
                                     '[]'::jsonb)) value;

  update public.store_data
  set payload = jsonb_set(payload, '{products}', coalesce(updated_payload, '[]'::jsonb)),
      updated_at = now()
  where user_id = auth.uid();
  return true;
end;
$$;

create or replace function public.modify_debt(
  debt_id uuid,
  changes jsonb,
  candidate_pin text
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  updated_payload jsonb;
begin
  if not public.verify_action_pin(candidate_pin) then
    raise exception 'Invalid or locked action PIN';
  end if;
  select jsonb_agg(
    case
      when value->>'id' = debt_id::text then value || changes
      else value
    end
  )
  into updated_payload
  from jsonb_array_elements(coalesce((select payload->'debts'
                                      from public.store_data
                                      where user_id = auth.uid()),
                                     '[]'::jsonb)) value;
  update public.store_data
  set payload = jsonb_set(payload, '{debts}', coalesce(updated_payload, '[]'::jsonb)),
      updated_at = now()
  where user_id = auth.uid();
  return true;
end;
$$;

create or replace function public.modify_installment(
  installment_id uuid,
  changes jsonb,
  candidate_pin text
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  updated_payload jsonb;
begin
  if not public.verify_action_pin(candidate_pin) then
    raise exception 'Invalid or locked action PIN';
  end if;
  select jsonb_agg(
    case
      when value->>'id' = installment_id::text then value || changes
      else value
    end
  )
  into updated_payload
  from jsonb_array_elements(coalesce((select payload->'installments'
                                      from public.store_data
                                      where user_id = auth.uid()),
                                     '[]'::jsonb)) value;
  update public.store_data
  set payload = jsonb_set(payload, '{installments}', coalesce(updated_payload, '[]'::jsonb)),
      updated_at = now()
  where user_id = auth.uid();
  return true;
end;
$$;

create or replace function public.delete_owner_account(candidate_pin text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  owner_id uuid := auth.uid();
begin
  if not public.verify_action_pin(candidate_pin) then
    raise exception 'Invalid or locked action PIN';
  end if;
  delete from public.store_data where user_id = owner_id;
  delete from public.staff_members where owner_id = owner_id;
  delete from public.owner_security_controls where owner_id = owner_id;
  delete from public.profiles where id = owner_id;
  delete from auth.users where id = owner_id;
  return true;
end;
$$;

create or replace function public.complete_sale(
  sale_payload jsonb,
  idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  owner_id uuid := auth.uid();
  existing public.store_data%rowtype;
  payload jsonb;
begin
  if owner_id is null or not public.is_owner() then
    raise exception 'Sale completion is owner-only';
  end if;
  if idempotency_key is null or length(idempotency_key) = 0 then
    raise exception 'Idempotency key is required';
  end if;

  select *
  into existing
  from public.store_data
  where user_id = owner_id
  for update;

  if existing.id is null then
    insert into public.store_data (user_id, store_id, payload)
    values (owner_id, 'default', jsonb_build_object(
      'sales', jsonb_build_array(sale_payload),
      'idempotency', jsonb_build_object(idempotency_key, sale_payload)
    ))
    returning payload into payload;
  else
    payload := existing.payload;
    if payload->'idempotency' ? idempotency_key then
      return payload->'idempotency'->idempotency_key;
    end if;
    payload := jsonb_set(
      payload,
      '{sales}',
      coalesce(payload->'sales', '[]'::jsonb) || sale_payload
    );
    payload := jsonb_set(
      payload,
      '{idempotency}',
      coalesce(payload->'idempotency', '{}'::jsonb) ||
        jsonb_build_object(idempotency_key, sale_payload)
    );
    update public.store_data
    set payload = payload, updated_at = now()
    where id = existing.id;
  end if;
  return sale_payload;
end;
$$;

revoke execute on function public.set_action_pin(text) from public, anon;
grant execute on function public.set_action_pin(text) to authenticated;
revoke execute on function public.verify_action_pin(text) from public, anon;
grant execute on function public.verify_action_pin(text) to authenticated;
revoke execute on function public.manage_staff(uuid, uuid, text, jsonb, boolean) from public, anon;
grant execute on function public.manage_staff(uuid, uuid, text, jsonb, boolean) to authenticated;
revoke execute on function public.verify_staff_pin(uuid, text) from public, anon;
grant execute on function public.verify_staff_pin(uuid, text) to authenticated;
revoke execute on function public.set_staff_pin(uuid, text) from public, anon;
grant execute on function public.set_staff_pin(uuid, text) to authenticated;
revoke execute on function public.delete_sale(uuid, text) from public, anon;
grant execute on function public.delete_sale(uuid, text) to authenticated;
revoke execute on function public.delete_product(uuid, text) from public, anon;
grant execute on function public.delete_product(uuid, text) to authenticated;
revoke execute on function public.update_product(uuid, jsonb, text) from public, anon;
grant execute on function public.update_product(uuid, jsonb, text) to authenticated;
revoke execute on function public.modify_debt(uuid, jsonb, text) from public, anon;
grant execute on function public.modify_debt(uuid, jsonb, text) to authenticated;
revoke execute on function public.modify_installment(uuid, jsonb, text) from public, anon;
grant execute on function public.modify_installment(uuid, jsonb, text) to authenticated;
revoke execute on function public.delete_owner_account(text) from public, anon;
grant execute on function public.delete_owner_account(text) to authenticated;
revoke execute on function public.complete_sale(jsonb, text) from public, anon;
grant execute on function public.complete_sale(jsonb, text) to authenticated;

do $tighten_rls$
declare
  entity text;
begin
  foreach entity in array array[
    'products', 'sales', 'customers', 'installments',
    'debts', 'purchases', 'expenses', 'logs'
  ]
  loop
    if to_regclass(format('public.%I', entity)) is null then
      continue;
    end if;
    execute format('alter table public.%I enable row level security', entity);
    execute format('alter table public.%I force row level security', entity);
    execute format('drop policy if exists %I on public.%I', entity || '_owner_only', entity);
    execute format(
      'create policy %I on public.%I for all to authenticated '
      'using (owner_id = auth.uid()) with check (owner_id = auth.uid())',
      entity || '_owner_only',
      entity
    );
  end loop;
end;
$tighten_rls$;

drop policy if exists store_data_tenant_isolation on public.store_data;
create policy store_data_tenant_isolation
  on public.store_data
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

commit;
