-- Support an isolated admin/dev user alongside the main site password.
-- Both users get the exact same library and experience, while keeping
-- preferences and study progress isolated by session state_id ('default' vs 'admin').
--
-- The admin password hash is NOT part of this migration. Set it once with:
--   insert into king_jet.config (key, value)
--   values ('admin_password_hash', extensions.crypt('<password>', extensions.gen_salt('bf')))
--   on conflict (key) do update set value = excluded.value;

alter table king_jet.sessions
  add column if not exists state_id text not null default 'default';

create or replace function king_jet.session_state(p_token uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_state_id text;
begin
  update king_jet.sessions set last_seen = now()
  where token = p_token and last_seen > now() - interval '180 days'
  returning state_id into v_state_id;
  if not found then
    raise exception 'locked' using errcode = '28000';
  end if;
  return v_state_id;
end;
$$;

create or replace function king_jet.check_token(p_token uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform king_jet.session_state(p_token);
end;
$$;

create or replace function king_jet.unlock(p_password text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_state_id text;
  v_token uuid;
begin
  if (select count(*) from king_jet.attempts where not ok and at > now() - interval '10 minutes') >= 20 then
    raise exception 'Too many attempts. Try again in a few minutes.' using errcode = 'P0001';
  end if;
  delete from king_jet.attempts where at < now() - interval '1 day';

  select case when key = 'admin_password_hash' then 'admin' else 'default' end
  into v_state_id
  from king_jet.config
  where key in ('password_hash', 'admin_password_hash')
    and value = extensions.crypt(p_password, value)
  order by case when key = 'password_hash' then 0 else 1 end
  limit 1;

  if v_state_id is not null then
    insert into king_jet.attempts (ok) values (true);
    insert into king_jet.sessions (state_id) values (v_state_id) returning token into v_token;
    return v_token;
  end if;

  insert into king_jet.attempts (ok) values (false);
  return null;
end;
$$;

create or replace function king_jet.get_state(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_state_id text;
begin
  v_state_id := king_jet.session_state(p_token);
  return coalesce(
    (select jsonb_build_object('prefs', s.prefs, 'progress', s.progress, 'updated_at', s.updated_at) from king_jet.state s where s.id = v_state_id),
    jsonb_build_object('prefs', '{}'::jsonb, 'progress', '{}'::jsonb)
  );
end;
$$;

create or replace function king_jet.save_state(p_token uuid, p_prefs jsonb default null, p_progress jsonb default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_state_id text;
begin
  v_state_id := king_jet.session_state(p_token);
  insert into king_jet.state (id, prefs, progress)
  values (v_state_id, coalesce(p_prefs, '{}'::jsonb), coalesce(p_progress, '{}'::jsonb))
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
declare
  v_state_id text;
begin
  v_state_id := king_jet.session_state(p_token);
  update king_jet.state set progress = '{}'::jsonb, updated_at = now() where id = v_state_id;
end;
$$;

revoke all on function king_jet.session_state(uuid) from public, anon, authenticated;
revoke all on function king_jet.check_token(uuid) from public, anon, authenticated;
grant execute on function king_jet.unlock(text) to anon, authenticated;
grant execute on function king_jet.get_state(uuid) to anon, authenticated;
grant execute on function king_jet.save_state(uuid, jsonb, jsonb) to anon, authenticated;
grant execute on function king_jet.reset_progress(uuid) to anon, authenticated;
