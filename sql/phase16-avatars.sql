-- ═══════════════════════════════════════════════════════════════════════════
--  MAI GORO — Phase 16: Profile pictures (avatars)
-- ═══════════════════════════════════════════════════════════════════════════
--  HOW TO RUN:
--   1. Supabase Dashboard → SQL Editor → paste this ENTIRE file → Run.
--   2. Nothing else is required — the portal uploads to this bucket.
--
--  The Account Settings page uploads the customer's photo to
--  avatars/<their user id>/avatar-<timestamp>.<ext> and saves the public URL
--  in their auth metadata as avatar_url. The portal then shows it in the
--  sidebar, dashboard header and Fund Wallet rail.
--
--  Safe to run more than once. It does not touch wallets, orders or balances.
-- ═══════════════════════════════════════════════════════════════════════════

-- Public bucket: the photo is displayed in the portal, so a public URL is
-- fine. Only images up to 2MB are accepted.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Customers may add a photo only inside their own folder: <their user id>/…
drop policy if exists "avatars insert own folder" on storage.objects;
create policy "avatars insert own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Replacing a photo writes inside the same folder, so allow update there.
drop policy if exists "avatars update own folder" on storage.objects;
create policy "avatars update own folder"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Removing a photo deletes the stored file.
drop policy if exists "avatars delete own folder" on storage.objects;
create policy "avatars delete own folder"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Public read (the bucket is public; this also lets signed-in pages list it).
drop policy if exists "avatars public read" on storage.objects;
create policy "avatars public read"
  on storage.objects for select
  using (bucket_id = 'avatars');

-- Confirmation query — should return one row with public = true:
select id, name, public from storage.buckets where id = 'avatars';
