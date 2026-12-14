-- MAI GORO — enable the 6-hour AI opportunity schedule
-- Run this once in Supabase Dashboard → SQL Editor.
--
-- BEFORE running:
--   1. Replace PASTE_YOUR_CRON_SECRET_HERE below with the exact CRON_SECRET
--      value from Supabase → Project Settings → Edge Functions → Secrets.
--   2. Do not save or commit this file after pasting the real secret.
--
-- This creates/updates the Vault secret and schedules the function at
-- 00:00, 06:00, 12:00 and 18:00 UTC. It does not delete any opportunities.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 1. Create or update the Vault secret used by the schedule.
do $$
declare
  secret_id uuid;
begin
  select id into secret_id
  from vault.secrets
  where name = 'opportunity_cron_secret';

  if secret_id is null then
    perform vault.create_secret(
      'PASTE_YOUR_CRON_SECRET_HERE',
      'opportunity_cron_secret',
      'x-cron-secret for the MAI GORO opportunity agent'
    );
  else
    perform vault.update_secret(
      secret_id,
      'PASTE_YOUR_CRON_SECRET_HERE',
      'opportunity_cron_secret',
      'x-cron-secret for the MAI GORO opportunity agent'
    );
  end if;
end;
$$;

-- 2. Remove an old schedule if it exists.
do $$
begin
  if exists (
    select 1 from cron.job
    where jobname = 'mai-goro-opportunity-agent'
  ) then
    perform cron.unschedule('mai-goro-opportunity-agent');
  end if;
end;
$$;

-- 3. Run every 6 hours. The 120-second timeout lets the AI finish.
select cron.schedule(
  'mai-goro-opportunity-agent',
  '0 */6 * * *',
  $$
  select net.http_post(
    url := 'https://ojulosctgnieeepaiomz.supabase.co/functions/v1/opportunity-agent',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (
        select decrypted_secret
        from vault.decrypted_secrets
        where name = 'opportunity_cron_secret'
      )
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
  $$
);

-- 4. Verify the schedule.
select jobid, jobname, schedule, active
from cron.job
where jobname = 'mai-goro-opportunity-agent';

-- 5. Optional: trigger it once now and check the latest run log.
-- select net.http_post(
--   url := 'https://ojulosctgnieeepaiomz.supabase.co/functions/v1/opportunity-agent',
--   headers := jsonb_build_object(
--     'Content-Type', 'application/json',
--     'x-cron-secret', (
--       select decrypted_secret
--       from vault.decrypted_secrets
--       where name = 'opportunity_cron_secret'
--     )
--   ),
--   body := '{}'::jsonb,
--   timeout_milliseconds := 120000
-- );
--
-- select started_at, status, sources_checked, items_found, inserted, updated, errors
-- from public.opportunity_runs
-- order by started_at desc
-- limit 3;
