-- Apply via Supabase SQL editor or migrations. Never embed a service-role key.
create table if not exists public.shivax_history (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  domain text not null check (length(domain) between 1 and 200 and domain !~ '[^a-z0-9.:-]'),
  score integer not null check (score between 0 and 100),
  level text not null check (level in ('high','critical')),
  kind text not null check (kind in ('scan','replay')),
  occurred_at timestamptz not null,
  unique(user_id,domain,level,score,kind,occurred_at)
);
alter table public.shivax_history enable row level security;
revoke all on public.shivax_history from anon, authenticated;
grant select, insert, delete on public.shivax_history to authenticated;
grant usage, select on sequence public.shivax_history_id_seq to authenticated;
drop policy if exists own_read on public.shivax_history;
drop policy if exists own_insert on public.shivax_history;
drop policy if exists own_delete on public.shivax_history;
create policy own_read on public.shivax_history for select to authenticated using ((select auth.uid())=user_id);
create policy own_insert on public.shivax_history for insert to authenticated with check ((select auth.uid())=user_id);
create policy own_delete on public.shivax_history for delete to authenticated using ((select auth.uid())=user_id);
create index if not exists shivax_history_user_time on public.shivax_history(user_id,occurred_at desc);
