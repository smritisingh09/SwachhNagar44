create or replace function public.notify_new_complaint()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications (user_id, complaint_id, title, message, notification_type)
  select p.id, new.id, 'New complaint reported', new.complaint_number || ' needs municipal review.', 'complaint_reported'
  from public.profiles p
  where p.role = 'officer';
  return new;
end;
$$;

create or replace function public.notify_complaint_status_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.status is distinct from new.status then
    insert into public.notifications (user_id, complaint_id, title, message, notification_type)
    values (
      new.citizen_id,
      new.id,
      'Complaint status updated',
      new.complaint_number || ' is now ' || replace(new.status::text, '_', ' ') || '.',
      'complaint_status_changed'
    );

    if new.status = 'completed' then
      insert into public.notifications (user_id, complaint_id, title, message, notification_type)
      select p.id, new.id, 'Worker completed a task', new.complaint_number || ' is ready for review.', 'worker_task_completed'
      from public.profiles p
      where p.role = 'officer';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.notify_worker_assignment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  worker_user_id uuid;
begin
  select w.user_id into worker_user_id from public.workers w where w.id = new.worker_id;
  if worker_user_id is not null then
    insert into public.notifications (user_id, complaint_id, title, message, notification_type)
    select worker_user_id, new.complaint_id, 'New task assigned', c.complaint_number || ' has been assigned to you.', 'worker_assigned'
    from public.complaints c
    where c.id = new.complaint_id;
  end if;
  return new;
end;
$$;

drop trigger if exists complaint_new_notification on public.complaints;
create trigger complaint_new_notification
after insert on public.complaints
for each row execute function public.notify_new_complaint();

drop trigger if exists complaint_status_notification on public.complaints;
create trigger complaint_status_notification
after update of status on public.complaints
for each row execute function public.notify_complaint_status_change();

drop trigger if exists worker_assignment_notification on public.worker_assignments;
create trigger worker_assignment_notification
after insert on public.worker_assignments
for each row execute function public.notify_worker_assignment();

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end
$$;
