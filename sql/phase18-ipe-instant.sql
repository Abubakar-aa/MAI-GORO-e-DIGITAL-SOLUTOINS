-- ═══════════════════════════════════════════════════════════════
--  MAI GORO — Phase 18: Instant IPE clearance
-- ═══════════════════════════════════════════════════════════════
--  Run this in Supabase → SQL Editor before deploying verify-ipe.
--
--  It creates the standard "IPE Clearance" service used by the portal and
--  makes sure the existing MOD IPE service is ready for the same flow.
--
--  Prices are the CUSTOMER prices. Change them in Table Editor →
--  verify_services if you want a different margin.
--  Provider cost from Arewa Smart: IPE ₦800. Check your Arewa dashboard for
--  the current Modification IPE cost (you quoted ₦450).
-- ═══════════════════════════════════════════════════════════════

insert into public.verify_services
  (code, category, name, description, badge, field_kind, price, active)
values
  ('ipe_clearance', 'ipe', 'IPE Clearance',
   'Clear a stuck NIN enrolment tracking ID (IPE).',
   'CLEARANCE', 'tracking_id', 1500, true)
on conflict (code) do update set
  category    = excluded.category,
  name        = excluded.name,
  description = excluded.description,
  badge       = excluded.badge,
  field_kind  = excluded.field_kind,
  active      = true;
-- Price is intentionally NOT overwritten on conflict, so a price you set
-- manually in Table Editor is preserved when this file is re-run.

-- Keep the MOD IPE row visible and usable by the same edge function.
-- Customer price: ₦500 as requested. Double-check the current Arewa cost in
-- your dashboard before going live.
update public.verify_services
set category = 'ipe',
    field_kind = 'tracking_id',
    price = 500,
    active = true
where code = 'ipe_modification';

-- Sanity check — should show IPE Clearance and MOD IPE Clearance.
select code, category, name, price, active
from public.verify_services
where category = 'ipe'
order by code;
