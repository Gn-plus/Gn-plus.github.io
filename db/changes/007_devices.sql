-- The office opens on known devices only: a new one waits until an old one says yes.
-- Already part of schema.sql: this file is only for a database that was made before it.
-- Whoever of the office was came in last, within the last day, stays in; that device gets its key when the page opens again.

create table public.devices (                                         -- the phones and computers on which somebody of the office may work; a new one waits until an old one says yes
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people (id) on delete cascade,
  key text not null,                                                 -- only the hash of what that browser keeps
  name text not null default '' check (char_length(name) <= 60),
  ok boolean not null default false,
  refused boolean not null default false,
  code text,                                                         -- two digits that both screens show
  session_id uuid,                                                   -- the one session that this device is in with
  made_at timestamptz not null default now(),
  asked_at timestamptz not null default now(),
  unique (person_id, key)
);
alter table public.devices enable row level security;
revoke all on public.devices from anon, authenticated;
grant all on public.devices to service_role;

insert into public.devices (person_id, key, ok, session_id)
select distinct on (p.id) p.id, 'session ' || s.id, true, s.id from public.people p join auth.sessions s on s.user_id = p.user_id
where p.kind = 'admin' and coalesce(s.refreshed_at at time zone 'UTC', s.created_at) > now() - interval '1 day' order by p.id, coalesce(s.refreshed_at at time zone 'UTC', s.created_at) desc;

-- the session of whoever asks, as the signed token says
create or replace function app.sid() returns uuid
language sql stable set search_path = '' as $$
  select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id', '')::uuid
$$;
-- number and password are not enough for the office: the device has to be a known one too
create or replace function app.let_in(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.devices d where d.person_id = p and d.ok and d.session_id = app.sid())
$$;
create or replace function app.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.people p where p.user_id = (select auth.uid()) and p.kind = 'admin' and p.status = 'active' and app.let_in(p.id))
$$;
create or replace function app.pid() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.people p where p.user_id = (select auth.uid()) and p.status = 'active' and (p.kind <> 'admin' or app.let_in(p.id))
$$;
create or replace function app.staff_pid() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.people p where p.user_id = (select auth.uid()) and (p.kind = 'instructor' or (p.kind = 'admin' and app.let_in(p.id))) and p.status = 'active'
$$;
create or replace function public.whoami() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  update public.people set seen_at = now() where user_id = (select auth.uid()) and (kind <> 'admin' or app.let_in(id)) and (seen_at is null or seen_at < now() - interval '10 minutes');
  return coalesce(
    (select jsonb_build_object('role', 'held', 'name', p.name) from public.people p where p.user_id = (select auth.uid()) and p.kind = 'admin' and p.status = 'active' and not app.let_in(p.id)),
    (select jsonb_build_object('role', case when p.status = 'active' then p.kind else 'stopped' end, 'id', p.id, 'name', p.name, 'academy', case when p.kind = 'student' then app.card(p.academy_id) end,
        'fingers', (select coalesce(jsonb_agg(f.id order by f.made_at), '[]') from public.fingers f where f.person_id = p.id))
       from public.people p where p.user_id = (select auth.uid())),
    (select jsonb_build_object('role', 'waiting', 'name', r.name, 'academy', case when r.kind = 'student' then app.card(r.academy_id) end) from public.requests r where r.user_id = (select auth.uid())),
    jsonb_build_object('role', null));
end $$;
-- a device of the office says who it is, at every start and while it waits. "in", "held" with two digits to compare, or "refused".
-- Without asking: the very first device, and one on which the fingerprint was just given
create or replace function public.knock(secret text, called text default '') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid; d public.devices; s uuid := app.sid(); h text; sure boolean;
begin
  select p.id into me from public.people p where p.user_id = (select auth.uid()) and p.kind = 'admin' and p.status = 'active' for update;
  if me is null then return '{"state": "in"}'; end if;
  if s is null or secret is null or secret !~ '^[0-9a-f]{64}$' then raise exception 'no device' using errcode = '22023'; end if;
  h := encode(sha256(convert_to(secret, 'UTF8')), 'hex');
  select * into d from public.devices x where x.person_id = me and x.key = h;
  if d.id is null then                                               -- in already when this rule came: now it gets its key
    update public.devices x set key = h, name = left(coalesce(called, ''), 60) where x.person_id = me and x.session_id = s and x.ok and x.key like 'session %' returning * into d;
  end if;
  sure := not exists (select 1 from public.devices x where x.person_id = me and x.ok)
    or exists (select 1 from jsonb_array_elements(coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb -> 'amr', '[]')) a
               where a ->> 'method' = 'otp' and (a ->> 'timestamp')::numeric > extract(epoch from now()) - 600);
  if d.id is null then
    delete from public.devices x where x.person_id = me and not x.ok and (x.asked_at < now() - interval '1 day'
      or x.id in (select y.id from public.devices y where y.person_id = me and not y.ok order by y.asked_at desc offset 4));
    insert into public.devices (person_id, key) values (me, h) returning * into d;
  end if;
  if d.ok or sure then
    update public.devices x set ok = true, refused = false, code = null, session_id = s, asked_at = now(), name = left(coalesce(called, ''), 60) where x.id = d.id;
    return '{"state": "in"}';
  end if;
  if d.refused then return '{"state": "refused"}'; end if;
  if d.code is null or d.asked_at < now() - interval '5 minutes' then d.code := lpad((('x' || left(replace(gen_random_uuid()::text, '-', ''), 6))::bit(24)::int % 90 + 10)::text, 2, '0'); end if;
  update public.devices x set code = d.code, session_id = s, asked_at = now(), name = left(coalesce(called, ''), 60) where x.id = d.id;
  return jsonb_build_object('state', 'held', 'code', d.code);
end $$;
-- one's own devices, and the ones that wait at this moment
create or replace function public.my_devices() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'ok', d.ok, 'code', d.code, 'here', d.session_id = app.sid(), 'made', d.made_at, 'seen', d.asked_at) order by d.ok, d.asked_at desc), '[]')
  from public.devices d where app.is_admin() and d.person_id = app.pid() and (d.ok or (not d.refused and d.asked_at > now() - interval '1 minute'))
$$;
create or replace function public.answer_device(device uuid, yes boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if yes then update public.devices d set ok = true, code = null, made_at = now() where d.id = device and d.person_id = app.pid() and not d.ok and not d.refused and d.asked_at > now() - interval '5 minutes';
  else update public.devices d set ok = false, refused = true, code = null, asked_at = now() where d.id = device and d.person_id = app.pid() and d.session_id is distinct from app.sid(); end if;
  if not found then raise exception 'gone' using errcode = 'P0002'; end if;
end $$;
-- whoever comes in with a link from the office begins anew: the old devices are out, the next one is the first
create or replace function app.begin_anew() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not old.own and old.expires_at > now() then delete from public.devices d where d.person_id = old.person_id; end if;
  return null;
end $$;
create trigger begin_anew after delete on public.invites for each row execute function app.begin_anew();
revoke execute on function app.sid(), app.let_in(uuid), app.begin_anew() from public, anon;
grant execute on function app.sid(), app.let_in(uuid), app.begin_anew() to authenticated, service_role;
revoke execute on function public.knock(text, text), public.my_devices(), public.answer_device(uuid, boolean) from public, anon;
grant execute on function public.knock(text, text), public.my_devices(), public.answer_device(uuid, boolean) to authenticated;
