-- ═══════════════════════════════════════════════════════════════
--  MAI GORO — Phase 13: PIN code pool (instant delivery)
-- ═══════════════════════════════════════════════════════════════
--  Paste the codes you bought from your provider into the admin
--  panel. Each purchase now takes the next unused code and gives
--  it to the customer immediately — no admin approval step.
--  Safe to re-run.
-- ═══════════════════════════════════════════════════════════════

-- ─── 1. Code pool ──────────────────────────────────────────────
create table if not exists public.pin_stock_codes (
  id         uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.pin_products(id) on delete cascade,
  code       text not null,
  used_at    timestamptz,
  used_by    uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists pin_stock_codes_unique
  on public.pin_stock_codes (product_id, code);
create index if not exists pin_stock_codes_available
  on public.pin_stock_codes (product_id, used_at, created_at);

alter table public.pin_stock_codes enable row level security;

-- ─── 2. Keep stock_count in sync with the unused code pool ─────
create or replace function public.sync_pin_stock_count()
returns trigger language plpgsql set search_path = public as $$
declare
  v_product uuid;
begin
  v_product := coalesce(new.product_id, old.product_id);
  update public.pin_products
     set stock_count = (select count(*) from public.pin_stock_codes
                         where product_id = v_product and used_at is null)
   where id = v_product;
  return null;
end;
$$;

drop trigger if exists pin_codes_stock_sync on public.pin_stock_codes;
create trigger pin_codes_stock_sync
  after insert or delete or update of used_at on public.pin_stock_codes
  for each row execute function public.sync_pin_stock_count();

-- ─── 3. Admin: add a batch of codes ────────────────────────────
create or replace function public.add_pin_codes(
  p_product_id uuid,
  p_codes      text
) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_added integer;
begin
  if coalesce(auth.uid()::text, '') = '' or not public.is_admin() then
    raise exception 'Admin access required';
  end if;
  insert into public.pin_stock_codes (product_id, code)
  select p_product_id, trim(c)
    from regexp_split_to_table(coalesce(p_codes, ''), E'[\\r\\n,;]+') as c
   where trim(c) <> ''
  on conflict (product_id, code) do nothing;
  get diagnostics v_added = row_count;
  return v_added;
end;
$$;
revoke all on function public.add_pin_codes(uuid, text) from public, anon;
grant execute on function public.add_pin_codes(uuid, text) to authenticated;

-- ─── 4. Admin: clear unused codes for a product ────────────────
create or replace function public.clear_pin_codes(p_product_id uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_removed integer;
begin
  if coalesce(auth.uid()::text, '') = '' or not public.is_admin() then
    raise exception 'Admin access required';
  end if;
  delete from public.pin_stock_codes
   where product_id = p_product_id and used_at is null;
  get diagnostics v_removed = row_count;
  return v_removed;
end;
$$;
revoke all on function public.clear_pin_codes(uuid) from public, anon;
grant execute on function public.clear_pin_codes(uuid) to authenticated;

-- ─── 5. Buy a PIN — charge wallet, assign a code, deliver now ──
create or replace function public.buy_pin(
  p_product_id uuid,
  p_quantity   integer
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_user     uuid := auth.uid();
  v_product  public.pin_products%rowtype;
  v_total    numeric;
  v_before   numeric;
  v_after    numeric;
  v_code     text;
  v_email    text;
  v_name     text;
  v_phone    text;
  v_codes    text[] := '{}';
  v_ids      uuid[] := '{}';
  v_row      record;
  v_left     integer;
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

  -- Reserve the next unused codes (SKIP LOCKED = another buyer cannot take them).
  for v_row in
    select id, code from public.pin_stock_codes
     where product_id = p_product_id and used_at is null
     order by created_at, id
     for update skip locked
     limit p_quantity
  loop
    v_ids := v_ids || v_row.id;
    v_codes := v_codes || v_row.code;
  end loop;
  if coalesce(array_length(v_codes, 1), 0) < p_quantity then
    raise exception 'No PIN codes available for this exam right now';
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

  update public.pin_stock_codes
     set used_at = now(), used_by = v_user
   where id = any(v_ids);

  select email,
         coalesce(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name', ''),
         coalesce(raw_user_meta_data->>'phone', raw_user_meta_data->>'phone_number', '')
    into v_email, v_name, v_phone
    from auth.users where id = v_user;

  v_code := 'MG-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 12));
  insert into public.pin_orders
    (order_code, user_id, user_email, product_id, product_name, quantity, amount,
     status, customer_name, customer_phone, customer_note, delivered_codes)
  values
    (v_code, v_user, v_email, p_product_id, v_product.name, p_quantity, v_total,
     'approved', nullif(v_name, ''), nullif(v_phone, ''),
     'Paid from wallet — PIN delivered instantly.', array_to_string(v_codes, E'\n'));

  select count(*) into v_left from public.pin_stock_codes
   where product_id = p_product_id and used_at is null;

  return jsonb_build_object(
    'ok', true,
    'order_code', v_code,
    'product_name', v_product.name,
    'quantity', p_quantity,
    'amount', v_total,
    'balance', v_after,
    'stock_left', v_left,
    'delivered_codes', array_to_string(v_codes, E'\n')
  );
end;
$$;
revoke all on function public.buy_pin(uuid, integer) from public, anon;
grant execute on function public.buy_pin(uuid, integer) to authenticated;
