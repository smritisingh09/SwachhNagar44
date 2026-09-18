create extension if not exists "pgcrypto";
create extension if not exists "postgis";

create type public.user_role as enum ('citizen', 'officer', 'worker');
create type public.complaint_status as enum ('reported', 'under_verification', 'verified', 'assigned', 'in_progress', 'completed', 'resolved', 'rejected');
create type public.complaint_priority as enum ('low', 'medium', 'high', 'critical');
create type public.image_type as enum ('before', 'after');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) >= 2),
  email text not null,
  phone text,
  role public.user_role not null default 'citizen',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  full_name text not null check (char_length(trim(full_name)) >= 2),
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.complaints (
  id uuid primary key default gen_random_uuid(),
  complaint_number text not null unique default ('SN-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))),
  citizen_id uuid not null references public.profiles(id),
  category text not null check (category in ('Household Waste', 'Plastic Waste', 'Construction Waste', 'Open Dumping', 'Overflowing Dustbin', 'Organic Waste', 'Mixed Waste', 'Other')),
  severity public.complaint_priority not null default 'medium',
  description text not null check (char_length(trim(description)) >= 10),
  address text,
  locality text,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  location geography(Point, 4326) generated always as (st_setsrid(st_makepoint(longitude, latitude), 4326)::geography) stored,
  status public.complaint_status not null default 'reported',
  priority public.complaint_priority not null default 'medium',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  verified_at timestamptz,
  assigned_at timestamptz,
  completed_at timestamptz,
  resolved_at timestamptz
);

create table public.complaint_images (
  id uuid primary key default gen_random_uuid(),
  complaint_id uuid not null references public.complaints(id) on delete cascade,
  uploaded_by uuid not null references public.profiles(id),
  image_type public.image_type not null,
  storage_path text not null,
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  captured_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.complaint_status_history (
  id uuid primary key default gen_random_uuid(),
  complaint_id uuid not null references public.complaints(id) on delete cascade,
  old_status public.complaint_status,
  new_status public.complaint_status not null,
  changed_by uuid not null references public.profiles(id),
  changed_at timestamptz not null default now(),
  remarks text
);

create table public.worker_assignments (
  id uuid primary key default gen_random_uuid(),
  complaint_id uuid not null references public.complaints(id) on delete cascade,
  worker_id uuid not null references public.workers(id),
  assigned_by uuid not null references public.profiles(id),
  assigned_at timestamptz not null default now(),
  completed_at timestamptz
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  complaint_id uuid references public.complaints(id) on delete cascade,
  title text not null,
  message text not null,
  notification_type text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.complaint_support (
  id uuid primary key default gen_random_uuid(),
  complaint_id uuid not null references public.complaints(id) on delete cascade,
  citizen_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (complaint_id, citizen_id)
);

create index complaints_location_idx on public.complaints using gist (location);
create index complaints_status_idx on public.complaints (status);
create index complaints_citizen_idx on public.complaints (citizen_id);
create index complaints_created_at_idx on public.complaints (created_at desc);
create index images_complaint_idx on public.complaint_images (complaint_id);
create index history_complaint_idx on public.complaint_status_history (complaint_id, changed_at desc);
create index assignments_worker_idx on public.worker_assignments (worker_id);
create index workers_active_idx on public.workers (is_active);
create index notifications_user_idx on public.notifications (user_id, is_read, created_at desc);

create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$ select role from public.profiles where id = auth.uid() $$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$ begin new.updated_at = now(); return new; end; $$;

create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger workers_updated_at before update on public.workers for each row execute function public.set_updated_at();
create trigger complaints_updated_at before update on public.complaints for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$ begin
  insert into public.profiles (id, full_name, email, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)), new.email, 'citizen');
  return new;
end; $$;

create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.record_complaint_status_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$ begin
  if (tg_op = 'INSERT') then
    insert into public.complaint_status_history (complaint_id, new_status, changed_by) values (new.id, new.status, coalesce(auth.uid(), new.citizen_id));
  elsif (old.status is distinct from new.status) then
    insert into public.complaint_status_history (complaint_id, old_status, new_status, changed_by) values (new.id, old.status, new.status, auth.uid());
  end if;
  return new;
end; $$;

create trigger complaint_status_audit after insert or update of status on public.complaints for each row execute function public.record_complaint_status_change();

alter table public.profiles enable row level security;
alter table public.workers enable row level security;
alter table public.complaints enable row level security;
alter table public.complaint_images enable row level security;
alter table public.complaint_status_history enable row level security;
alter table public.worker_assignments enable row level security;
alter table public.notifications enable row level security;
alter table public.complaint_support enable row level security;

create policy "Users can read their profile" on public.profiles for select using (id = auth.uid() or public.current_user_role() = 'officer');
create policy "Users can update their profile" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy "Officers can read workers" on public.workers for select using (public.current_user_role() = 'officer');
create policy "Workers can read their worker record" on public.workers for select using (user_id = auth.uid());
create policy "Citizens can create complaints" on public.complaints for insert with check (citizen_id = auth.uid() and public.current_user_role() = 'citizen');
create policy "Users can read permitted complaints" on public.complaints for select using (
  citizen_id = auth.uid()
  or public.current_user_role() = 'officer'
  or (public.current_user_role() = 'worker' and exists (
    select 1 from public.worker_assignments wa
    join public.workers w on w.id = wa.worker_id
    where wa.complaint_id = complaints.id and w.user_id = auth.uid()
  ))
);
create policy "Officers can update complaints" on public.complaints for update using (public.current_user_role() = 'officer') with check (public.current_user_role() = 'officer');
create policy "Users can read permitted images" on public.complaint_images for select using (
  uploaded_by = auth.uid()
  or exists (select 1 from public.complaints c where c.id = complaint_id and c.citizen_id = auth.uid())
  or public.current_user_role() = 'officer'
  or (public.current_user_role() = 'worker' and exists (
    select 1 from public.worker_assignments wa
    join public.workers w on w.id = wa.worker_id
    where wa.complaint_id = complaint_id and w.user_id = auth.uid()
  ))
);
create policy "Citizens and workers can upload evidence" on public.complaint_images for insert with check (uploaded_by = auth.uid() and public.current_user_role() in ('citizen', 'worker'));
create policy "Users can read permitted history" on public.complaint_status_history for select using (
  exists (select 1 from public.complaints c where c.id = complaint_id and c.citizen_id = auth.uid())
  or public.current_user_role() = 'officer'
  or (public.current_user_role() = 'worker' and exists (
    select 1 from public.worker_assignments wa
    join public.workers w on w.id = wa.worker_id
    where wa.complaint_id = complaint_id and w.user_id = auth.uid()
  ))
);
create policy "Officers can manage assignments" on public.worker_assignments for all using (public.current_user_role() = 'officer') with check (public.current_user_role() = 'officer');
create policy "Workers can read own assignments" on public.worker_assignments for select using (exists (select 1 from public.workers w where w.id = worker_id and w.user_id = auth.uid()) or public.current_user_role() = 'officer');
create policy "Users can read own notifications" on public.notifications for select using (user_id = auth.uid());
create policy "Users can update own notifications" on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Citizens can support complaints" on public.complaint_support for insert with check (citizen_id = auth.uid() and public.current_user_role() = 'citizen');
create policy "Citizens can read support" on public.complaint_support for select using (citizen_id = auth.uid() or public.current_user_role() = 'officer');

insert into public.workers (full_name)
select 'Nilesh Kumar'
where not exists (select 1 from public.workers where full_name = 'Nilesh Kumar');