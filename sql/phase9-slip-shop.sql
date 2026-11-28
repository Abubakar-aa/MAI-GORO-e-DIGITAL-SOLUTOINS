-- ─────────────────────────────────────────────────────────────────────────
-- prices updated Nov 2026: VNIN and BVN slips are ₦200 (was ₦300) — the
-- customer wallet now pays naijaverify per generation (instant mode).
-- ─────────────────────────────────────────────────────────────────────────
-- ═══ Phase 9 · NIN/BVN slip shop (Oct 2026) ═══════════════════════════
-- Run once in the Supabase SQL Editor. Safe to re-run (upserts + updates).
-- The portal now sells slips from one panel per identity: NIN slips show a
-- lookup toggle (NIN number / Phone number / Demography), BVN slips ask only
-- for the 11-digit BVN. Prices below are the storefront prices agreed with
-- the screenshots: NIN Premium/Standard/Regular ₦150, VNIN ₦200,
-- BVN Premium/Standard ₦200.

-- 1. The slip rows the shop needs but the catalogue never had.
insert into public.verify_services (code, category, name, description, badge, field_kind, price, active) values
  ('nin_regular_slip',  'nin', 'NIN Regular Slip',  'Print the regular NIN slip.',  'SLIP', 'nin', 150, true),
  ('vnin_slip',         'nin', 'VNIN Slip',         'Print the virtual NIN (vNIN) slip.', 'SLIP', 'nin', 200, true),
  ('bvn_standard_slip', 'bvn', 'BVN Standard Slip', 'Print the standard BVN slip.', 'SLIP', 'bvn', 200, true)
on conflict (code) do update set
  name        = excluded.name,
  description = excluded.description,
  price       = excluded.price,
  active      = excluded.active;

-- 2. Slip shop prices on the slips that already existed.
update public.verify_services set price = 150 where code = 'nin_premium_slip';
update public.verify_services set price = 150 where code = 'nin_standard_slip';
update public.verify_services set price = 200 where code = 'bvn_premium_slip';

-- 3. The retired per-variant lookups — the slip shop's lookup toggle
--    (NIN number / Phone number / Demography) replaces all four.
update public.verify_services set active = false
where code in ('nin_search_v3','nin_search_v4','nin_search_v5','nin_by_phone_v3');

-- 4. The tracking-ID card is now "Personalization Services" at ₦200.
update public.verify_services
set name        = 'Personalization Services',
    description = 'Submit your tracking ID for personalization.',
    price       = 200
where code = 'nin_ipe_clearance';

-- 5. JAMB Profile & PIN is no longer offered (dropped Oct 2026).
delete from public.verify_services where code = 'jamb_pin_profile';
