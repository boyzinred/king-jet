-- Switch King Jet from Supabase accounts to a single site password, and
-- support a library of several books. All access goes through
-- security-definer functions; the tables themselves are closed to the API.
--
-- The password hash is NOT part of this migration. Set it once with:
--   insert into king_jet.config (key, value)
--   values ('password_hash', extensions.crypt('<password>', extensions.gen_salt('bf')))
--   on conflict (key) do update set value = excluded.value;

create extension if not exists pgcrypto with schema extensions;

-- ---------- remove the account-based setup ----------
drop policy if exists "members read lessons" on king_jet.lessons;
drop table if exists king_jet.progress;
drop table if exists king_jet.settings;
drop function if exists king_jet.is_member();
drop table if exists king_jet.members;
drop table if exists king_jet.lessons;

-- ---------- tables ----------
create table if not exists king_jet.books (
  id text primary key,
  title text not null,
  sort int not null default 0,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists king_jet.lessons (
  book_id text not null references king_jet.books on delete cascade,
  id text not null,
  number int not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (book_id, id)
);

create table if not exists king_jet.config (
  key text primary key,
  value text not null
);

create table if not exists king_jet.sessions (
  token uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);

create table if not exists king_jet.attempts (
  at timestamptz not null default now(),
  ok boolean not null
);

-- One shared study state: preferences, custom themes and progress.
create table if not exists king_jet.state (
  id text primary key default 'default',
  prefs jsonb not null default '{}'::jsonb,
  progress jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table king_jet.books enable row level security;
alter table king_jet.lessons enable row level security;
alter table king_jet.config enable row level security;
alter table king_jet.sessions enable row level security;
alter table king_jet.attempts enable row level security;
alter table king_jet.state enable row level security;

-- No policies and no grants: the API can only use the functions below.
revoke all on all tables in schema king_jet from anon, authenticated;
alter default privileges in schema king_jet revoke all on tables from anon, authenticated;

-- ---------- functions ----------
create or replace function king_jet.unlock(p_password text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token uuid;
begin
  if (select count(*) from king_jet.attempts where not ok and at > now() - interval '10 minutes') >= 20 then
    raise exception 'Too many attempts. Try again in a few minutes.' using errcode = 'P0001';
  end if;
  delete from king_jet.attempts where at < now() - interval '1 day';
  if exists (
    select 1 from king_jet.config
    where key = 'password_hash' and value = extensions.crypt(p_password, value)
  ) then
    insert into king_jet.attempts (ok) values (true);
    insert into king_jet.sessions default values returning token into v_token;
    return v_token;
  end if;
  insert into king_jet.attempts (ok) values (false);
  return null;
end;
$$;

create or replace function king_jet.check_token(p_token uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update king_jet.sessions set last_seen = now()
  where token = p_token and last_seen > now() - interval '180 days';
  if not found then
    raise exception 'locked' using errcode = '28000';
  end if;
end;
$$;

create or replace function king_jet.get_library(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform king_jet.check_token(p_token);
  return jsonb_build_object(
    'books', coalesce((select jsonb_agg(b.data order by b.sort, b.title) from king_jet.books b), '[]'::jsonb),
    'lessons', coalesce((select jsonb_agg(jsonb_build_object('bookId', l.book_id, 'lesson', l.data) order by l.book_id, l.number) from king_jet.lessons l), '[]'::jsonb)
  );
end;
$$;

create or replace function king_jet.get_state(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform king_jet.check_token(p_token);
  return coalesce(
    (select jsonb_build_object('prefs', s.prefs, 'progress', s.progress, 'updated_at', s.updated_at) from king_jet.state s where s.id = 'default'),
    jsonb_build_object('prefs', '{}'::jsonb, 'progress', '{}'::jsonb)
  );
end;
$$;

-- Progress is merged per section so two open devices don't overwrite each other.
create or replace function king_jet.save_state(p_token uuid, p_prefs jsonb default null, p_progress jsonb default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform king_jet.check_token(p_token);
  insert into king_jet.state (id, prefs, progress)
  values ('default', coalesce(p_prefs, '{}'::jsonb), coalesce(p_progress, '{}'::jsonb))
  on conflict (id) do update set
    prefs = coalesce(p_prefs, king_jet.state.prefs),
    progress = case when p_progress is null then king_jet.state.progress else king_jet.state.progress || p_progress end,
    updated_at = now();
end;
$$;

create or replace function king_jet.reset_progress(p_token uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform king_jet.check_token(p_token);
  update king_jet.state set progress = '{}'::jsonb, updated_at = now() where id = 'default';
end;
$$;

create or replace function king_jet.lock(p_token uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from king_jet.sessions where token = p_token;
$$;

revoke all on function king_jet.check_token(uuid) from public, anon, authenticated;
grant execute on function king_jet.unlock(text) to anon, authenticated;
grant execute on function king_jet.get_library(uuid) to anon, authenticated;
grant execute on function king_jet.get_state(uuid) to anon, authenticated;
grant execute on function king_jet.save_state(uuid, jsonb, jsonb) to anon, authenticated;
grant execute on function king_jet.reset_progress(uuid) to anon, authenticated;
grant execute on function king_jet.lock(uuid) to anon, authenticated;
