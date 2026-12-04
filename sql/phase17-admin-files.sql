-- ═══════════════════════════════════════════════════════════════════════════
--  MAI GORO — Phase 17: Important file storage (admin only)
-- ═══════════════════════════════════════════════════════════════════════════
--  HOW TO RUN:
--   1. Supabase Dashboard → SQL Editor → paste this ENTIRE file → Run.
--   2. Open the admin panel → File Storage → upload a file.
--
--  What this creates:
--   • A PRIVATE storage bucket named `admin-files` (50MB per file, any type).
--   • A public.admin_files table that stores the title, category, notes,
--     original file name, size, and who uploaded it.
--   • RLS rules so ONLY administrators (public.is_admin()) can read, upload,
--     download, or delete these files.
--
--  Safe to run more than once. It does not touch wallets, orders, or balances.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── 1. Private storage bucket ─────────────────────────────────────────────
-- public = false: files are NOT reachable by URL. The admin page creates a
-- short-lived signed link each time somebody clicks Download.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('admin-files', 'admin-files', false, 52428800, null)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = null;

-- ─── 2. File metadata table ────────────────────────────────────────────────
create table if not exists public.admin_files (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  storage_path text not null unique,
  file_name text not null,
  mime_type text,
  size_bytes bigint,
  category text not null default 'general',
  notes text,
  uploaded_by uuid references auth.users(id) on delete set null,
  uploaded_by_email text,
  created_at timestamptz not null default now()
);

create index if not exists admin_files_created_idx
  on public.admin_files (created_at desc);

create index if not exists admin_files_category_idx
  on public.admin_files (category);

alter table public.admin_files enable row level security;

-- ─── 3. Table policies: administrators only ────────────────────────────────
drop policy if exists "admins read admin files" on public.admin_files;
create policy "admins read admin files"
  on public.admin_files for select
  using (public.is_admin());

drop policy if exists "admins insert admin files" on public.admin_files;
create policy "admins insert admin files"
  on public.admin_files for insert
  with check (public.is_admin());

drop policy if exists "admins update admin files" on public.admin_files;
create policy "admins update admin files"
  on public.admin_files for update
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "admins delete admin files" on public.admin_files;
create policy "admins delete admin files"
  on public.admin_files for delete
  using (public.is_admin());

-- ─── 4. Storage policies: administrators only ──────────────────────────────
drop policy if exists "admin files read" on storage.objects;
create policy "admin files read"
  on storage.objects for select to authenticated
  using (bucket_id = 'admin-files' and public.is_admin());

drop policy if exists "admin files insert" on storage.objects;
create policy "admin files insert"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'admin-files' and public.is_admin());

drop policy if exists "admin files update" on storage.objects;
create policy "admin files update"
  on storage.objects for update to authenticated
  using (bucket_id = 'admin-files' and public.is_admin())
  with check (bucket_id = 'admin-files' and public.is_admin());

drop policy if exists "admin files delete" on storage.objects;
create policy "admin files delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'admin-files' and public.is_admin());

-- ─── 5. Confirmation ───────────────────────────────────────────────────────
-- Should return one row with public = false:
select id, name, public, file_size_limit
from storage.buckets
where id = 'admin-files';
