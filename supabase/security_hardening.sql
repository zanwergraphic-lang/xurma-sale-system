-- XURMA SALE Step 2: idempotent database security hardening.
-- Run this in the Supabase SQL editor after supabase/schema.sql.

begin;

-- Ensure frontend profile compatibility columns exist.
alter table public.profiles
  add column if not exists shop_name text,
  add column if not exists business_type text,
  add column if not exists profession_name text,
  add column if not exists phone text,
  add column if not exists plan_type text,
  add column if not exists subscription_status text,
  add column if not exists expires_at timestamptz,
  add column if not exists role text not null default 'owner',
  add column if not exists is_admin boolean not null default false,
  add column if not exists subscription_plan text not null default 'free',
  add column if not exists enabled_modules jsonb,
  add column if not exists subscription_blocked boolean not null default false,
  add column if not exists is_super_admin boolean not null default false,
  add column if not exists updated_at timestamptz default now();

alter table public.profiles alter column role set default 'owner';

-- 1. Enable and force RLS on every application table.
alter table public.profiles enable row level security;
alter table public.store_data enable row level security;
alter table public.profiles force row level security;
alter table public.store_data force row level security;

do $optional_rls$
declare
  entity text;
begin
  foreach entity in array array[
    'products', 'sales', 'customers', 'installments',
    'debts', 'purchases', 'expenses', 'logs'
  ]
  loop
    if to_regclass(format('public.%I', entity)) is not null then
      execute format('alter table public.%I enable row level security', entity);
      execute format('alter table public.%I force row level security', entity);
    end if;
  end loop;
end
$optional_rls$;

-- 2. Strict tenant isolation.
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own
  on public.profiles
  for select
  to authenticated
  using (id = auth.uid());

drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own
  on public.profiles
  for insert
  to authenticated
  with check (
    id = auth.uid()
    and coalesce(role, 'owner') = 'owner'
    and coalesce(is_admin, false) = false
    and coalesce(is_super_admin, false) = false
    and coalesce(subscription_blocked, false) = false
  );

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own
  on public.profiles
  for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

drop policy if exists profiles_delete_own on public.profiles;
create policy profiles_delete_own
  on public.profiles
  for delete
  to authenticated
  using (id = auth.uid());

drop policy if exists profiles_self_or_admin on public.profiles;
drop policy if exists profiles_self_update on public.profiles;

drop policy if exists store_data_tenant_isolation on public.store_data;
create policy store_data_tenant_isolation
  on public.store_data
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists store_data_owner_isolation on public.store_data;

do $policies$
declare
  entity text;
  policy_name text;
begin
  foreach entity in array array[
    'products', 'sales', 'customers', 'installments',
    'debts', 'purchases', 'expenses', 'logs'
  ]
  loop
    if to_regclass(format('public.%I', entity)) is null then
      continue;
    end if;

    policy_name := entity || '_tenant_isolation';
    execute format('drop policy if exists %I on public.%I', policy_name, entity);
    execute format(
      'create policy %I on public.%I for all to authenticated '
      'using (owner_id = auth.uid()) with check (owner_id = auth.uid())',
      policy_name,
      entity
    );
    execute format('drop policy if exists %I on public.%I', entity || '_owner_isolation', entity);
  end loop;
end
$policies$;

-- 3. Prevent profile privilege escalation.
create or replace function public.prevent_profile_privilege_escalation()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  sensitive_key text;
  profile_key text;
  old_value jsonb;
  new_value jsonb;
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
  old_value := to_jsonb(old);
  new_value := to_jsonb(new);

  if coalesce(current_setting('app.xurma_privileged_profile_update', true), '') = 'on'
     and auth.uid() is not null
     and exists (
       select 1
       from public.profiles p
       where p.id = auth.uid()
         and p.is_admin = true
         and p.is_super_admin = true
     )
  then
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
  before update on public.profiles
  for each row
  execute function public.prevent_profile_privilege_escalation();

-- 4. Lock down the Super Admin RPC functions.
do $drop_admin_rpc_overloads$
declare
  function_record record;
begin
  for function_record in
    select p.proname,
           pg_get_function_identity_arguments(p.oid) as identity_arguments
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('admin_list_users', 'admin_update_user')
  loop
    execute format(
      'drop function if exists public.%I(%s)',
      function_record.proname,
      function_record.identity_arguments
    );
  end loop;
end
$drop_admin_rpc_overloads$;

create or replace function public.admin_list_users()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  result jsonb;
begin
  if auth.uid() is null
     or not exists (
       select 1
       from public.profiles p
       where p.id = auth.uid()
         and p.is_super_admin = true
         and p.is_admin = true
     )
  then
    raise exception 'Access denied';
  end if;

  select coalesce(jsonb_agg(to_jsonb(p) - 'is_super_admin'), '[]'::jsonb)
  into result
  from public.profiles p;

  return result;
end;
$$;

create or replace function public.admin_update_user(
  target_user_id uuid,
  new_plan_type text,
  new_status text,
  new_expires_at timestamptz,
  new_enabled_modules jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  updated_profile jsonb;
begin
  if auth.uid() is null
     or not exists (
       select 1
       from public.profiles p
       where p.id = auth.uid()
         and p.is_super_admin = true
         and p.is_admin = true
     )
  then
    raise exception 'Access denied';
  end if;

  if target_user_id is null then
    raise exception 'Invalid target user';
  end if;

  perform set_config('app.xurma_privileged_profile_update', 'on', true);

  update public.profiles p
  set
    plan_type = new_plan_type,
    subscription_plan = new_plan_type,
    subscription_status = new_status,
    expires_at = new_expires_at,
    enabled_modules = new_enabled_modules,
    updated_at = now()
  where p.id = target_user_id
  returning to_jsonb(p) into updated_profile;

  if updated_profile is null then
    raise exception 'Target user not found';
  end if;

  return updated_profile;
end;
$$;

revoke execute on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;

revoke execute on function public.admin_update_user(uuid, text, text, timestamptz, jsonb)
  from public, anon;
grant execute on function public.admin_update_user(uuid, text, text, timestamptz, jsonb)
  to authenticated;

-- 5. Harden the xurma-media storage bucket and object policies.
insert into storage.buckets (id, name, public)
values ('xurma-media', 'xurma-media', true)
on conflict (id) do update
set name = excluded.name,
    public = excluded.public;

drop policy if exists "xurma_media_public_read" on storage.objects;
create policy "xurma_media_public_read"
  on storage.objects
  for select
  to public
  using (bucket_id = 'xurma-media');
insert into storage.buckets (id, name, public)
values ('xurma-catalog', 'xurma-catalog', true)
on conflict (id) do update
set name = excluded.name,
    public = excluded.public;

drop policy if exists "xurma_catalog_public_read" on storage.objects;
create policy "xurma_catalog_public_read"
  on storage.objects
  for select
  to public
  using (
    bucket_id = 'xurma-catalog'
  );

drop policy if exists "xurma_catalog_insert_own_user_folder" on storage.objects;
create policy "xurma_catalog_insert_own_user_folder"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'xurma-catalog'
    and auth.uid()::text = (storage.foldername(name))[1]
    and coalesce(metadata->>'mimetype', '') in (
      'image/jpeg', 'image/png', 'image/webp', 'image/gif'
    )
  );

drop policy if exists "xurma_catalog_update_own_user_folder" on storage.objects;
create policy "xurma_catalog_update_own_user_folder"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'xurma-catalog'
    and auth.uid()::text = (storage.foldername(name))[1]
  )
  with check (
    bucket_id = 'xurma-catalog'
    and auth.uid()::text = (storage.foldername(name))[1]
    and coalesce(metadata->>'mimetype', '') in (
      'image/jpeg', 'image/png', 'image/webp', 'image/gif'
    )
  );

drop policy if exists "xurma_catalog_delete_own_user_folder" on storage.objects;
create policy "xurma_catalog_delete_own_user_folder"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'xurma-catalog'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "xurma_media_insert_own_user_folder" on storage.objects;
create policy "xurma_media_insert_own_user_folder"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'xurma-media'
    and auth.uid()::text = (storage.foldername(name))[1]
    and coalesce(metadata->>'mimetype', '') in (
      'image/jpeg', 'image/png', 'image/webp', 'image/gif'
    )
  );

drop policy if exists "xurma_media_update_own_user_folder" on storage.objects;
create policy "xurma_media_update_own_user_folder"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'xurma-media'
    and auth.uid()::text = (storage.foldername(name))[1]
  )
  with check (
    bucket_id = 'xurma-media'
    and auth.uid()::text = (storage.foldername(name))[1]
    and coalesce(metadata->>'mimetype', '') in (
      'image/jpeg', 'image/png', 'image/webp', 'image/gif'
    )
  );

drop policy if exists "xurma_media_delete_own_user_folder" on storage.objects;
create policy "xurma_media_delete_own_user_folder"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'xurma-media'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

commit;