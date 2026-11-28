-- ═══════════════════════════════════════════════════════════════
--  MAI GORO — Phase 10: Instant NIN/BVN slips (verify-slip)
-- ═══════════════════════════════════════════════════════════════
--  HOW TO RUN:
--  1. Supabase Dashboard → SQL Editor → paste this ENTIRE file → Run
--  2. supabase secrets set NAIJAVERIFY_API_KEY=dv_...
--     (skip if you already set it)
--  3. supabase functions deploy verify-slip
--  4. Test from the portal with your OWN NIN
-- ═══════════════════════════════════════════════════════════════

-- ─── 1. Service prices: ₦200 for BVN slips and the VNIN slip ────
update public.verify_services set price = 200 where code in ('bvn_premium_slip','bvn_standard_slip','vnin_slip');

-- ─── 2. Private slip storage ────────────────────────────────────
insert into storage.buckets (id, name, public) values ('slips','slips', false) on conflict (id) do nothing;

drop policy if exists "slip owners read own" on storage.objects;
create policy "slip owners read own" on storage.objects for select to authenticated
  using (bucket_id = 'slips' and (storage.foldername(name))[1] = auth.uid()::text);

-- ─── 3. Wallet charge for services (service-role ONLY) ──────────
--  Replaces the old client-callable charge path. Customers can NOT
--  execute this; only the verify-slip edge function (service role) can.
create or replace function public.service_charge(
  p_user_id      uuid,
  p_amount       numeric,
  p_service_code text,
  p_description  text
) returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before numeric;
  v_after  numeric;
begin
  -- Only the edge function's service role may charge wallets.
  if coalesce(current_setting('request.jwt.claims', true)::jsonb ->> 'role', '') <> 'service_role' then
    raise exception 'Not authorized';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Invalid amount';
  end if;

  -- Older accounts may predate the wallet-creation trigger.
  insert into public.wallets (user_id, balance) values (p_user_id, 0) on conflict (user_id) do nothing;

  select balance into v_before
  from public.wallets
  where user_id = p_user_id
  for update;

  if v_before is null then
    raise exception 'Wallet balance could not be loaded';
  end if;
  if v_before < p_amount then
    raise exception 'Insufficient wallet balance';
  end if;

  v_after := v_before - p_amount;
  update public.wallets set balance = v_after, updated_at = now() where user_id = p_user_id;

  insert into public.wallet_transactions (user_id, type, amount, balance_before, balance_after, service_code, status, description)
  values (p_user_id, 'service', p_amount, v_before, v_after, p_service_code, 'completed', p_description);

  return v_after;
end;
$$;

revoke all on function public.service_charge(uuid, numeric, text, text) from public, anon, authenticated;
grant execute on function public.service_charge(uuid, numeric, text, text) to service_role;
