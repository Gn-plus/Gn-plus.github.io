-- Account types with their academies, a private calendar, switches for the office, news and reminders.
-- Already part of schema.sql: this file is only for a database that was made before it.

create or replace function app.today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Africa/Cairo')::date $$;

-- what kind of student somebody is: the plain one, or one of an academy with its own sign
create table public.academies (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,23}$' and slug <> 'instructor'),   -- the sign-up link: #new-gn
  name text not null check (char_length(name) between 1 and 40),
  color text not null default '#21468B' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  logo text check (char_length(logo) <= 200000 and logo ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$'),
  plain boolean not null default false,                              -- belongs to no academy; this row always stays
  listed boolean not null default true,                              -- offered to everybody who signs up
  codes text not null default '' check (char_length(codes) <= 80),   -- how a calendar writes it: "tu tlp"
  pay numeric(10, 2) not null default 0 check (pay >= 0),            -- what an hour there brings the office
  pos int not null default 0,
  created_at timestamptz not null default now()
);
insert into public.academies (id, slug, name, color, plain, codes, pos) values
  ('00000000-0000-4000-8000-000000000001', 'student', 'طلاب عاديين', '#50658C', true, '', 0),
  ('00000000-0000-4000-8000-000000000002', 'gn', 'GN+', '#21468B', false, 'gn', 1);

alter table public.people
  add column academy_id uuid not null default '00000000-0000-4000-8000-000000000001' references public.academies (id) on delete set default,
  add column seen_at timestamptz;                                    -- when this person was last here
create index on public.people (academy_id);
alter table public.requests add column academy_id uuid not null default '00000000-0000-4000-8000-000000000001' references public.academies (id) on delete set default;
alter table public.groups
  add column academy_id uuid not null default '00000000-0000-4000-8000-000000000001' references public.academies (id) on delete set default,
  add column moves jsonb not null default '[]' check (jsonb_typeof(moves) = 'array');    -- one lesson put off or cancelled
alter table public.courses add column academies uuid[] not null default '{}';            -- with audience "groups": also everybody of these academies
alter table public.files add column academies uuid[] not null default '{}';

create table public.course_people (                                   -- one course for one student, if need be up to a day
  course_id uuid not null references public.courses (id) on delete cascade,
  person_id uuid not null references public.people (id) on delete cascade,
  until date,
  primary key (course_id, person_id)
);
create index on public.course_people (person_id);

create table public.news (                                            -- a word from the office on everybody's first page
  id uuid primary key default gen_random_uuid(),
  text text not null check (char_length(text) between 1 and 1000),
  audience text not null default 'all' check (audience in ('all', 'groups', 'staff')),
  academies uuid[] not null default '{}',
  groups uuid[] not null default '{}',
  until date,
  created_at timestamptz not null default now()
);

create table public.settings (                                        -- one row: the switches of the office
  id boolean primary key default true check (id),
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object')
);
insert into public.settings default values;

create table public.events (                                          -- somebody's own calendar
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  academy_id uuid references public.academies (id) on delete set null,      -- null: not a lesson
  day date not null,                                                 -- the first time
  t text check (t ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),              -- null: the whole day
  m int not null default 60 check (m between 5 and 20160),
  mode text not null default '' check (mode in ('', 'on', 'off')),   -- online, at a place
  link text not null default '' check (link = '' or link ~* '^https?://'),
  place text not null default '' check (char_length(place) <= 200),
  note text not null default '' check (char_length(note) <= 2000),
  rule jsonb check (rule ->> 'f' in ('d', 'w', 'm', 'y') and (rule ->> 'n')::int between 1 and 52 and (rule ->> 'f' <> 'w' or jsonb_array_length(rule -> 'd') between 1 and 7)),   -- {"f":"w","n":1,"d":[6,0],"until":"2027-06-30"}
  skip date[] not null default '{}',                                 -- days on which it does not happen
  alarm int check (alarm between 0 and 10080),                       -- minutes before; null: none
  uid text check (char_length(uid) <= 300),                          -- where it was brought in from, so that twice is not double
  created_at timestamptz not null default now(),
  unique (person_id, uid)
);

create table public.pushes (                                          -- phones that want to be reminded
  endpoint text primary key check (char_length(endpoint) <= 1000 and endpoint ~ '^https://([a-z0-9-]+\.)*(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)/'),
  person_id uuid not null references public.people (id) on delete cascade,
  key text not null check (key ~ '^[A-Za-z0-9_-]{80,100}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{16,40}$'),
  created_at timestamptz not null default now()
);
create index on public.pushes (person_id);
create table public.rung (                                            -- what has been said already
  key text primary key,
  at timestamptz not null default now()
);

create or replace function app.forget_academy() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.plain then raise exception 'stays' using errcode = 'P0001'; end if;
  update public.courses set academies = array_remove(academies, old.id) where old.id = any (academies);
  update public.files set academies = array_remove(academies, old.id) where old.id = any (academies);
  update public.news set academies = array_remove(academies, old.id) where old.id = any (academies);
  return old;
end $$;
create or replace function app.staff_pid() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.people where user_id = (select auth.uid()) and status = 'active' and kind <> 'student'
$$;
create or replace function app.flag(k text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select (s.data -> k)::boolean from public.settings s where jsonb_typeof(s.data -> k) = 'boolean'),
    k in ('join_student', 'join_instructor', 's_lessons', 's_attendance', 's_results', 'i_results'))
$$;
create or replace function app.may_course(who uuid, c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.courses x join public.people p on p.id = who
    where x.id = c and x.shown and case p.kind
      -- an instructor sees what is for everybody, for instructors, or for one of his own students
      when 'instructor' then x.audience in ('all', 'staff') or exists (
        select 1 from public.groups g where g.instructor_id = p.id and (
          exists (select 1 from public.course_groups cg where cg.course_id = x.id and cg.group_id = g.id)
          or exists (select 1 from public.members m join public.people s on s.id = m.person_id
                     where m.group_id = g.id and (s.academy_id = any (x.academies)
                       or exists (select 1 from public.course_people cp where cp.course_id = x.id and cp.person_id = s.id and (cp.until is null or cp.until >= app.today()))))))
      else x.audience = 'all'
        or (x.audience = 'groups' and (p.academy_id = any (x.academies) or exists (
          select 1 from public.course_groups cg join public.members m on m.group_id = cg.group_id
          where cg.course_id = x.id and m.person_id = p.id)))
        or (x.audience <> 'staff' and exists (
          select 1 from public.course_people cp
          where cp.course_id = x.id and cp.person_id = p.id and (cp.until is null or cp.until >= app.today()))) end)
$$;
create or replace function app.may(who uuid, f uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.files x join public.people p on p.id = who
    where x.id = f and x.shown and (x.course_id is null or app.may_course(who, x.course_id)) and case p.kind
      when 'instructor' then x.audience in ('all', 'staff') or exists (
        select 1 from public.groups g where g.instructor_id = p.id and (
          exists (select 1 from public.file_groups fg where fg.file_id = x.id and fg.group_id = g.id)
          or exists (select 1 from public.members m join public.people s on s.id = m.person_id where m.group_id = g.id and s.academy_id = any (x.academies))))
      else x.audience = 'all' or (x.audience = 'groups' and (p.academy_id = any (x.academies) or exists (
        select 1 from public.file_groups fg join public.members m on m.group_id = fg.group_id
        where fg.file_id = x.id and m.person_id = p.id))) end)
$$;
create or replace function app.hears(who uuid, w uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.news x join public.people p on p.id = who
    where x.id = w and (x.until is null or x.until >= app.today()) and case p.kind
      when 'instructor' then x.audience in ('all', 'staff') or exists (
        select 1 from public.groups g where g.instructor_id = p.id and (g.id = any (x.groups)
          or exists (select 1 from public.members m join public.people s on s.id = m.person_id where m.group_id = g.id and s.academy_id = any (x.academies))))
      else x.audience = 'all' or (x.audience = 'groups' and (p.academy_id = any (x.academies)
        or exists (select 1 from public.members m where m.person_id = p.id and m.group_id = any (x.groups)))) end)
$$;
create or replace function app.sees_course(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select app.is_admin() or app.may_course(app.pid(), c) $$;
create or replace function app.sees(f uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select app.is_admin() or app.may(app.pid(), f) $$;
create or replace function app.card(a uuid, pic boolean default true) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', x.id, 'slug', x.slug, 'name', x.name, 'color', x.color, 'plain', x.plain) || case when pic then jsonb_build_object('logo', x.logo) else '{}' end
  from public.academies x where x.id = a
$$;
create or replace function public.whoami() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  update public.people set seen_at = now() where user_id = (select auth.uid()) and (seen_at is null or seen_at < now() - interval '10 minutes');
  return coalesce(
    (select jsonb_build_object('role', case when p.status = 'active' then p.kind else 'stopped' end, 'id', p.id, 'name', p.name, 'academy', case when p.kind = 'student' then app.card(p.academy_id) end)
       from public.people p where p.user_id = (select auth.uid())),
    (select jsonb_build_object('role', 'waiting', 'name', r.name, 'academy', case when r.kind = 'student' then app.card(r.academy_id) end) from public.requests r where r.user_id = (select auth.uid())),
    jsonb_build_object('role', null));
end $$;
create or replace function public.door(want text default null, logos boolean default false) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'academies', (select coalesce(jsonb_agg(app.card(a.id, logos) order by a.pos, a.created_at), '[]') from public.academies a where a.listed or a.slug = want),
    'join', jsonb_build_object('student', app.flag('join_student'), 'instructor', app.flag('join_instructor')),
    'office', (select jsonb_build_object('name', s.data ->> 'office_name', 'phone', s.data ->> 'office_phone', 'hello', s.data ->> 'hello') from public.settings s))
$$;
create or replace function public.admin_all() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return jsonb_build_object(
    'people', (select coalesce(jsonb_agg((to_jsonb(p) - 'user_id') || jsonb_build_object('login', p.user_id is not null,
        'invited', (select i.expires_at - interval '14 days' from public.invites i where i.person_id = p.id))), '[]') from public.people p),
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
create or replace function public.approve(request uuid, as_kind text, grp uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare r public.requests; p public.people;
begin
  if not app.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if as_kind is null or as_kind not in ('student', 'instructor') then raise exception 'kind' using errcode = '22023'; end if;
  select * into r from public.requests where id = request for update;
  if r.id is null then raise exception 'gone' using errcode = 'P0002'; end if;
  select * into p from public.people where phone = r.phone;
  if p.id is null then
    insert into public.people (kind, name, phone, level, note, user_id, academy_id)
    values (as_kind, r.name, r.phone, r.level, r.note, r.user_id, r.academy_id) returning * into p;
  else
    if p.user_id is not null then raise exception 'has account' using errcode = '23505'; end if;
    if p.kind <> as_kind then raise exception 'other kind' using errcode = '22023'; end if;
    -- what the office wrote down about somebody's academy counts; only if it wrote nothing does the sign-up fill it in
    update public.people set user_id = r.user_id, status = 'active', academy_id = case when (select a.plain from public.academies a where a.id = p.academy_id) then r.academy_id else p.academy_id end where id = p.id;
  end if;
  delete from public.requests where id = r.id;
  if grp is not null and as_kind = 'student' then
    insert into public.members (group_id, person_id) values (grp, p.id) on conflict do nothing;
  end if;
  return p.id;
end $$;
create or replace function app.home_of(me public.people) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare pupil boolean := me.kind = 'student'; lessons boolean := not pupil or app.flag('s_lessons'); came boolean := not pupil or app.flag('s_attendance'); results boolean := app.flag(case when pupil then 's_results' else 'i_results' end);
begin
  return jsonb_build_object(
    'me', jsonb_build_object('id', me.id, 'name', me.name, 'kind', me.kind, 'level', me.level, 'academy', case when pupil then app.card(me.academy_id) end),
    'show', jsonb_build_object('lessons', lessons, 'attendance', came, 'results', results),
    'balance', case when pupil and app.flag('s_balance') then
      (select coalesce(sum(case l.type when 'due' then l.amount when 'payment' then -l.amount else 0 end), 0) from public.ledger l where l.person_id = me.id) end,
    'pay', case when not pupil and app.flag('i_pay') then jsonb_build_object(
      'month', (select coalesce(round(sum(s.minutes / 60.0 * s.rate), 2), 0) from public.sessions s where s.instructor_id = me.id and date_trunc('month', s.day) = date_trunc('month', app.today())),
      'left', (select coalesce(round(sum(s.minutes / 60.0 * s.rate), 2), 0) from public.sessions s where s.instructor_id = me.id) - (select coalesce(sum(l.amount), 0) from public.ledger l where l.person_id = me.id and l.type = 'payout')) end,
    'groups', case when pupil then
      (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'lang', g.lang, 'level', g.level, 'slots', case when lessons then g.slots else '[]' end, 'moves', case when lessons then g.moves else '[]' end, 'link', case when lessons then g.link else '' end,
          'instructor', (select i.name from public.people i where i.id = g.instructor_id),
          'sessions', (select coalesce(jsonb_agg(jsonb_build_object('day', s.day, 'topic', s.topic, 'minutes', s.minutes, 'mark', s.att ->> me.id::text) order by s.day desc), '[]')
                       from public.sessions s where came and s.group_id = g.id and s.att ? me.id::text))), '[]')
       from public.groups g join public.members m on m.group_id = g.id and m.person_id = me.id where g.open)
      else
      (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'lang', g.lang, 'level', g.level, 'slots', g.slots, 'moves', g.moves, 'link', g.link, 'note', g.note, 'academy', app.card(g.academy_id, false),
          'members', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name) || case when app.flag('i_phones') then jsonb_build_object('phone', p.phone) else '{}' end order by p.name), '[]')
                      from public.members m join public.people p on p.id = m.person_id where m.group_id = g.id and p.status = 'active'),
          'sessions', (select coalesce(jsonb_agg(jsonb_build_object('day', s.day, 'topic', s.topic, 'minutes', s.minutes, 'att', s.att) order by s.day desc), '[]')
                       from public.sessions s where s.group_id = g.id and s.day > current_date - 200))), '[]')
       from public.groups g where g.instructor_id = me.id and g.open) end,
    'courses', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'lang', c.lang, 'level', c.level, 'about', c.about, 'units', c.units,
          'staff', not pupil and c.audience = 'staff',
          -- the day it closes, if this is the only way in
          'until', (select cp.until from public.course_people cp where pupil and cp.course_id = c.id and cp.person_id = me.id and c.audience = 'groups' and not me.academy_id = any (c.academies)
                    and not exists (select 1 from public.course_groups cg join public.members m on m.group_id = cg.group_id where cg.course_id = c.id and m.person_id = me.id))) order by c.pos, c.created_at), '[]')
       from public.courses c where app.may_course(me.id, c.id)),
    'files', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'title', f.title, 'folder', f.folder, 'note', f.note, 'path', f.path,
          'name', f.name, 'size', f.size, 'url', f.url, 'created_at', f.created_at, 'course_id', f.course_id, 'unit', f.unit, 'pos', f.pos,
          'staff', not pupil and f.audience = 'staff',
          'groups', (select coalesce(jsonb_agg(x.group_id), '[]') from public.file_groups x where x.file_id = f.id),
          'study', (select jsonb_build_object('minutes', s.minutes, 'pct', s.pct, 'last_at', s.last_at, 'finished', s.finished, 'quizzes', case when results then s.quizzes else '[]' end, 'misses', case when results then s.misses else '{}' end)
                    from public.study s where s.file_id = f.id and s.person_id = me.id))
          order by f.created_at desc), '[]')
       from public.files f where app.may(me.id, f.id)),
    'news', (select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'text', w.text, 'created_at', w.created_at) order by w.created_at desc), '[]') from public.news w where app.hears(me.id, w.id)),
    'taught', case when not pupil then
      (select coalesce(jsonb_agg(jsonb_build_object('day', s.day, 'minutes', s.minutes, 'group_id', s.group_id) order by s.day desc), '[]')
       from public.sessions s where s.instructor_id = me.id and s.day > current_date - 70) end,
    'study', case when not pupil then
      (select coalesce(jsonb_agg(jsonb_build_object('file_id', s.file_id, 'person_id', s.person_id, 'minutes', s.minutes, 'last_at', s.last_at, 'pct', s.pct, 'quizzes', s.quizzes, 'misses', s.misses)), '[]')
       from public.study s where results and app.may(me.id, s.file_id) and s.person_id in (
         select m.person_id from public.members m join public.groups g on g.id = m.group_id where g.instructor_id = me.id and g.open)) end);
end $$;
create or replace function public.home() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me public.people;
begin
  select * into me from public.people where id = app.pid();
  if me.id is null then raise exception 'not allowed' using errcode = '42501'; end if;
  return app.home_of(me) || jsonb_build_object('push', exists (select 1 from public.pushes x where x.person_id = me.id),
    'events', case when me.kind <> 'student' then (select coalesce(jsonb_agg(to_jsonb(e) - 'person_id'), '[]') from public.events e where e.person_id = me.id) end);
end $$;
create or replace function public.peek(person uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p public.people;
begin
  if not app.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into p from public.people where id = person and kind <> 'admin';
  if p.id is null then raise exception 'gone' using errcode = 'P0002'; end if;
  return app.home_of(p);
end $$;
create or replace function app.falls(day date, rule jsonb, skip date[], d date) returns boolean
language sql immutable set search_path = '' as $$
  select d >= day and not d = any (skip) and case when rule is null then d = day
    when rule ->> 'until' is not null and d > (rule ->> 'until')::date then false
    else case rule ->> 'f'
      when 'd' then (d - day) % (rule ->> 'n')::int = 0
      -- weeks begin on Saturday
      when 'w' then rule -> 'd' @> to_jsonb(extract(dow from d)::int)
        and (((d - (extract(dow from d)::int + 1) % 7) - (day - (extract(dow from day)::int + 1) % 7)) / 7) % (rule ->> 'n')::int = 0
      when 'm' then extract(day from d) = extract(day from day)
        and ((extract(year from d) - extract(year from day)) * 12 + extract(month from d) - extract(month from day))::int % (rule ->> 'n')::int = 0
      when 'y' then to_char(d, 'MM-DD') = to_char(day, 'MM-DD') and (extract(year from d) - extract(year from day))::int % (rule ->> 'n')::int = 0
      else false end end
$$;
create or replace function app.clock(t text) returns text
language sql immutable set search_path = '' as $$
  select coalesce(nullif(left(t, 2)::int % 12, 0), 12) || case when right(t, 2) = '00' then '' else ':' || right(t, 2) end || case when left(t, 2)::int < 12 then ' ص' else ' م' end
$$;
create or replace function app.before(m int) returns text
language sql immutable set search_path = '' as $$
  select case when m = 0 then 'دلوقتي' when m = 1440 then 'بكرا' when m % 1440 = 0 then 'بعد ' || m / 1440 || ' يوم' when m = 60 then 'بعد ساعة' when m = 120 then 'بعد ساعتين' when m % 60 = 0 then 'بعد ' || m / 60 || ' ساعات' when m between 3 and 10 then 'بعد ' || m || ' دقايق' else 'بعد ' || m || ' دقيقة' end
$$;
create or replace function public.save_push(endpoint text, key text, auth text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.pid();
begin
  if me is null then raise exception 'not allowed' using errcode = '42501'; end if;
  insert into public.pushes as p (endpoint, person_id, key, auth) values (save_push.endpoint, me, save_push.key, save_push.auth)
  on conflict on constraint pushes_pkey do update set person_id = me, key = excluded.key, auth = excluded.auth, created_at = now();
  delete from public.pushes p where p.person_id = me and p.endpoint not in (select q.endpoint from public.pushes q where q.person_id = me order by q.created_at desc limit 6);
end $$;
create or replace function public.drop_push(endpoint text) returns void
language sql security definer set search_path = '' as $$ delete from public.pushes p where p.endpoint = drop_push.endpoint and p.person_id = app.pid() $$;
create or replace function app.due(moment timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare here timestamp := moment at time zone 'Africa/Cairo'; late interval := interval '10 minutes'; ahead int := 30; out jsonb;
begin
  with said as (
    select 'e' || e.id || c.d || ' ' || e.t as key, e.person_id, e.title as title, app.before(e.alarm) || '، ' || app.clock(e.t) || case e.mode when 'on' then '، أونلاين' when 'off' then '، أوفلاين' else '' end as body, 'calendar' as url
    from public.events e cross join lateral (select distinct (here + make_interval(mins => e.alarm) - x)::date as d from unnest(array[interval '0', late]) x) c
    where e.t is not null and e.alarm is not null and app.falls(e.day, e.rule, e.skip, c.d)
      and c.d + e.t::time - make_interval(mins => e.alarm) > here - late and c.d + e.t::time - make_interval(mins => e.alarm) <= here
      and exists (select 1 from public.pushes p where p.person_id = e.person_id)
      -- a lesson of his own group, written down here as well: when the group moves or cancels it, this keeps quiet
      and not exists (select 1 from public.groups g, jsonb_array_elements(g.moves) as put(off) where g.open and g.instructor_id = e.person_id and g.academy_id = e.academy_id and put.off ->> 'day' = c.d::text and coalesce(put.off ->> 't', e.t) = e.t)
    union all
    select 'g' || g.id || l.d || ' ' || l.t || ' ' || w.id, w.id, g.name, 'الحصة ' || app.before(ahead) || '، ' || app.clock(l.t), ''
    from public.groups g cross join lateral (
      -- the weekly lessons without the ones that were moved, and where those went
      select c.d, x ->> 't' as t from jsonb_array_elements(g.slots) x cross join lateral (select distinct (here + make_interval(mins => ahead) - y)::date as d from unnest(array[interval '0', late]) y) c
      where (x ->> 'd')::int = extract(dow from c.d) and not exists (select 1 from jsonb_array_elements(g.moves) m where m ->> 'day' = c.d::text and coalesce(m ->> 't', x ->> 't') = x ->> 't')
      union select (m #>> '{to,day}')::date, m #>> '{to,t}' from jsonb_array_elements(g.moves) m where jsonb_typeof(m -> 'to') = 'object') l
    join public.people w on w.status = 'active' and (w.id = g.instructor_id or (w.kind = 'student' and app.flag('s_lessons') and exists (select 1 from public.members m where m.group_id = g.id and m.person_id = w.id)))
    where g.open and l.d + l.t::time - make_interval(mins => ahead) > here - late and l.d + l.t::time - make_interval(mins => ahead) <= here
      and exists (select 1 from public.pushes p where p.person_id = w.id)
      -- written down in one's own calendar as well, with an alarm: once is enough
      and not exists (select 1 from public.events e where e.person_id = w.id and e.t = l.t and e.alarm is not null and app.falls(e.day, e.rule, e.skip, l.d))
    union all
    select 'n' || n.id || ' ' || w.id, w.id, 'GN+', left(n.text, 180), ''
    from public.news n join public.people w on w.status = 'active' and w.kind <> 'admin' and app.hears(w.id, n.id)
    where n.created_at > moment - late and n.created_at <= moment and exists (select 1 from public.pushes p where p.person_id = w.id)
  ), fresh as (insert into public.rung (key) select distinct key from said on conflict do nothing returning key)
  select jsonb_agg(jsonb_build_object('endpoint', p.endpoint, 'key', p.key, 'auth', p.auth, 'title', s.title, 'body', s.body, 'url', s.url, 'tag', md5(s.key)))
  into out from said s join fresh f on f.key = s.key join public.pushes p on p.person_id = s.person_id;
  delete from public.rung where at < moment - interval '20 days';
  return out;
end $$;
create trigger forget before delete on public.academies for each row execute function app.forget_academy();

do $$
declare t text;
begin
  foreach t in array array['academies', 'course_people', 'news', 'settings', 'events', 'pushes', 'rung'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    if t not in ('events', 'pushes', 'rung') then
      execute format('grant select, insert, update, delete on public.%I to authenticated', t);
      execute format('create policy office on public.%I for all to authenticated using ((select app.is_admin())) with check ((select app.is_admin()))', t);
    end if;
  end loop;
end $$;
grant select, insert, update, delete on public.events to authenticated;
create policy own on public.events for all to authenticated using (person_id = (select app.staff_pid())) with check (person_id = (select app.staff_pid()));

-- nobody runs anything unless it is listed here
revoke execute on all functions in schema app from public, anon;
grant execute on all functions in schema app to authenticated, service_role;
revoke execute on function app.home_of(public.people), app.due(timestamptz) from authenticated;
revoke execute on function public.loose_login(text) from public, anon, authenticated;
grant execute on function public.loose_login(text) to service_role;
revoke execute on function public.ping(), public.whoami(), public.admin_all(), public.arrange_files(uuid[]), public.approve(uuid, text, uuid), public.make_invite(uuid), public.home(), public.peek(uuid), public.door(text, boolean), public.save_push(text, text, text), public.drop_push(text),
  public.save_session(uuid, date, int, text, jsonb), public.load_study(uuid), public.save_study(uuid, text, bigint), public.mark_done(uuid, boolean),
  public.track(uuid, boolean, int, numeric, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.whoami(), public.admin_all(), public.arrange_files(uuid[]), public.approve(uuid, text, uuid), public.make_invite(uuid), public.home(), public.peek(uuid), public.door(text, boolean), public.save_push(text, text, text), public.drop_push(text),
  public.save_session(uuid, date, int, text, jsonb), public.load_study(uuid), public.save_study(uuid, text, bigint), public.mark_done(uuid, boolean),
  public.track(uuid, boolean, int, numeric, jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.ping(), public.door(text, boolean) to anon, authenticated;
