-- MAI GORO — AI opportunity management
-- Run this once in Supabase Dashboard → SQL Editor AFTER phase19-opportunities.sql.
--
-- What this adds:
--   * review status, confidence, source hash and verification timestamps on slides
--   * an official-source allowlist table used by the AI worker
--   * a run log so you can see what the AI checked and what it changed
--   * automatic close/archive of expired opportunities (no hard delete)
--
-- The AI worker is supabase/functions/opportunity-agent/index.ts.
-- Setup instructions: supabase/functions/opportunity-agent/README.md

-- ─────────────────────────────────────────────────────────────
-- 1. Add AI/review columns to the existing slides table
-- ─────────────────────────────────────────────────────────────
alter table public.slides
  add column if not exists organization text,
  add column if not exists location text,
  add column if not exists fee text,
  add column if not exists how_to_apply text,
  add column if not exists review_status text not null default 'approved',
  add column if not exists reviewed_by text,
  add column if not exists reviewed_at timestamptz,
  add column if not exists ai_confidence numeric(4,3),
  add column if not exists source_hash text,
  add column if not exists last_verified_at timestamptz,
  add column if not exists archived_at timestamptz,
  add column if not exists ai_metadata jsonb,
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.slides'::regclass
      and conname = 'slides_review_status_check'
  ) then
    alter table public.slides
      add constraint slides_review_status_check
      check (review_status in ('pending', 'approved', 'rejected'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.slides'::regclass
      and conname = 'slides_ai_confidence_check'
  ) then
    alter table public.slides
      add constraint slides_ai_confidence_check
      check (ai_confidence is null or (ai_confidence >= 0 and ai_confidence <= 1));
  end if;
end;
$$;

create unique index if not exists slides_source_hash_key
  on public.slides (source_hash)
  where source_hash is not null;

create index if not exists slides_review_status_idx
  on public.slides (review_status, archived_at, status, deadline);

create index if not exists slides_last_verified_idx
  on public.slides (last_verified_at desc);

-- Keep updated_at current on every change.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists slides_touch_updated_at on public.slides;
create trigger slides_touch_updated_at
  before update on public.slides
  for each row execute function public.touch_updated_at();

-- ─────────────────────────────────────────────────────────────
-- 2. Official source allowlist
-- ─────────────────────────────────────────────────────────────
create table if not exists public.opportunity_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  url text not null unique,
  feed_type text not null default 'html'
    check (feed_type in ('html', 'rss')),
  category_default text,
  trusted boolean not null default false,
  active boolean not null default true,
  check_interval_hours integer not null default 12
    check (check_interval_hours between 1 and 168),
  notes text,
  last_checked_at timestamptz,
  last_success_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists opportunity_sources_active_idx
  on public.opportunity_sources (active, last_checked_at);

drop trigger if exists opportunity_sources_touch_updated_at on public.opportunity_sources;
create trigger opportunity_sources_touch_updated_at
  before update on public.opportunity_sources
  for each row execute function public.touch_updated_at();

-- ─────────────────────────────────────────────────────────────
-- 3. Run log
-- ─────────────────────────────────────────────────────────────
create table if not exists public.opportunity_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running'
    check (status in ('running', 'completed', 'failed')),
  triggered_by text,
  sources_checked integer not null default 0,
  items_found integer not null default 0,
  inserted integer not null default 0,
  updated integer not null default 0,
  skipped integer not null default 0,
  errors integer not null default 0,
  error text,
  details jsonb
);

create index if not exists opportunity_runs_started_idx
  on public.opportunity_runs (started_at desc);

-- ─────────────────────────────────────────────────────────────
-- 4. Close expired opportunities and archive old closed items
--    Nothing is hard-deleted. Archived rows stay in the database
--    for audit and can be restored by an admin.
-- ─────────────────────────────────────────────────────────────
create or replace function public.close_expired_opportunities()
returns table(closed_count integer, archived_count integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  closed_total integer := 0;
  archived_total integer := 0;
begin
  update public.slides
    set status = 'closed'
    where status <> 'closed'
      and deadline is not null
      and deadline < current_date;
  get diagnostics closed_total = row_count;

  update public.slides
    set archived_at = now()
    where archived_at is null
      and status = 'closed'
      and (
        (deadline is not null and deadline < current_date - interval '30 days')
        or (deadline is null and created_at < now() - interval '90 days')
      );
  get diagnostics archived_total = row_count;

  return query select closed_total, archived_total;
end;
$$;

revoke all on function public.close_expired_opportunities() from public;
grant execute on function public.close_expired_opportunities() to service_role;

-- ─────────────────────────────────────────────────────────────
-- 5. Row-level security
-- ─────────────────────────────────────────────────────────────
-- The public website may only read approved, non-archived slides.
-- Admins still see everything through the existing "slides admin write" policy.
do $$
begin
  if to_regclass('public.slides') is not null then
    alter table public.slides enable row level security;

    drop policy if exists "slides public read" on public.slides;
    create policy "slides public read"
      on public.slides for select
      using (review_status = 'approved' and archived_at is null);
  end if;
end;
$$;

alter table public.opportunity_sources enable row level security;
alter table public.opportunity_runs enable row level security;

drop policy if exists "opportunity sources admin" on public.opportunity_sources;
create policy "opportunity sources admin"
  on public.opportunity_sources
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "opportunity runs admin read" on public.opportunity_runs;
create policy "opportunity runs admin read"
  on public.opportunity_runs
  for select
  to authenticated
  using (public.is_admin());

-- ─────────────────────────────────────────────────────────────
-- 6. Starting allowlist (review-first: trusted = false)
--    Edit these in Admin → Opportunities → AI Sources.
--    Only official sources belong here.
-- ─────────────────────────────────────────────────────────────
insert into public.opportunity_sources
  (name, url, feed_type, category_default, trusted, active, notes)
values
  ('NELFUND', 'https://nelf.gov.ng/', 'html', 'Scholarship', false, true,
   'Nigerian Education Loan Fund — official student loan information.'),
  ('Federal Ministry of Education', 'https://education.gov.ng/', 'html', 'Scholarship', false, true,
   'Federal Ministry of Education — scholarships and education notices.'),
  ('NYSC', 'https://www.nysc.gov.ng/', 'html', 'Government application', false, true,
   'National Youth Service Corps — official announcements.'),
  ('JAMB', 'https://www.jamb.gov.ng/', 'html', 'Government application', false, true,
   'Joint Admissions and Matriculation Board — official updates.'),
  ('NECO', 'https://news.neco.gov.ng/', 'html', 'Government application', false, true,
   'National Examinations Council — official news and notices.'),
  ('NITDA', 'https://nitda.gov.ng/', 'html', 'Training', false, true,
   'National Information Technology Development Agency — training and programmes.'),
  ('SMEDAN', 'https://smedan.gov.ng/', 'html', 'Grant', false, true,
   'Small and Medium Enterprises Development Agency of Nigeria — grants and support.'),
  ('Bank of Industry', 'https://www.boi.ng/', 'html', 'Grant', false, true,
   'Bank of Industry — SME funding and support programmes.'),
  ('TETFund', 'https://tetfund.gov.ng/', 'html', 'Grant', false, true,
   'Tertiary Education Trust Fund — official notices.'),
  ('MTN Foundation', 'https://www.mtn.ng/foundation/scholarships/', 'html', 'Scholarship', false, true,
   'MTN Foundation — scholarship categories and application link.')
on conflict (url) do nothing;

-- ─────────────────────────────────────────────────────────────
-- 7. Verification query
-- ─────────────────────────────────────────────────────────────
select column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and table_name = 'slides'
  and column_name in (
    'organization', 'location', 'fee', 'how_to_apply',
    'review_status', 'reviewed_by', 'reviewed_at', 'ai_confidence',
    'source_hash', 'last_verified_at', 'archived_at', 'ai_metadata', 'updated_at'
  )
order by column_name;
