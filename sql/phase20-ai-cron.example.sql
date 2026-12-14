-- MAI GORO — optional schedule for the AI opportunity agent
-- Run this AFTER:
--   1. sql/phase20-ai-opportunities.sql
--   2. deploying supabase/functions/opportunity-agent
--
-- It uses pg_cron + pg_net and keeps the header secret in Supabase Vault.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 1. Create the vault secret once. Replace the value with a long random string.
--    Keep this value equal to the CRON_SECRET Edge Function secret.
-- select vault.create_secret(
--   'REPLACE_WITH_A_LONG_RANDOM_SECRET',
--   'opportunity_cron_secret',
--   'x-cron-secret for the MAI GORO opportunity agent'
-- );

-- 2. Remove an old schedule if it exists.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'mai-goro-opportunity-agent') then
    perform cron.unschedule('mai-goro-opportunity-agent');
  end if;
end;
$$;

-- 3. Run every 6 hours.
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

-- Check the schedule:
-- select jobid, jobname, schedule, active from cron.job
-- where jobname = 'mai-goro-opportunity-agent';
