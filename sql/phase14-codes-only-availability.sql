-- ═══════════════════════════════════════════════════════════════
--  MAI GORO — Phase 14: availability comes ONLY from pasted codes
-- ═══════════════════════════════════════════════════════════════
--  Removes the manual stock setter and blocks hand-editing of
--  stock_count. The only way to make a PIN show "Available" is to
--  paste the actual PIN codes in Admin → PIN Stock & Codes.
--  Safe to re-run.
-- ═══════════════════════════════════════════════════════════════

-- ─── 1. Remove the manual stock setter entirely ────────────────
drop function if exists public.set_pin_stock(uuid, integer);

-- ─── 2. Only the code-sync function may update stock_count ─────
create or replace function public.sync_pin_stock_count()
returns trigger language plpgsql set search_path = public as $$
declare
  v_product uuid;
begin
  v_product := coalesce(new.product_id, old.product_id);
  perform set_config('app.pin_stock_sync', '1', true);
  update public.pin_products
     set stock_count = (select count(*) from public.pin_stock_codes
                         where product_id = v_product and used_at is null)
   where id = v_product;
  return null;
end;
$$;

create or replace function public.guard_pin_stock_count()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.stock_count is distinct from old.stock_count
     and coalesce(current_setting('app.pin_stock_sync', true), '') <> '1' then
    raise exception 'PIN availability is set by adding PIN codes in the admin panel only';
  end if;
  return new;
end;
$$;

drop trigger if exists pin_stock_guard on public.pin_products;
create trigger pin_stock_guard
  before update of stock_count on public.pin_products
  for each row execute function public.guard_pin_stock_count();

-- ─── 3. Correct any hand-set counts to match the real code pool ─
do $$
begin
  perform set_config('app.pin_stock_sync', '1', true);
  update public.pin_products p
     set stock_count = (select count(*) from public.pin_stock_codes c
                         where c.product_id = p.id and c.used_at is null);
end $$;
