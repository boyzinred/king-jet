-- King Jet lives in its own schema inside the shared "rios-reads" project,
-- so it never touches that app's tables in `public`.
create schema if not exists king_jet;

grant usage on schema king_jet to anon, authenticated, service_role;
alter default privileges in schema king_jet grant all on tables to anon, authenticated, service_role;
alter default privileges in schema king_jet grant all on sequences to anon, authenticated, service_role;

-- Who may read the book content. Accounts are shared with rios-reads, so
-- signing up is not enough: the email must be listed here.
create table if not exists king_jet.members (
  email text primary key,
  added_at timestamptz not null default now()
);

create or replace function king_jet.is_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from king_jet.members m
    where lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- Book content (copyrighted): only members can read it, nobody can write it from the API.
create table if not exists king_jet.lessons (
  id text primary key,
  book_id text not null,
  number int not null,
  title text not null,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists king_jet.progress (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  section_id text not null,
  lesson_id text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, section_id)
);

create table if not exists king_jet.settings (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

grant all on all tables in schema king_jet to anon, authenticated, service_role;
grant execute on function king_jet.is_member() to anon, authenticated;

alter table king_jet.members enable row level security;
alter table king_jet.lessons enable row level security;
alter table king_jet.progress enable row level security;
alter table king_jet.settings enable row level security;

-- members: no policies, so the API can't read or change it.

drop policy if exists "members read lessons" on king_jet.lessons;
create policy "members read lessons" on king_jet.lessons
  for select to authenticated using (king_jet.is_member());

drop policy if exists "own progress" on king_jet.progress;
create policy "own progress" on king_jet.progress
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "own settings" on king_jet.settings;
create policy "own settings" on king_jet.settings
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
