begin;

create extension if not exists pgcrypto;

alter table public.store_data
  add column if not exists revision bigint not null default 1,
  add column if not exists store_id text not null default 'default';

alter table public.store_data
  drop constraint if exists store_data_user_store_key;

do $store_data_constraint$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'store_data_user_store_key'
      and conrelid = 'public.store_data'::regclass
  ) then
    alter table public.store_data
      add constraint store_data_user_store_key unique (user_id, store_id);
  end if;
end
$store_data_constraint$;

create table if not exists public.processed_mutations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  idempotency_key text not null,
  operation text not null,
  payload jsonb not null default '{}'::jsonb,
  result jsonb,
  status text not null default 'completed',
  created_at timestamptz not null default now(),
  unique(owner_id, idempotency_key)
);

alter table public.processed_mutations enable row level security;
alter table public.processed_mutations force row level security;

drop policy if exists processed_mutations_owner_only on public.processed_mutations;
create policy processed_mutations_owner_only
  on public.processed_mutations
  for all
  to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create or replace function public.apply_store_mutation(
  mutation_idempotency_key text,
  mutation_operation text,
  mutation_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  owner_id uuid := auth.uid();
  existing public.processed_mutations%rowtype;
  store_row public.store_data%rowtype;
  next_payload jsonb;
  result jsonb;
begin
  if owner_id is null then
    raise exception 'Authentication required';
  end if;
  if mutation_idempotency_key is null or length(mutation_idempotency_key) = 0 then
    raise exception 'Idempotency key is required';
  end if;

  select *
  into existing
  from public.processed_mutations
  where processed_mutations.owner_id = owner_id
    and processed_mutations.idempotency_key = mutation_idempotency_key
  for update;

  if existing.id is not null then
    return coalesce(existing.result, '{}'::jsonb);
  end if;

  select *
  into store_row
  from public.store_data
  where public.store_data.user_id = owner_id
    and public.store_data.store_id = 'default'
  for update;

  next_payload := coalesce(mutation_payload, '{}'::jsonb);
  if store_row.id is null then
    insert into public.store_data (user_id, store_id, payload, revision)
    values (owner_id, 'default', next_payload, 1)
    on conflict (user_id, store_id) do update
    set payload = excluded.payload,
        revision = public.store_data.revision + 1,
        updated_at = now();
  else
    update public.store_data
    set payload = next_payload,
        revision = public.store_data.revision + 1,
        updated_at = now()
    where id = store_row.id;
  end if;

  result := jsonb_build_object(
    'idempotency_key', mutation_idempotency_key,
    'operation', mutation_operation,
    'applied', true
  );

  insert into public.processed_mutations (
    owner_id, idempotency_key, operation, payload, result
  ) values (
    owner_id, mutation_idempotency_key, mutation_operation, next_payload, result
  );

  return result;
end;
$$;

create or replace function public.record_atomic_sale(
  idempotency_key text,
  sale_payload jsonb,
  candidate_pin text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  owner_id uuid := auth.uid();
  existing public.processed_mutations%rowtype;
  store_row public.store_data%rowtype;
  payload jsonb;
  sale_id text;
  item jsonb;
  product jsonb;
  quantity numeric;
  product_id text;
  remaining numeric;
  result jsonb;
begin
  if owner_id is null then
    raise exception 'Authentication required';
  end if;
  if idempotency_key is null or length(idempotency_key) = 0 then
    raise exception 'Idempotency key is required';
  end if;

  select *
  into existing
  from public.processed_mutations
  where processed_mutations.owner_id = owner_id
    and processed_mutations.idempotency_key = idempotency_key
  for update;
  if existing.id is not null then
    return coalesce(existing.result, '{}'::jsonb);
  end if;

  select *
  into store_row
  from public.store_data
  where public.store_data.user_id = owner_id
    and public.store_data.store_id = 'default'
  for update;

  payload := coalesce(store_row.payload, '{}'::jsonb);
  sale_id := coalesce(sale_payload->>'id', idempotency_key);

  for item in
    select value
    from jsonb_array_elements(coalesce(sale_payload->'items', '[]'::jsonb)) value
  loop
    product_id := item->>'productId';
    if product_id is not null and coalesce(item->>'isCustom', 'false') <> 'true' then
      quantity := greatest(coalesce((item->>'quantity')::numeric, 0), 0);
      select value
      into product
      from jsonb_array_elements(coalesce(payload->'products', '[]'::jsonb)) value
      where value->>'id' = product_id;
      if product is null then
        raise exception 'Product not found';
      end if;
      remaining := greatest(coalesce((product->>'stock')::numeric, 0) - quantity, 0);
      if coalesce((product->>'stock')::numeric, 0) < quantity then
        raise exception 'Insufficient stock';
      end if;
      payload := jsonb_set(
        payload,
        '{products}',
        coalesce((
          select jsonb_agg(
            case
              when value->>'id' = product_id then
                value || jsonb_build_object('stock', remaining)
              else value
            end
          )
          from jsonb_array_elements(coalesce(payload->'products', '[]'::jsonb)) value
        ), '[]'::jsonb)
      );
    end if;
  end loop;

  payload := jsonb_set(
    payload,
    '{sales}',
    coalesce(payload->'sales', '[]'::jsonb) || jsonb_build_array(sale_payload)
  );

  if coalesce(sale_payload->>'paymentMethod', 'cash') = 'cash' then
    payload := jsonb_set(
      payload,
      '{safeBalance}',
      to_jsonb(coalesce((payload->>'safeBalance')::numeric, 0)
        + coalesce((sale_payload->>'total')::numeric, 0))
    );
  else
    payload := jsonb_set(
      payload,
      '{debtsLedger}',
      coalesce(payload->'debtsLedger', '[]'::jsonb) ||
        jsonb_build_array(jsonb_build_object(
          'id', idempotency_key,
          'customerId', sale_payload->>'customerId',
          'action', 'invoice',
          'amount', sale_payload->>'total',
          'invoiceId', sale_id,
          'date', sale_payload->>'timestamp'
        ))
    );
  end if;

  if store_row.id is null then
    insert into public.store_data (user_id, store_id, payload, revision)
    values (owner_id, 'default', payload, 1);
  else
    update public.store_data
    set payload = payload,
        revision = public.store_data.revision + 1,
        updated_at = now()
    where id = store_row.id;
  end if;

  result := jsonb_build_object(
    'idempotency_key', idempotency_key,
    'sale_id', sale_id,
    'applied', true
  );
  insert into public.processed_mutations (
    owner_id, idempotency_key, operation, payload, result
  ) values (
    owner_id, idempotency_key, 'record_atomic_sale', sale_payload, result
  );
  return result;
end;
$$;

create or replace function public.record_atomic_return(
  idempotency_key text,
  return_payload jsonb,
  candidate_pin text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  owner_id uuid := auth.uid();
  existing public.processed_mutations%rowtype;
  store_row public.store_data%rowtype;
  payload jsonb;
  result jsonb;
begin
  if owner_id is null or not public.verify_action_pin(candidate_pin) then
    raise exception 'Invalid or locked action PIN';
  end if;
  if idempotency_key is null or length(idempotency_key) = 0 then
    raise exception 'Idempotency key is required';
  end if;

  select *
  into existing
  from public.processed_mutations
  where processed_mutations.owner_id = owner_id
    and processed_mutations.idempotency_key = idempotency_key
  for update;
  if existing.id is not null then
    return coalesce(existing.result, '{}'::jsonb);
  end if;

  select *
  into store_row
  from public.store_data
  where public.store_data.user_id = owner_id
    and public.store_data.store_id = 'default'
  for update;

  payload := coalesce(store_row.payload, '{}'::jsonb);
  payload := jsonb_set(
    payload,
    '{sales}',
    coalesce((
      select jsonb_agg(
        case
          when value->>'id' = return_payload->>'saleId' then
            value || jsonb_build_object(
              'returnedAt', return_payload->>'timestamp',
              'status', 'returned'
            )
          else value
        end
      )
      from jsonb_array_elements(coalesce(payload->'sales', '[]'::jsonb)) value
    ), '[]'::jsonb)
  );

  if store_row.id is null then
    insert into public.store_data (user_id, store_id, payload, revision)
    values (owner_id, 'default', payload, 1);
  else
    update public.store_data
    set payload = payload,
        revision = public.store_data.revision + 1,
        updated_at = now()
    where id = store_row.id;
  end if;

  result := jsonb_build_object(
    'idempotency_key', idempotency_key,
    'saleId', return_payload->>'saleId',
    'applied', true
  );
  insert into public.processed_mutations (
    owner_id, idempotency_key, operation, payload, result
  ) values (
    owner_id, idempotency_key, 'record_atomic_return', return_payload, result
  );
  return result;
end;
$$;

create or replace function public.record_atomic_purchase(
  idempotency_key text,
  purchase_payload jsonb,
  candidate_pin text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  owner_id uuid := auth.uid();
  existing public.processed_mutations%rowtype;
  store_row public.store_data%rowtype;
  payload jsonb;
  result jsonb;
begin
  if owner_id is null then
    raise exception 'Authentication required';
  end if;
  select *
  into existing
  from public.processed_mutations
  where processed_mutations.owner_id = owner_id
    and processed_mutations.idempotency_key = idempotency_key
  for update;
  if existing.id is not null then
    return coalesce(existing.result, '{}'::jsonb);
  end if;

  select *
  into store_row
  from public.store_data
  where public.store_data.user_id = owner_id
    and public.store_data.store_id = 'default'
  for update;
  payload := coalesce(store_row.payload, '{}'::jsonb);
  payload := jsonb_set(
    payload,
    '{purchases}',
    coalesce(payload->'purchases', '[]'::jsonb) || jsonb_build_array(purchase_payload)
  );

  if store_row.id is null then
    insert into public.store_data (user_id, store_id, payload, revision)
    values (owner_id, 'default', payload, 1);
  else
    update public.store_data
    set payload = payload,
        revision = public.store_data.revision + 1,
        updated_at = now()
    where id = store_row.id;
  end if;

  result := jsonb_build_object(
    'idempotency_key', idempotency_key,
    'applied', true
  );
  insert into public.processed_mutations (
    owner_id, idempotency_key, operation, payload, result
  ) values (
    owner_id, idempotency_key, 'record_atomic_purchase', purchase_payload, result
  );
  return result;
end;
$$;

create or replace function public.record_atomic_ledger(
  idempotency_key text,
  operation text,
  ledger_payload jsonb,
  candidate_pin text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  owner_id uuid := auth.uid();
  existing public.processed_mutations%rowtype;
  store_row public.store_data%rowtype;
  payload jsonb;
  result jsonb;
begin
  if owner_id is null then
    raise exception 'Authentication required';
  end if;
  if operation in ('debt', 'installment', 'safe') then
    if not public.verify_action_pin(candidate_pin) then
      raise exception 'Invalid or locked action PIN';
    end if;
  end if;
  select *
  into existing
  from public.processed_mutations
  where processed_mutations.owner_id = owner_id
    and processed_mutations.idempotency_key = idempotency_key
  for update;
  if existing.id is not null then
    return coalesce(existing.result, '{}'::jsonb);
  end if;

  select *
  into store_row
  from public.store_data
  where public.store_data.user_id = owner_id
    and public.store_data.store_id = 'default'
  for update;
  payload := coalesce(store_row.payload, '{}'::jsonb);

  if operation = 'safe' then
    payload := jsonb_set(
      payload,
      '{safeTransactions}',
      coalesce(payload->'safeTransactions', '[]'::jsonb) || jsonb_build_array(ledger_payload)
    );
  elsif operation = 'debt' then
    payload := jsonb_set(
      payload,
      '{debtsLedger}',
      coalesce(payload->'debtsLedger', '[]'::jsonb) || jsonb_build_array(ledger_payload)
    );
  elsif operation = 'installment' then
    payload := jsonb_set(
      payload,
      '{installments}',
      coalesce(payload->'installments', '[]'::jsonb) || jsonb_build_array(ledger_payload)
    );
  else
    raise exception 'Unsupported ledger operation';
  end if;

  if store_row.id is null then
    insert into public.store_data (user_id, store_id, payload, revision)
    values (owner_id, 'default', payload, 1);
  else
    update public.store_data
    set payload = payload,
        revision = public.store_data.revision + 1,
        updated_at = now()
    where id = store_row.id;
  end if;

  result := jsonb_build_object(
    'idempotency_key', idempotency_key,
    'operation', operation,
    'applied', true
  );
  insert into public.processed_mutations (
    owner_id, idempotency_key, operation, payload, result
  ) values (
    owner_id, idempotency_key, 'record_atomic_ledger:' || operation, ledger_payload, result
  );
  return result;
end;
$$;

revoke execute on function public.apply_store_mutation(text, text, jsonb) from public, anon;
grant execute on function public.apply_store_mutation(text, text, jsonb) to authenticated;
revoke execute on function public.record_atomic_sale(text, jsonb, text) from public, anon;
grant execute on function public.record_atomic_sale(text, jsonb, text) to authenticated;
revoke execute on function public.record_atomic_return(text, jsonb, text) from public, anon;
grant execute on function public.record_atomic_return(text, jsonb, text) to authenticated;
revoke execute on function public.record_atomic_purchase(text, jsonb, text) from public, anon;
grant execute on function public.record_atomic_purchase(text, jsonb, text) to authenticated;
revoke execute on function public.record_atomic_ledger(text, text, jsonb, text) from public, anon;
grant execute on function public.record_atomic_ledger(text, text, jsonb, text) to authenticated;

commit;
