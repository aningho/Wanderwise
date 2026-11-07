-- WanderWise cloud trips schema.
-- Run this once in Supabase Dashboard -> SQL Editor.
-- RLS is the authorization boundary: the browser only uses the anon/publishable key.

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default 'Untitled trip',
  destination text,
  request jsonb not null default '{}'::jsonb,
  plan jsonb not null,
  checklist jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index trips_user_id_idx on public.trips (user_id, updated_at desc);

alter table public.trips enable row level security;

create policy "Users read own trips"
  on public.trips for select
  using ((select auth.uid()) = user_id);

create policy "Users insert own trips"
  on public.trips for insert
  with check ((select auth.uid()) = user_id);

create policy "Users update own trips"
  on public.trips for update
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users delete own trips"
  on public.trips for delete
  using ((select auth.uid()) = user_id);

-- Keep updated_at fresh on every update.
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger trips_set_updated_at
before update on public.trips
for each row execute function public.set_updated_at();
