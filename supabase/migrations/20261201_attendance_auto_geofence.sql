-- Already applied to the live project (as two migrations); kept here as a record.
-- Automatic geofenced attendance:
--  * audit columns on attendance, a consent table
--  * staff can read/insert/update (not delete) their own day; admin can fix anything
--  * a trigger that, for staff: stamps the server clock, requires a location, refuses anything
--    outside the nearest work location (office_locations, any number of rows), stops later edits
--    to the check-in, clamps a check-out to the last 45 minutes, and keeps only the time and distance
--    (not the coordinates) when someone leaves.

alter table public.attendance
  add column if not exists source text not null default 'manual',
  add column if not exists check_in_location text,
  add column if not exists check_out_location text,
  add column if not exists check_in_accuracy_m numeric,
  add column if not exists check_out_accuracy_m numeric;

create table if not exists public.attendance_consents (
  user_id uuid primary key references auth.users(id) on delete cascade,
  accepted_at timestamptz not null default now(),
  version int not null default 1
);
alter table public.attendance_consents enable row level security;
create policy "Own consent read" on public.attendance_consents for select using (auth.uid() = user_id);
create policy "Own consent insert" on public.attendance_consents for insert with check (auth.uid() = user_id);
create policy "Own consent update" on public.attendance_consents for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Own consent delete" on public.attendance_consents for delete using (auth.uid() = user_id);
create policy "Admin reads consents" on public.attendance_consents for select
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

drop policy if exists "Users manage their own attendance" on public.attendance;
create policy "Users read own attendance" on public.attendance for select using (auth.uid() = user_id);
create policy "Users insert own attendance" on public.attendance for insert with check (auth.uid() = user_id);
create policy "Users update own attendance" on public.attendance for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Admin manages attendance" on public.attendance for all
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

-- The trigger function public.verify_attendance_location() is defined in the live database
-- (see the Supabase project, function of that name).
