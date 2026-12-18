-- Somebody who forgot the password gets in without waiting: with the fingerprint of the own phone, or by asking the office with one tap.
-- Already part of schema.sql: this file is only for a database that was made before it.

alter table public.people add column forgot_at timestamptz;          -- asked the office for a new password, and has no link yet
alter table public.invites add column own boolean not null default false;      -- made by this person's own fingerprint, not by the office

create table public.fingers (                                        -- a phone or computer that answers for its owner after a fingerprint, a face or the code of its lock (a passkey); the half kept here cannot open anything
  id text primary key check (char_length(id) between 16 and 1400 and id ~ '^[A-Za-z0-9_-]+$'),
  person_id uuid not null references public.people (id) on delete cascade,
  key text not null check (char_length(key) between 40 and 3000),
  alg int not null check (alg in (-7, -257)),
  answered bigint not null default 0,                                -- when the last question it answered was asked (ms): that one and older ones are not accepted again
  made_at timestamptz not null default now()
);
create index on public.fingers (person_id);

alter table public.fingers enable row level security;                -- no policy on purpose: only the server reads this
revoke all on public.fingers from anon, authenticated;
grant all on public.fingers to service_role;

create or replace function public.whoami() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  update public.people set seen_at = now() where user_id = (select auth.uid()) and (seen_at is null or seen_at < now() - interval '10 minutes');
  return coalesce(
    (select jsonb_build_object('role', case when p.status = 'active' then p.kind else 'stopped' end, 'id', p.id, 'name', p.name, 'academy', case when p.kind = 'student' then app.card(p.academy_id) end,
        'fingers', (select coalesce(jsonb_agg(f.id order by f.made_at), '[]') from public.fingers f where f.person_id = p.id))
       from public.people p where p.user_id = (select auth.uid())),
    (select jsonb_build_object('role', 'waiting', 'name', r.name, 'academy', case when r.kind = 'student' then app.card(r.academy_id) end) from public.requests r where r.user_id = (select auth.uid())),
    jsonb_build_object('role', null));
end $$;

create or replace function public.admin_all() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return jsonb_build_object(
    'people', (select coalesce(jsonb_agg((to_jsonb(p) - 'user_id') || jsonb_build_object('login', p.user_id is not null,
        'invited', (select i.expires_at - interval '14 days' from public.invites i where i.person_id = p.id and not i.own),
        'fingers', (select count(*) from public.fingers f where f.person_id = p.id))), '[]') from public.people p),
    'groups', (select coalesce(jsonb_agg(to_jsonb(g) || jsonb_build_object('members',
        (select coalesce(jsonb_agg(m.person_id), '[]') from public.members m where m.group_id = g.id))), '[]') from public.groups g),
    -- every session counts for the pay, but the marks of old ones are left out to keep this light
    'sessions', (select coalesce(jsonb_agg(case when s.day > current_date - 400 then to_jsonb(s) else to_jsonb(s) - 'att' end), '[]') from public.sessions s),
    'ledger', (select coalesce(jsonb_agg(to_jsonb(l)), '[]') from public.ledger l),
    'courses', (select coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('groups',
        (select coalesce(jsonb_agg(x.group_id), '[]') from public.course_groups x where x.course_id = c.id), 'people',
        (select coalesce(jsonb_agg(jsonb_build_object('id', x.person_id, 'until', x.until)), '[]') from public.course_people x where x.course_id = c.id))), '[]') from public.courses c),
    'files', (select coalesce(jsonb_agg(to_jsonb(f) || jsonb_build_object('groups',
        (select coalesce(jsonb_agg(x.group_id), '[]') from public.file_groups x where x.file_id = f.id))), '[]') from public.files f),
    'requests', (select coalesce(jsonb_agg(to_jsonb(r) - 'user_id'), '[]') from public.requests r),
    'study', (select coalesce(jsonb_agg(to_jsonb(s) - 'data' - 'saved_at'), '[]') from public.study s),
    'days', (select coalesce(jsonb_agg(to_jsonb(d)), '[]') from public.study_days d where d.day > current_date - 15),
    'academies', (select coalesce(jsonb_agg(to_jsonb(a) order by a.pos, a.created_at), '[]') from public.academies a),
    'news', (select coalesce(jsonb_agg(to_jsonb(w) order by w.created_at desc), '[]') from public.news w),
    'settings', (select x.data from public.settings x),
    'events', (select coalesce(jsonb_agg(to_jsonb(e) - 'person_id'), '[]') from public.events e where e.person_id = app.pid()),
    'push', exists (select 1 from public.pushes x where x.person_id = app.pid()));
end $$;

create or replace function public.make_invite(person uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare c text := replace(gen_random_uuid()::text, '-', '');
begin
  if not app.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if not exists (select 1 from public.people where id = person and phone is not null) then
    raise exception 'no phone' using errcode = '22023';
  end if;
  insert into public.invites (person_id, hash, expires_at)
  values (person, encode(sha256(convert_to(c, 'UTF8')), 'hex'), now() + interval '14 days')
  on conflict (person_id) do update set hash = excluded.hash, expires_at = excluded.expires_at, own = false;
  update public.people set forgot_at = null where id = person and forgot_at is not null;
  return c;
end $$;
