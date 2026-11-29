-- ═══════════════════════════════════════════════════════════════
--  MAI GORO — Phase 15: list / delete a single PIN code
-- ═══════════════════════════════════════════════════════════════
--  Admin can remove ONE unsold token without clearing the batch.
--  Sold codes (used_at set) can never be deleted.
-- ═══════════════════════════════════════════════════════════════

create or replace function public.list_pin_codes(p_product_id uuid)
returns table (id uuid, code text, created_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.uid()::text, '') = '' or not public.is_admin() then
    raise exception 'Admin access required';
  end if;
  return query
    select c.id, c.code, c.created_at
      from public.pin_stock_codes c
     where c.product_id = p_product_id and c.used_at is null
     order by c.created_at, c.id;
end;
$$;
revoke all on function public.list_pin_codes(uuid) from public, anon;
grant execute on function public.list_pin_codes(uuid) to authenticated;

create or replace function public.delete_pin_code(p_id uuid)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_count integer;
begin
  if coalesce(auth.uid()::text, '') = '' or not public.is_admin() then
    raise exception 'Admin access required';
  end if;
  delete from public.pin_stock_codes where id = p_id and used_at is null;
  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$$;
revoke all on function public.delete_pin_code(uuid) from public, anon;
grant execute on function public.delete_pin_code(uuid) to authenticated;
