create policy "Workers can read assigned complaint images"
on storage.objects for select
to authenticated
using (
  bucket_id = 'complaint-images'
  and exists (
    select 1
    from public.complaint_images ci
    join public.worker_assignments wa on wa.complaint_id = ci.complaint_id
    join public.workers w on w.id = wa.worker_id
    where ci.storage_path = name
      and w.user_id = auth.uid()
  )
);
