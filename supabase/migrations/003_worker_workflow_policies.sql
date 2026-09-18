create policy "Workers can update assigned complaint workflow"
on public.complaints
for update
to authenticated
using (
  public.current_user_role() = 'worker'
  and exists (
    select 1
    from public.worker_assignments wa
    join public.workers w on w.id = wa.worker_id
    where wa.complaint_id = complaints.id
      and w.user_id = auth.uid()
      and wa.completed_at is null
  )
)
with check (
  public.current_user_role() = 'worker'
  and status in ('in_progress', 'completed')
  and exists (
    select 1
    from public.worker_assignments wa
    join public.workers w on w.id = wa.worker_id
    where wa.complaint_id = complaints.id
      and w.user_id = auth.uid()
      and wa.completed_at is null
  )
);

create policy "Workers can complete own assignments"
on public.worker_assignments
for update
to authenticated
using (
  exists (
    select 1
    from public.workers w
    where w.id = worker_id
      and w.user_id = auth.uid()
  )
)
with check (
  exists (
    select 1
    from public.workers w
    where w.id = worker_id
      and w.user_id = auth.uid()
  )
);
