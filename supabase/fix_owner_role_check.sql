begin;

create extension if not exists pgcrypto;

-- Backfill legacy shop-owner accounts. Existing role values, especially
-- super_admin, are preserved by conflict-free inserts.
insert into public.profiles (
  id,
  email,
  full_name,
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
  coalesce(u.raw_user_meta_data->>'full_name', u.email),
  'owner',
  false,
  false,
  'free',
  false,
  coalesce(u.created_at, now()),
  now()
from auth.users u
where not exists (
  select 1
  from public.staff_members s
  where s.auth_user_id = u.id
    and s.active
)
and coalesce(u.raw_app_meta_data->>'role', '') <> 'staff'
and not exists (
  select 1
  from public.profiles p
  where p.id = u.id
);

-- Backfill owner IDs found in store_data even if auth/profile metadata is
-- incomplete. This only creates profiles that do not already exist.
insert into public.profiles (
  id,
  email,
  full_name,
  role,
  is_admin,
  is_super_admin,
  subscription_plan,
  subscription_blocked,
  created_at,
  updated_at
)
select
  sd.user_id,
  u.email,
  coalesce(u.raw_user_meta_data->>'full_name', u.email),
  'owner',
  false,
  false,
  'free',
  false,
  coalesce(u.created_at, now()),
  now()
from (
  select distinct user_id
  from public.store_data
) sd
left join auth.users u on u.id = sd.user_id
where sd.user_id is not null
and not exists (
  select 1
  from public.staff_members s
  where s.auth_user_id = sd.user_id
    and s.active
)
and not exists (
  select 1
  from public.profiles p
  where p.id = sd.user_id
);

-- Owner verification no longer depends on a separately-created owner mapping.
-- An authenticated non-staff account is allowed and/or has an owner profile
-- created automatically. Active staff identities remain owner-restricted.
create or replace function public.is_owner()
returns boolean
language plpgsql
security definer
set search_path = public, auth, pg_temp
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

  if not exists (
    select 1
    from public.profiles p
    where p.id = v_actor
  ) then
    insert into public.profiles (
      id, email, full_name, role, is_admin, is_super_admin,
      subscription_plan, subscription_blocked, created_at, updated_at
    )
    select u.id,
           u.email,
           coalesce(u.raw_user_meta_data->>'full_name', u.email),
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
  end if;

  select coalesce(p.role, 'owner'),
         coalesce(p.is_admin, false),
         coalesce(p.is_super_admin, false)
    into v_role, v_is_admin, v_is_super_admin
    from public.profiles p
   where p.id = v_actor;

  if v_role is null then
    v_role := 'owner';
  end if;

  return v_role in ('owner', 'super_admin')
         or v_is_admin
         or v_is_super_admin;
end;
$$;

revoke execute on function public.is_owner() from public, anon;
grant execute on function public.is_owner() to authenticated;

notify pgrst, 'reload schema';

commit;
