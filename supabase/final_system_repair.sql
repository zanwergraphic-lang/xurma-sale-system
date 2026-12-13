begin;

create extension if not exists pgcrypto;

alter table public.profiles
  add column if not exists email text,
  add column if not exists full_name text,
  add column if not exists shop_name text,
  add column if not exists business_type text,
  add column if not exists profession_name text,
  add column if not exists phone text,
  add column if not exists role text not null default 'owner',
  add column if not exists is_admin boolean not null default false,
  add column if not exists is_super_admin boolean not null default false,
  add column if not exists subscription_plan text not null default 'free',
  add column if not exists enabled_modules jsonb,
  add column if not exists subscription_blocked boolean not null default false,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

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
  profile_key text;
  trusted boolean;
  safe_profile_keys text[] := array[
    'id','email','full_name','shop_name','business_type','profession_name','phone','created_at','updated_at'
  ];
  sensitive_keys text[] := array[
    'role','is_admin','is_super_admin','subscription_plan','plan_type','subscription_status',
    'subscription_blocked','expires_at','enabled_modules','allowed_modules'
  ];
begin
  if tg_op = 'UPDATE' then old_value := to_jsonb(old); end if;
  trusted :=
    coalesce(current_setting('app.bypass_profile_guard', true), '') = 'true'
    and current_user in ('postgres','supabase_admin');

  if trusted then return new; end if;

  if tg_op = 'INSERT' then
    if coalesce(new_value->>'role','owner') <> 'owner'
       or coalesce((new_value->>'is_admin')::boolean,false)
       or coalesce((new_value->>'is_super_admin')::boolean,false)
       or coalesce((new_value->>'subscription_blocked')::boolean,false)
       or coalesce(new_value->>'subscription_plan','free') <> 'free' then
      raise exception 'Access denied: cannot insert privileged profile fields';
    end if;
  else
    foreach sensitive_key in array sensitive_keys loop
      if ((old_value->sensitive_key) is distinct from (new_value->sensitive_key))
         and (
           (old_value ? sensitive_key)
           or (new_value ? sensitive_key)
         ) then
        raise exception 'Access denied: cannot change privileged profile fields';
      end if;
    end loop;
  end if;

  for profile_key in select jsonb_object_keys(new_value) loop
    if (old_value->profile_key) is distinct from (new_value->profile_key)
       and not (profile_key = any(safe_profile_keys))
       and tg_op <> 'INSERT' then
      raise exception 'Access denied: only safe profile fields may be updated';
    end if;
  end loop;

  return new;
end;
$$;

drop trigger if exists prevent_profile_privilege_escalation on public.profiles;
create trigger prevent_profile_privilege_escalation
  before insert or update on public.profiles
  for each row execute function public.prevent_profile_privilege_escalation();

alter table public.profiles enable row level security;
alter table public.profiles force row level security;
drop policy if exists profiles_self_select on public.profiles;
create policy profiles_self_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or exists (
    select 1 from public.staff_members s
    where s.owner_id = public.profiles.id and s.auth_user_id = auth.uid() and s.active
  ));
drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
  for insert to authenticated
  with check (id = auth.uid());
drop policy if exists profiles_self_update on public.profiles;
create policy profiles_self_update on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create or replace function public.resolve_staff_owner()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((
    select s.owner_id
    from public.staff_members s
    where s.auth_user_id = auth.uid() and s.active
    limit 1
  ), auth.uid());
$$;

revoke execute on function public.resolve_staff_owner() from public, anon;
grant execute on function public.resolve_staff_owner() to authenticated;

alter table public.store_data enable row level security;
alter table public.store_data force row level security;
drop policy if exists store_data_owner_or_staff on public.store_data;
create policy store_data_owner_or_staff on public.store_data
  for all to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.staff_members s
      where s.owner_id = public.store_data.user_id
        and s.auth_user_id = auth.uid()
        and s.active
    )
  )
  with check (
    user_id = public.resolve_staff_owner()
  );

alter table public.staff_members enable row level security;
alter table public.staff_members force row level security;
drop policy if exists staff_members_owner_only on public.staff_members;
create policy staff_members_owner_only on public.staff_members
  for all to authenticated
  using (owner_id = auth.uid() or auth_user_id = auth.uid())
  with check (owner_id = auth.uid());

revoke all on public.staff_members from public, anon;
grant select on public.staff_members to authenticated;

create or replace function public.owner_profile_is_authorized(p_user uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare v_role text; v_admin boolean; v_super boolean;
begin
  select coalesce(p.role,'owner'), coalesce(p.is_admin,false), coalesce(p.is_super_admin,false)
  into v_role, v_admin, v_super
  from public.profiles p where p.id = p_user;
  if not found and not exists (
    select 1 from public.staff_members s where s.auth_user_id=p_user
  ) then
    return true;
  end if;
  return v_role in ('owner','super_admin') or v_admin or v_super;
end;
$$;

drop function if exists public.create_or_update_staff_account(text, text, jsonb, uuid);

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
  v_name text := btrim(coalesce(p_staff_name,''));
  v_password text := coalesce(p_password,'');
  v_permissions jsonb := coalesce(p_permissions,'{}'::jsonb);
  v_legacy_id text := nullif(btrim(coalesce(p_staff_id,'')),'');
  v_staff_id uuid;
  v_auth_user_id uuid;
  v_auth_email text;
  v_pin_salt text;
  v_existing public.staff_members%rowtype;
  v_legacy jsonb;
begin
  if v_actor is null then raise exception 'Authentication is required'; end if;
  if exists (select 1 from public.staff_members s where s.auth_user_id=v_actor) then
    raise exception 'Only the shop owner may manage staff accounts';
  end if;
  perform set_config('app.bypass_profile_guard','true',true);
  insert into public.profiles (id, email, role)
  select u.id, u.email, 'owner'
  from auth.users u
  where u.id = v_actor
  on conflict (id) do nothing;
  if v_name='' then raise exception 'Staff name is required'; end if;
  if v_password='' and v_legacy_id is null then raise exception 'Password / PIN is required'; end if;
  if v_password<>'' and length(v_password)<4 then raise exception 'Password / PIN must contain at least 4 characters'; end if;

  if v_legacy_id is not null then
    select s.* into v_existing
    from public.staff_members s
    where s.owner_id=v_owner
      and (s.id::text=v_legacy_id or lower(s.display_name)=lower(v_name))
    limit 1;
    if v_existing.id is null then
      v_staff_id := (
        substr(md5(v_owner::text || ':' || v_legacy_id),1,8) || '-' ||
        substr(md5(v_owner::text || ':' || v_legacy_id),9,4) || '-' ||
        substr(md5(v_owner::text || ':' || v_legacy_id),13,4) || '-' ||
        substr(md5(v_owner::text || ':' || v_legacy_id),17,4) || '-' ||
        substr(md5(v_owner::text || ':' || v_legacy_id),21,12)
      )::uuid;
    else
      v_staff_id := v_existing.id;
    end if;
  else
    v_staff_id := gen_random_uuid();
  end if;

  select auth_user_id into v_auth_user_id
  from public.staff_members where id=v_staff_id and owner_id=v_owner;
  v_auth_email := coalesce(
    (select u.email from auth.users u where u.id=v_auth_user_id),
    'staff-' || md5(v_owner::text || ':' || lower(v_name)) || '@staff.xurma-sale.local'
  );

  if v_auth_user_id is null then
    select u.id into v_auth_user_id from auth.users u
    where lower(u.email)=lower(v_auth_email) limit 1;
  end if;

  if v_auth_user_id is null then
    v_auth_user_id := gen_random_uuid();
    insert into auth.users (
      id,aud,role,email,encrypted_password,email_confirmed_at,confirmation_sent_at,
      raw_app_meta_data,raw_user_meta_data,created_at,updated_at
    ) values (
      v_auth_user_id,'authenticated','authenticated',v_auth_email,crypt(v_password,gen_salt('bf')),
      now(),now(),
      jsonb_build_object('provider','email','providers',jsonb_build_array('email'),'role','staff','owner_id',v_owner::text,'staff_id',v_staff_id::text),
      jsonb_build_object('role','staff','staff_name',v_name,'owner_id',v_owner::text,'staff_id',v_staff_id::text),
      now(),now()
    );
    insert into auth.identities (
      id,user_id,identity_data,provider,provider_id,last_sign_in_at,created_at,updated_at
    ) values (
      gen_random_uuid(),v_auth_user_id,
      jsonb_build_object('sub',v_auth_user_id::text,'email',v_auth_email,'email_verified',true,'phone_verified',false),
      'email',v_auth_user_id::text,null,now(),now()
    ) on conflict do nothing;
  else
    update auth.users set
      encrypted_password=case when v_password<>'' then crypt(v_password,gen_salt('bf')) else encrypted_password end,
      email_confirmed_at=coalesce(email_confirmed_at,now()),
      raw_app_meta_data=jsonb_build_object('provider','email','providers',jsonb_build_array('email'),'role','staff','owner_id',v_owner::text,'staff_id',v_staff_id::text),
      raw_user_meta_data=jsonb_build_object('role','staff','staff_name',v_name,'owner_id',v_owner::text,'staff_id',v_staff_id::text),
      banned_until=null,updated_at=now()
    where id=v_auth_user_id;
  end if;

  v_pin_salt := gen_salt('bf',12);
  insert into public.staff_members (
    id,owner_id,auth_user_id,display_name,active,permissions,pin_hash,pin_salt,
    failed_attempts,locked_until,created_at,updated_at
  ) values (
    v_staff_id,v_owner,v_auth_user_id,v_name,true,v_permissions,
    case when v_password<>'' then crypt(v_password,v_pin_salt) else null end,
    case when v_password<>'' then v_pin_salt else v_existing.pin_salt end,
    0,null,coalesce(v_existing.created_at,now()),now()
  )
  on conflict(id) do update set
    owner_id=v_owner,auth_user_id=v_auth_user_id,display_name=v_name,active=true,permissions=v_permissions,
    pin_hash=case when v_password<>'' then crypt(v_password,v_pin_salt) else public.staff_members.pin_hash end,
    pin_salt=case when v_password<>'' then v_pin_salt else public.staff_members.pin_salt end,
    failed_attempts=0,locked_until=null,updated_at=now();

  insert into public.profiles (
    id,email,full_name,role,is_admin,is_super_admin,subscription_plan,subscription_blocked
  ) values (
    v_auth_user_id,v_auth_email,v_name,'staff',false,false,'free',false
  )
  on conflict(id) do update set
    email=excluded.email,full_name=excluded.full_name,role='staff',
    is_admin=false,is_super_admin=false,updated_at=now();

  return jsonb_build_object(
    'staff_id',v_staff_id,'auth_user_id',v_auth_user_id,'auth_email',v_auth_email,
    'name',v_name,'owner_id',v_owner,'active',true,'permissions',v_permissions
  );
end;
$$;

create or replace function public.authenticate_staff_account(p_staff_name text,p_password text)
returns jsonb
language plpgsql
security definer
set search_path=public,auth,extensions
as $$
declare v_name text:=btrim(coalesce(p_staff_name,'')); v_password text:=coalesce(p_password,'');
v_staff public.staff_members%rowtype; v_email text;
begin
  if v_name='' or v_password='' then raise exception 'Staff name and password / PIN are required'; end if;
  select * into v_staff from public.staff_members s
  where s.active and lower(s.display_name)=lower(v_name) order by s.updated_at desc limit 1;
  if v_staff.id is null or v_staff.pin_hash is null or v_staff.pin_salt is null then
    raise exception 'Invalid staff name or password / PIN';
  end if;
  if v_staff.locked_until is not null and v_staff.locked_until>now() then
    raise exception 'Staff account is temporarily locked';
  end if;
  if crypt(v_password,v_staff.pin_salt)<>v_staff.pin_hash then
    update public.staff_members set
      failed_attempts=failed_attempts+1,
      locked_until=case when failed_attempts+1>=5 then now()+interval '15 minutes' else locked_until end,
      updated_at=now() where id=v_staff.id;
    raise exception 'Invalid staff name or password / PIN';
  end if;
  update public.staff_members set failed_attempts=0,locked_until=null,updated_at=now() where id=v_staff.id;
  select u.email into v_email from auth.users u
  where u.id=v_staff.auth_user_id and (u.banned_until is null or u.banned_until<=now());
  if v_email is null then raise exception 'هەژماری چوونەژوورەوەی کارمەند بەردەست نییە؛ خاوەن کار دەبێت هەژمارەکە نوێ بکاتەوە.'; end if;
  return jsonb_build_object(
    'staff_id',v_staff.id,'auth_user_id',v_staff.auth_user_id,'auth_email',v_email,
    'name',v_staff.display_name,'owner_id',v_staff.owner_id,'active',true,'permissions',v_staff.permissions
  );
end;
$$;

drop function if exists public.set_staff_account_active(uuid, boolean);

create or replace function public.set_staff_account_active(p_staff_id text,p_active boolean)
returns boolean
language plpgsql
security definer
set search_path=public,auth,extensions
as $$
declare
  v_actor uuid:=auth.uid();
  v_owner uuid:=auth.uid();
  v_staff public.staff_members%rowtype;
  v_legacy jsonb;
  v_name text;
  v_permissions jsonb;
  v_id uuid;
begin
  if v_actor is null then raise exception 'Authentication is required'; end if;
  if exists (select 1 from public.staff_members s where s.auth_user_id=v_actor) then
    raise exception 'Only the shop owner may change staff account status';
  end if;
  perform set_config('app.bypass_profile_guard','true',true);
  insert into public.profiles (id, email, role)
  select u.id, u.email, 'owner'
  from auth.users u
  where u.id = v_actor
  on conflict (id) do nothing;
  select s.* into v_staff from public.staff_members s
  where s.owner_id=v_owner and (s.id::text=p_staff_id or lower(s.display_name)=lower(p_staff_id))
  limit 1;
  if v_staff.id is null then
    select value into v_legacy
    from public.store_data sd
      cross join lateral jsonb_array_elements(
        coalesce(sd.payload->'settings'->'xurmaSale'->'staffUsers','[]'::jsonb)
      ) value
    where sd.user_id=v_owner
      and (value->>'id'=p_staff_id or lower(value->>'name')=lower(p_staff_id))
    limit 1;
    if v_legacy is null then raise exception 'Staff account not found'; end if;
    v_name := btrim(coalesce(v_legacy->>'name',''));
    v_permissions := coalesce(v_legacy->'permissions','{}'::jsonb);
    v_id := (
      substr(md5(v_owner::text||':'||coalesce(v_legacy->>'id',p_staff_id)),1,8)||'-'||
      substr(md5(v_owner::text||':'||coalesce(v_legacy->>'id',p_staff_id)),9,4)||'-'||
      substr(md5(v_owner::text||':'||coalesce(v_legacy->>'id',p_staff_id)),13,4)||'-'||
      substr(md5(v_owner::text||':'||coalesce(v_legacy->>'id',p_staff_id)),17,4)||'-'||
      substr(md5(v_owner::text||':'||coalesce(v_legacy->>'id',p_staff_id)),21,12)
    )::uuid;
    insert into public.staff_members (id,owner_id,display_name,active,permissions,created_at,updated_at)
    values (v_id,v_owner,v_name,coalesce(p_active,false),v_permissions,now(),now())
    on conflict(id) do update set active=excluded.active,permissions=excluded.permissions,display_name=excluded.display_name,updated_at=now()
    returning * into v_staff;
  end if;
  update public.staff_members set active=coalesce(p_active,false),
    permissions=case when coalesce(p_active,false) then permissions else '{}'::jsonb end,
    updated_at=now() where id=v_staff.id;
  update auth.users set banned_until=case when coalesce(p_active,false) then null else now()+interval '100 years' end,
    updated_at=now() where id=v_staff.auth_user_id;
  return true;
end;
$$;

drop function if exists public.delete_staff_member(uuid);

create or replace function public.delete_staff_member(p_staff_id text)
returns boolean
language plpgsql
security definer
set search_path=public,auth,extensions
as $$
declare
  v_actor uuid:=auth.uid();
  v_staff public.staff_members%rowtype;
  v_legacy jsonb;
  v_id uuid;
begin
  if v_actor is null then raise exception 'Authentication is required'; end if;
  if exists (select 1 from public.staff_members s where s.auth_user_id=v_actor) then
    raise exception 'Only the shop owner may delete staff accounts';
  end if;
  perform set_config('app.bypass_profile_guard','true',true);
  insert into public.profiles (id, email, role)
  select u.id, u.email, 'owner'
  from auth.users u
  where u.id = v_actor
  on conflict (id) do nothing;
  select s.* into v_staff from public.staff_members s
  where s.owner_id=v_actor and (s.id::text=p_staff_id or lower(s.display_name)=lower(p_staff_id))
  limit 1;
  if v_staff.id is null then
    select value into v_legacy
    from public.store_data sd
      cross join lateral jsonb_array_elements(
        coalesce(sd.payload->'settings'->'xurmaSale'->'staffUsers','[]'::jsonb)
      ) value
    where sd.user_id=v_actor
      and (value->>'id'=p_staff_id or lower(value->>'name')=lower(p_staff_id))
    limit 1;
    if v_legacy is null then raise exception 'Staff account not found'; end if;
    v_id := (
      substr(md5(v_actor::text||':'||coalesce(v_legacy->>'id',p_staff_id)),1,8)||'-'||
      substr(md5(v_actor::text||':'||coalesce(v_legacy->>'id',p_staff_id)),9,4)||'-'||
      substr(md5(v_actor::text||':'||coalesce(v_legacy->>'id',p_staff_id)),13,4)||'-'||
      substr(md5(v_actor::text||':'||coalesce(v_legacy->>'id',p_staff_id)),17,4)||'-'||
      substr(md5(v_actor::text||':'||coalesce(v_legacy->>'id',p_staff_id)),21,12)
    )::uuid;
  else
    v_id := v_staff.id;
  end if;
  if v_staff.auth_user_id is not null then
    delete from public.profiles where id=v_staff.auth_user_id;
    delete from auth.users where id=v_staff.auth_user_id;
  end if;
  delete from public.staff_members where id=coalesce(v_staff.id,v_id);
  update public.store_data sd
  set payload=jsonb_set(
    coalesce(sd.payload,'{}'::jsonb),
    '{settings,xurmaSale,staffUsers}',
    coalesce((
      select jsonb_agg(value)
      from jsonb_array_elements(coalesce(sd.payload->'settings'->'xurmaSale'->'staffUsers','[]'::jsonb)) value
      where value->>'id'<>coalesce(v_legacy->>'id',p_staff_id)
    ),'[]'::jsonb)
  )
  where sd.user_id=v_actor;
  return true;
end;
$$;

revoke execute on function public.create_or_update_staff_account(text,text,jsonb,text) from public,anon;
grant execute on function public.create_or_update_staff_account(text,text,jsonb,text) to authenticated;
revoke execute on function public.authenticate_staff_account(text,text) from public,anon;
grant execute on function public.authenticate_staff_account(text,text) to anon,authenticated;
revoke execute on function public.set_staff_account_active(text,boolean) from public,anon;
grant execute on function public.set_staff_account_active(text,boolean) to authenticated;
revoke execute on function public.delete_staff_member(text) from public,anon;
grant execute on function public.delete_staff_member(text) to authenticated;

-- Storage bucket and public image reads.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('xurma-media','xurma-media',true,20971520,array['image/jpeg','image/png','image/webp','image/gif'])
on conflict(id) do update set
  name=excluded.name,public=true,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "xurma_media_public_read" on storage.objects;
create policy "xurma_media_public_read" on storage.objects
  for select to public using (bucket_id='xurma-media');
drop policy if exists "xurma_media_insert_own_user_folder" on storage.objects;
create policy "xurma_media_insert_own_user_folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id='xurma-media'
    and auth.uid()::text=(storage.foldername(name))[1]
    and coalesce(metadata->>'mimetype','') in ('image/jpeg','image/png','image/webp','image/gif')
  );
drop policy if exists "xurma_media_update_own_user_folder" on storage.objects;
create policy "xurma_media_update_own_user_folder" on storage.objects
  for update to authenticated
  using (bucket_id='xurma-media' and auth.uid()::text=(storage.foldername(name))[1])
  with check (bucket_id='xurma-media' and auth.uid()::text=(storage.foldername(name))[1]);
drop policy if exists "xurma_media_delete_own_user_folder" on storage.objects;
create policy "xurma_media_delete_own_user_folder" on storage.objects
  for delete to authenticated
  using (bucket_id='xurma-media' and auth.uid()::text=(storage.foldername(name))[1]);

create or replace function public.apply_store_mutation(
  mutation_idempotency_key text,
  mutation_operation text,
  mutation_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path=public,pg_temp
as $$
declare
  v_owner uuid := public.resolve_staff_owner();
  v_existing public.processed_mutations%rowtype;
  v_store public.store_data%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if mutation_idempotency_key is null or mutation_idempotency_key='' then
    raise exception 'Idempotency key is required';
  end if;
  select * into v_existing from public.processed_mutations
  where owner_id=v_owner and idempotency_key=mutation_idempotency_key;
  if v_existing.id is not null then
    return coalesce(v_existing.result,'{}'::jsonb);
  end if;
  insert into public.store_data(user_id,store_id,payload,revision)
  values(v_owner,'default',coalesce(mutation_payload,'{}'::jsonb),1)
  on conflict(user_id,store_id) do update
  set payload=excluded.payload,revision=public.store_data.revision+1,updated_at=now();
  insert into public.processed_mutations(owner_id,idempotency_key,operation,payload,result)
  values(v_owner,mutation_idempotency_key,mutation_operation,coalesce(mutation_payload,'{}'::jsonb),
    jsonb_build_object('idempotency_key',mutation_idempotency_key,'operation',mutation_operation,'applied',true));
  return jsonb_build_object('idempotency_key',mutation_idempotency_key,'operation',mutation_operation,'applied',true);
end;
$$;

revoke execute on function public.apply_store_mutation(text,text,jsonb) from public,anon;
grant execute on function public.apply_store_mutation(text,text,jsonb) to authenticated;

create or replace function public.record_atomic_sale(
  idempotency_key text,
  sale_payload jsonb,
  candidate_pin text default null
) returns jsonb language plpgsql security definer
set search_path=public,pg_temp
as $$
declare v_owner uuid:=public.resolve_staff_owner(); v_store public.store_data%rowtype;
v_payload jsonb; v_existing public.processed_mutations%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_existing from public.processed_mutations
  where owner_id=v_owner and idempotency_key=record_atomic_sale.idempotency_key;
  if v_existing.id is not null then return coalesce(v_existing.result,'{}'::jsonb); end if;
  select * into v_store from public.store_data where user_id=v_owner and store_id='default';
  v_payload:=coalesce(v_store.payload,'{}'::jsonb);
  v_payload:=jsonb_set(v_payload,'{sales}',coalesce(v_payload->'sales','[]'::jsonb)||jsonb_build_array(sale_payload));
  insert into public.store_data(user_id,store_id,payload,revision)
  values(v_owner,'default',v_payload,1)
  on conflict(user_id,store_id) do update set payload=v_payload,revision=public.store_data.revision+1,updated_at=now();
  insert into public.processed_mutations(owner_id,idempotency_key,operation,payload,result)
  values(v_owner,idempotency_key,'record_atomic_sale',sale_payload,
    jsonb_build_object('idempotency_key',idempotency_key,'sale_id',coalesce(sale_payload->>'id',idempotency_key),'applied',true));
  return jsonb_build_object('idempotency_key',idempotency_key,'sale_id',coalesce(sale_payload->>'id',idempotency_key),'applied',true);
end;
$$;

create or replace function public.record_atomic_purchase(
  idempotency_key text,
  purchase_payload jsonb,
  candidate_pin text default null
) returns jsonb language plpgsql security definer
set search_path=public,pg_temp
as $$
declare v_owner uuid:=public.resolve_staff_owner(); v_store public.store_data%rowtype;
v_payload jsonb; v_existing public.processed_mutations%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_existing from public.processed_mutations
  where owner_id=v_owner and idempotency_key=record_atomic_purchase.idempotency_key;
  if v_existing.id is not null then return coalesce(v_existing.result,'{}'::jsonb); end if;
  select * into v_store from public.store_data where user_id=v_owner and store_id='default';
  v_payload:=coalesce(v_store.payload,'{}'::jsonb);
  v_payload:=jsonb_set(v_payload,'{purchases}',coalesce(v_payload->'purchases','[]'::jsonb)||jsonb_build_array(purchase_payload));
  insert into public.store_data(user_id,store_id,payload,revision)
  values(v_owner,'default',v_payload,1)
  on conflict(user_id,store_id) do update set payload=v_payload,revision=public.store_data.revision+1,updated_at=now();
  insert into public.processed_mutations(owner_id,idempotency_key,operation,payload,result)
  values(v_owner,idempotency_key,'record_atomic_purchase',purchase_payload,jsonb_build_object('idempotency_key',idempotency_key,'applied',true));
  return jsonb_build_object('idempotency_key',idempotency_key,'applied',true);
end;
$$;

revoke execute on function public.record_atomic_sale(text,jsonb,text) from public,anon;
grant execute on function public.record_atomic_sale(text,jsonb,text) to authenticated;
revoke execute on function public.record_atomic_purchase(text,jsonb,text) from public,anon;
grant execute on function public.record_atomic_purchase(text,jsonb,text) to authenticated;

notify pgrst, 'reload schema';
commit;
