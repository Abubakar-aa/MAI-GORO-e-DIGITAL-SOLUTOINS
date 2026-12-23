-- ═══════════════════════════════════════════════════════════════
--  MAI GORO — Phase 25: retire Demographic Search + MOD IPE,
--  keep only IPE Clearance at ₦500
-- ═══════════════════════════════════════════════════════════════
-- Run in Supabase → SQL Editor → Run.
-- Rows are switched OFF instead of deleted so old verification history stays intact.

-- 1. Remove Demographic Search from the catalogue completely.
update public.verify_services
set active = false
where code = 'nin_demographics';

-- 2. Remove MOD IPE Clearance from the catalogue completely.
update public.verify_services
set active = false
where code = 'ipe_modification';

-- 3. Keep standard IPE Clearance available at ₦500.
update public.verify_services
set category    = 'ipe',
    name        = 'IPE Clearance',
    description = 'Clear a stuck NIN enrolment tracking ID (IPE).',
    field_kind  = 'tracking_id',
    price       = 500,
    active      = true
where code = 'ipe_clearance';

-- Confirmation check — nin_demographics and ipe_modification should be inactive,
-- and ipe_clearance should be the only active IPE Clearance product at 500.
select code, name, category, price, active
from public.verify_services
where code in ('nin_demographics', 'ipe_modification', 'ipe_clearance', 'nin_ipe_clearance')
order by code;
