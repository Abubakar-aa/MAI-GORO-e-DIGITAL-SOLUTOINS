-- ═══════════════════════════════════════════════════════════════
--  MAI GORO — Phase 26: S8V Personalization + Express Personalization
-- ═══════════════════════════════════════════════════════════════
-- Run in Supabase → SQL Editor → Run.
-- Personalization Services stays at ₦200. Express Personalization is ₦350.

update public.verify_services
set category = 'nin',
    name = 'Personalization Services',
    description = 'Submit an NIN personalization request using a tracking ID.',
    field_kind = 'tracking_id',
    price = 200,
    active = true
where code = 'nin_ipe_clearance';

insert into public.verify_services
  (code, category, name, description, badge, field_kind, price, active)
values
  ('nin_personalization_express', 'nin', 'Express Personalization',
   'Submit an express NIN personalization request using a tracking ID.',
   'EXPRESS', 'tracking_id', 350, true)
on conflict (code) do update set
  category = excluded.category,
  name = excluded.name,
  description = excluded.description,
  badge = excluded.badge,
  field_kind = excluded.field_kind,
  price = excluded.price,
  active = true;

-- Confirmation check.
select code, name, category, price, active
from public.verify_services
where code in ('nin_ipe_clearance', 'nin_personalization_express', 'ipe_clearance')
order by code;
