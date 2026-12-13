create table public.package_drafts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  preset_id text not null,
  title text not null,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index package_drafts_user_idx on public.package_drafts (user_id, updated_at desc);
alter table public.package_drafts enable row level security;
create policy "own drafts read" on public.package_drafts for select using ((select auth.uid()) = user_id);
create policy "own drafts insert" on public.package_drafts for insert with check ((select auth.uid()) = user_id);
create policy "own drafts update" on public.package_drafts for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own drafts delete" on public.package_drafts for delete using ((select auth.uid()) = user_id);
