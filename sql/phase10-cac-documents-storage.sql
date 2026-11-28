-- Mai Goro: C.A.C documents storage (passport photograph + signature uploads).
-- Run this in the Supabase SQL editor AFTER phase8-run-this-migration.sql
-- (it uses public.is_admin(), which the live project already has from phase2b).
--
-- The C.A.C request forms on portal-cac.html upload the customer's passport
-- photograph and signature to this PRIVATE bucket before the request row is
-- inserted. The storage paths are saved in verify_requests.extra_details as
-- passport_photo_path / signature_path, and the admin panel turns them into
-- one-hour signed links in Admin → Verify Requests.
--
-- Safe to run more than once.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cac-documents', 'cac-documents', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Customers may only write inside their own folder: <their user id>/…
drop policy if exists "cac documents insert own folder" on storage.objects;
create policy "cac documents insert own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'cac-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- The owner may view their own documents; administrators may view all of
-- them (that is how Admin → Verify Requests opens the signed links).
drop policy if exists "cac documents view own or admin" on storage.objects;
create policy "cac documents view own or admin"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'cac-documents'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );

-- No update/delete policies: the uploaded documents are the record of the
-- filing and stay as they were submitted.
