-- ═══════════════════════════════════════════════════════════════
--  MAI GORO — Phase 11: Slip templates bucket
-- ═══════════════════════════════════════════════════════════════
--  Run in Supabase → SQL Editor → Run, then upload the 5 .jpg files
--  from the slip-templates folder into the new bucket via Storage.
-- ═══════════════════════════════════════════════════════════════

-- Private bucket: customers cannot browse the templates directly.
insert into storage.buckets (id, name, public)
values ('slip-templates', 'slip-templates', false)
on conflict (id) do nothing;

-- Only the service role (our edge function) may read templates.
-- (Supabase service role bypasses RLS, so no additional policy is needed.)

-- Confirmation query — should return one row:
select id, name, public from storage.buckets where id = 'slip-templates';
