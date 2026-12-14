-- MAI GORO — Opportunity cards for the public homepage
-- Run once in Supabase Dashboard → SQL Editor before publishing new cards
-- from the admin panel. Existing flyer records are preserved.

alter table public.slides
  add column if not exists category text not null default 'Announcement',
  add column if not exists summary text,
  add column if not exists eligibility text,
  add column if not exists deadline date,
  add column if not exists status text not null default 'review',
  add column if not exists source_url text,
  add column if not exists featured boolean not null default false;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.slides'::regclass
      and conname = 'slides_status_check'
  ) then
    alter table public.slides
      add constraint slides_status_check
      check (status in ('open', 'closed', 'review'));
  end if;
end;
$$;

create index if not exists slides_featured_created_idx
  on public.slides (featured desc, created_at desc);

-- Verify the new fields are present.
select column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and table_name = 'slides'
  and column_name in ('category', 'summary', 'eligibility', 'deadline', 'status', 'source_url', 'featured')
order by column_name;
