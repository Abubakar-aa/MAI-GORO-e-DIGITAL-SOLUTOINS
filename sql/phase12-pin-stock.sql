-- ═══════════════════════════════════════════════════════════════
--  MAI GORO — Phase 12: PIN code pool + instant wallet purchase
-- ═══════════════════════════════════════════════════════════════
--  The business buys PINs from official providers and resells them.
--  Paste the actual tokens into Admin -> PIN Stock. Each code is
--  stored once; a purchase takes one code and delivers it instantly
--  to the customer — no admin approval step.
--  stock_count always mirrors the number of available codes.
--  Safe to re-run (idempotent).
-- ═══════════════════════════════════════════════════════════════

-- ─── 1. Stock count on products ─────────────────────────────────
alter table public.pin_products
  add column if not exists stock_count integer not null default 0;

-- ─── 2. Code pool ───────────────────────────────────────────────
create table if not exists public.pin_stock_codes (
  id         uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.pin_products(id) on delete cascade,
  code       text not null,
  status     text not null default 'available'
             check (status in ('available', 'sold')),
  order_id   uuid references public.pin_orders(id) on delete set null,
  created_at timestamptz not null default now(),
  sold_at    timestamptz
);

create unique index if not exists pin_stock_codes_unique
  on public.pin_stock_codes (product_id, code);
create index if not exists pin_stock_codes_available
  on public.pin_stock_codes (product_id, status, created_at);

alter table public.pin_stock_codes enable row level security;
drop policy if exists "admins manage pin codes" on public.pin_stock_codes;
create policy "admins manage pin codes" on public.pin_stock_codes
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ─── 3. Admin: paste codes into the pool ────────────────────────
--  One code per line (commas/semicolons also work). Duplicates are
--  ignored. stock_count is recalculated from the pool every time.
create or replace function public.add_pin_codes(
  p_product_id uuid,
  p_codes      text
) returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_added integer;
begin
  if coalesce(auth.uid()::text, '') = '' or not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  with incoming as (
    select distinct btrim(token) as code
    from regexp_split_to_table(coalesce(p_codes, ''), E'[\\n\\r,;]+') as token
    where btrim(token) <> ''
  ), inserted as (
    insert into public.pin_stock_codes (product_id, code)
    select p_product_id, code from incoming
    on conflict (product_id, code) do nothing
    returning 1
  )
  select count(*) into v_added from inserted;

  update public.pin_products
    set stock_count = (
      select count(*) from public.pin_stock_codes
      where product_id = p_product_id and status = 'available'
    )
    where id = p_product_id;

  return v_added;
end;
$$;

revoke all on function public.add_pin_codes(uuid, text) from public, anon;
grant execute on function public.add_pin_codes(uuid, text) to authenticated;

-- ─── 4. Customer: buy and receive the code instantly ───────────
--  Atomic: lock codes + wallet, charge, mark codes sold, create an
--  APPROVED order carrying the delivered codes. No admin step.
create or replace function public.buy_pin(
  p_product_id uuid,
  p_quantity   integer
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user     uuid := auth.uid();
  v_product  public.pin_products%rowtype;
  v_total    numeric;
  v_before   numeric;
  v_after    numeric;
  v_ref      text;
  v_email    text;
  v_name     text;
  v_phone    text;
  v_order_id uuid;
  v_ids      uuid[];
  v_codes    text[];
begin
  if v_user is null then
    raise exception 'Please sign in to buy a PIN';
  end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 100 then
    raise exception 'Quantity must be between 1 and 100';
  end if;

  select * into v_product from public.pin_products where id = p_product_id for update;
  if not found then
    raise exception 'This PIN product no longer exists';
  end if;
  if not v_product.active then
    raise exception 'This PIN is not available right now';
  end if;
  if coalesce(v_product.stock_count, 0) < p_quantity then
    raise exception 'Not enough PINs in stock';
  end if;

  -- Pick real codes, locked so two customers never get the same token.
  with picked as (
    select id, code, created_at
    from public.pin_stock_codes
    where product_id = p_product_id and status = 'available'
    order by created_at, id
    limit p_quantity
    for update skip locked
  )
  select coalesce(array_agg(id order by created_at, id), '{}'::uuid[]),
         coalesce(array_agg(code order by created_at, id), '{}'::text[])
    into v_ids, v_codes
    from picked;

  if coalesce(array_length(v_codes, 1), 0) < p_quantity then
    raise exception 'Not enough PIN codes loaded. Please try again later.';
  end if;

  v_total := v_product.price * p_quantity;

  insert into public.wallets (user_id, balance) values (v_user, 0)
    on conflict (user_id) do nothing;
  select balance into v_before from public.wallets where user_id = v_user for update;
  if v_before is null or v_before < v_total then
    raise exception 'Insufficient wallet balance — please fund your wallet first';
  end if;

  v_after := v_before - v_total;
  update public.wallets set balance = v_after, updated_at = now() where user_id = v_user;

  insert into public.wallet_transactions
    (user_id, type, amount, balance_before, balance_after, service_code, status, description)
  values
    (v_user, 'service', v_total, v_before, v_after, v_product.exam, 'completed',
     'Bought ' || v_product.name || ' x ' || p_quantity);

  update public.pin_products
    set stock_count = stock_count - p_quantity
    where id = p_product_id;

  select email,
         coalesce(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name', ''),
         coalesce(raw_user_meta_data->>'phone', raw_user_meta_data->>'phone_number', '')
    into v_email, v_name, v_phone
    from auth.users where id = v_user;

  v_ref := 'MG-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 12));
  insert into public.pin_orders
    (order_code, user_id, user_email, product_id, product_name, quantity, amount,
     status, customer_name, customer_phone, customer_note, delivered_codes)
  values
    (v_ref, v_user, v_email, p_product_id, v_product.name, p_quantity, v_total,
     'approved', nullif(v_name, ''), nullif(v_phone, ''),
     'Paid from wallet — PIN delivered instantly.', array_to_string(v_codes, E'\n'))
  returning id into v_order_id;

  update public.pin_stock_codes
    set status = 'sold', order_id = v_order_id, sold_at = now()
    where id = any(v_ids);

  return jsonb_build_object(
    'ok', true,
    'order_code', v_ref,
    'product_name', v_product.name,
    'quantity', p_quantity,
    'amount', v_total,
    'balance', v_after,
    'stock_left', v_product.stock_count - p_quantity,
    'codes', to_jsonb(v_codes),
    'delivered_codes', array_to_string(v_codes, E'\n')
  );
end;
$$;

revoke all on function public.buy_pin(uuid, integer) from public, anon;
grant execute on function public.buy_pin(uuid, integer) to authenticated;
