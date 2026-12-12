-- XURMA SALE cloud compatibility schema.
-- Existing client writes profiles and one JSON document in store_data. The normalized
-- tables below document the business entities used by the offline store and are ready
-- for incremental migration without changing the current payload contract.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text, full_name text, role text not null default 'owner' check (role in ('owner','staff','super_admin')),
  is_admin boolean not null default false, is_super_admin boolean not null default false,
  subscription_plan text not null default 'free',
  enabled_modules jsonb, subscription_blocked boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.store_data (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  store_id text not null default 'default', payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(user_id, store_id)
);
create index if not exists store_data_user_store_idx on public.store_data(user_id, store_id);

alter table public.profiles
  add column if not exists is_super_admin boolean not null default false;

do $$ declare entity text; begin foreach entity in array array['products','sales','customers','installments','debts','purchases','expenses','logs'] loop execute format('create table if not exists public.%I (id uuid primary key default gen_random_uuid(), store_id text not null, owner_id uuid not null references auth.users(id) on delete cascade, data jsonb not null default ''{}''::jsonb, created_at timestamptz not null default now(), updated_at timestamptz not null default now())', entity); execute format('create index if not exists %I on public.%I(store_id, owner_id)', entity || '_store_owner_idx', entity); end loop; end $$;

alter table public.profiles enable row level security;
alter table public.store_data enable row level security;
do $$ declare entity text; begin foreach entity in array array['products','sales','customers','installments','debts','purchases','expenses','logs'] loop execute format('alter table public.%I enable row level security', entity); execute format('drop policy if exists %I on public.%I', entity || '_owner_isolation', entity); execute format('create policy %I on public.%I for all using (owner_id = auth.uid()) with check (owner_id = auth.uid())', entity || '_owner_isolation', entity); end loop; end $$;
drop policy if exists profiles_self_or_admin on public.profiles;
create policy profiles_self_or_admin on public.profiles for select using (id = auth.uid());
drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles for insert to authenticated with check (
  id = auth.uid()
  and coalesce(role, 'owner') = 'owner'
  and coalesce(is_admin, false) = false
  and coalesce(is_super_admin, false) = false
  and coalesce(subscription_blocked, false) = false
);
drop policy if exists profiles_self_update on public.profiles;
create policy profiles_self_update on public.profiles for update using (id = auth.uid()) with check (
  id = auth.uid()
  and role is not distinct from (select p.role from public.profiles p where p.id = auth.uid())
  and is_admin is not distinct from (select p.is_admin from public.profiles p where p.id = auth.uid())
  and is_super_admin is not distinct from (select p.is_super_admin from public.profiles p where p.id = auth.uid())
);
drop policy if exists store_data_owner_isolation on public.store_data;
create policy store_data_owner_isolation on public.store_data for all using (user_id = auth.uid()) with check (user_id = auth.uid());
