-- Mai Goro: Modification Menu catalog + C.A.C prices and descriptions.
-- Run this migration in the Supabase SQL editor AFTER phase8-run-this-migration.sql
-- (it needs the verify_services.category column from phase8) and before publishing
-- the portal UI, otherwise the Modification Menu group will be empty.
--
-- SPLIT RULE: the three NIN corrections need LIVE FACE CAPTURE at a branch, so
-- they are booked as BRANCH VISIT requests from portal-modification.html and no
-- NIN/BVN is collected online. The three BVN corrections are COMPLETED ONLINE:
-- the customer submits their BVN plus the correct details and the team
-- processes the correction remotely.

insert into public.verify_services
    (code, category, name, description, badge, field_kind, price, active)
values
    ('mod_nin_name', 'modification', 'Correction of Name NIN',
     'Branch visit required. NIN name correction needs live face capture and identity checks at a Mai Goro branch; it cannot be completed remotely.',
     'BRANCH VISIT', 'nin', 5000, true),
    ('mod_bvn_name', 'modification', 'Correction of Name BVN',
     'Completed online. Enter your BVN and the correct full name — no branch visit needed; our team processes the correction remotely.',
     'ONLINE', 'bvn', 7000, true),
    ('mod_nin_dob', 'modification', 'Correction of DOB NIN',
     'Branch visit required. NIN date-of-birth correction needs live face capture and identity checks at a Mai Goro branch; it cannot be completed remotely.',
     'BRANCH VISIT', 'nin', 60000, true),
    ('mod_bvn_dob', 'modification', 'Correction of DOB BVN',
     'Completed online. Enter your BVN and the correct date of birth — no branch visit needed; our team processes the correction remotely.',
     'ONLINE', 'bvn', 5000, true),
    ('mod_nin_phone', 'modification', 'Change of Phone Number NIN',
     'Branch visit required. NIN phone-number change needs live face capture and identity checks at a Mai Goro branch; it cannot be completed remotely.',
     'BRANCH VISIT', 'nin', 5000, true),
    ('mod_bvn_phone', 'modification', 'Change of Phone Number BVN',
     'Completed online. Enter your BVN and the new phone number — no branch visit needed; our team processes the correction remotely.',
     'ONLINE', 'bvn', 7000, true)
on conflict (code) do update set
    category = excluded.category,
    name = excluded.name,
    description = excluded.description,
    badge = excluded.badge,
    field_kind = excluded.field_kind,
    price = excluded.price,
    active = excluded.active;

-- Retire the previous generic modification entries to avoid duplicate options.
update public.verify_services
set active = false
where code in ('nin_modification', 'bvn_modification');

-- ── C.A.C services: agreed prices and the requirements each form collects ──
-- Business Name = 25,000 · Limited Company = 45,000 · Organisation = quoted
-- after review (price 0 renders as "Price on request" in the portal).
update public.verify_services
set price = 25000,
    description = 'Register a business name (BN) with the Corporate Affairs Commission. Requirements: two proposed names, proposer full name, NIN, phone number and nature of business. Attach your passport photograph and signature when you submit.'
where code = 'cac_business_name';

update public.verify_services
set price = 45000,
    description = 'Register a limited company (LTD) with the Corporate Affairs Commission. Requirements: two proposed names, director full name, director NIN, phone number and object of business. Attach your passport photograph and signature when you submit.'
where code = 'cac_company_ltd';

update public.verify_services
set price = 0,
    description = 'Incorporate an organisation or incorporated trustee with the Corporate Affairs Commission. Requirements: two proposed names, chairperson/trustee full name, NIN, phone number and registered address. Price is quoted after review; attach your passport photograph and signature when you submit.'
where code = 'cac_organization_registration';
