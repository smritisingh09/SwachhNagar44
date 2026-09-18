insert into storage.buckets (id, name, public)
values ('complaint-images', 'complaint-images', false)
on conflict (id) do nothing;

create policy "Citizens can upload complaint images"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'complaint-images'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

create policy "Users can read permitted complaint images"
on storage.objects for select
to authenticated
using (
  bucket_id = 'complaint-images'
  and (
    (storage.foldername(name))[1] = (select auth.uid()::text)
    or exists (
      select 1
      from public.complaint_images ci
      join public.complaints c on c.id = ci.complaint_id
      where ci.storage_path = name
        and (c.citizen_id = auth.uid() or public.current_user_role() = 'officer')
    )
  )
);