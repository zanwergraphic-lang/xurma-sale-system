begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'xurma-media',
  'xurma-media',
  true,
  20971520,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set name = excluded.name,
    public = true,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "xurma_media_public_read" on storage.objects;
create policy "xurma_media_public_read"
  on storage.objects
  for select
  to public
  using (bucket_id = 'xurma-media');

drop policy if exists "xurma_media_insert_own_user_folder" on storage.objects;
create policy "xurma_media_insert_own_user_folder"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'xurma-media'
    and auth.uid()::text = (storage.foldername(name))[1]
    and coalesce(metadata->>'mimetype', '') in (
      'image/jpeg', 'image/png', 'image/webp', 'image/gif'
    )
  );

drop policy if exists "xurma_media_update_own_user_folder" on storage.objects;
create policy "xurma_media_update_own_user_folder"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'xurma-media'
    and auth.uid()::text = (storage.foldername(name))[1]
  )
  with check (
    bucket_id = 'xurma-media'
    and auth.uid()::text = (storage.foldername(name))[1]
    and coalesce(metadata->>'mimetype', '') in (
      'image/jpeg', 'image/png', 'image/webp', 'image/gif'
    )
  );

drop policy if exists "xurma_media_delete_own_user_folder" on storage.objects;
create policy "xurma_media_delete_own_user_folder"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'xurma-media'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

commit;
