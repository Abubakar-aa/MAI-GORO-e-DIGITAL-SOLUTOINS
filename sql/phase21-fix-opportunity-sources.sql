-- MAI GORO — fix three official opportunity source URLs
-- Run this once in Supabase Dashboard → SQL Editor.
--
-- Why:
--   * nelfundstudentloan.ng does not resolve (NELFUND's real site is nelf.gov.ng).
--   * mtnfoundation.org does not resolve (MTN Foundation lives on mtn.ng/foundation).
--     We point directly at its scholarships page, which is smaller and more useful.
--   * neco.gov.ng is a JavaScript-only page, so the worker sees no readable text.
--     news.neco.gov.ng is the official server-rendered NECO news site.
--
-- This only updates the source allowlist. No opportunities are deleted or changed.

update public.opportunity_sources
set url = 'https://nelf.gov.ng/',
    notes = 'Nigerian Education Loan Fund — official student loan information.',
    last_error = null,
    last_checked_at = null
where url = 'https://nelfundstudentloan.ng/';

update public.opportunity_sources
set url = 'https://news.neco.gov.ng/',
    notes = 'National Examinations Council — official news and notices.',
    last_error = null,
    last_checked_at = null
where url = 'https://neco.gov.ng/'
   or url = 'https://www.neco.gov.ng/';

update public.opportunity_sources
set url = 'https://www.mtn.ng/foundation/scholarships/',
    notes = 'MTN Foundation — scholarship categories and application link.',
    last_error = null,
    last_checked_at = null
where url = 'https://www.mtnfoundation.org/'
   or url = 'https://www.mtn.ng/foundation/';

-- Show the updated allowlist.
select name, url, active, last_error
from public.opportunity_sources
order by name;
