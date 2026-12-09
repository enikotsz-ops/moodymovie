-- Moody Movie accounts: run this once in your Supabase project (SQL Editor, New query, Run).
-- It makes one table, spaces, with one row per signed-in person holding their Moody Movie space.
-- Row level security means each person can only read and change their own row.

create table if not exists public.spaces (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  -- a space is a few kilobytes; this stops anyone storing large files in it
  constraint spaces_data_size check (pg_column_size(data) < 200000)
);

alter table public.spaces enable row level security;

drop policy if exists "Read own space" on public.spaces;
drop policy if exists "Add own space" on public.spaces;
drop policy if exists "Change own space" on public.spaces;
drop policy if exists "Delete own space" on public.spaces;

create policy "Read own space" on public.spaces
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Add own space" on public.spaces
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Change own space" on public.spaces
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete own space" on public.spaces
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Signed-in people may use the table (still limited to their own row by the policies above);
-- visitors who are not signed in may not touch it at all.
grant select, insert, update, delete on public.spaces to authenticated;
revoke all on public.spaces from anon;
