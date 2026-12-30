-- Run in the Supabase SQL editor. Only studio uploads use this bucket.
begin;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('studio-media', 'studio-media', true, 52428800,
  array['image/webp', 'video/mp4', 'video/webm'])
on conflict (id) do nothing;

drop policy if exists "Studio media list" on storage.objects;
drop policy if exists "Studio media upload" on storage.objects;
drop policy if exists "Studio media delete" on storage.objects;
create policy "Studio media list" on storage.objects
  for select to authenticated using (bucket_id = 'studio-media');
create policy "Studio media upload" on storage.objects
  for insert to authenticated with check (bucket_id = 'studio-media');
create policy "Studio media delete" on storage.objects
  for delete to authenticated using (bucket_id = 'studio-media');
commit;
