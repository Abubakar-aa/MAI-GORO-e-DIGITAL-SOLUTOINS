-- MAI GORO - social publishing log for AI opportunities
-- Run this once in Supabase Dashboard -> SQL Editor AFTER phase20-ai-opportunities.sql.
--
-- One row is kept per opportunity and destination so the same opportunity is
-- never posted twice to the same Facebook Page or Telegram chat. Failed posts
-- are recorded with their error so they can be retried from the admin panel.
-- The AI worker and admin action use the service role; only admins can read.

create table if not exists public.opportunity_social_posts (
  id uuid primary key default gen_random_uuid(),
  slide_id uuid not null references public.slides(id) on delete cascade,
  platform text not null check (platform in ('facebook_page', 'telegram_channel', 'telegram_group')),
  destination text not null,
  status text not null default 'pending' check (status in ('pending', 'posted', 'failed')),
  external_id text,
  post_url text,
  error text,
  attempts integer not null default 0,
  posted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (slide_id, platform, destination)
);

create index if not exists opportunity_social_posts_slide_idx
  on public.opportunity_social_posts (slide_id);

create index if not exists opportunity_social_posts_status_idx
  on public.opportunity_social_posts (status);

drop trigger if exists opportunity_social_posts_touch_updated_at on public.opportunity_social_posts;
create trigger opportunity_social_posts_touch_updated_at
  before update on public.opportunity_social_posts
  for each row execute function public.touch_updated_at();

alter table public.opportunity_social_posts enable row level security;

drop policy if exists "opportunity social posts admin read" on public.opportunity_social_posts;
create policy "opportunity social posts admin read"
  on public.opportunity_social_posts
  for select
  to authenticated
  using (public.is_admin());

grant select on public.opportunity_social_posts to authenticated;
grant all on public.opportunity_social_posts to service_role;

-- Verify the table exists.
select column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and table_name = 'opportunity_social_posts'
order by ordinal_position;
