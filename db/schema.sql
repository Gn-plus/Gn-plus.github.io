-- GN+ platform database (Supabase / Postgres).
-- The office (admin) works on the tables directly. Instructors and students never touch a
-- table: they get what is theirs through the functions at the bottom, and nothing else.

create schema if not exists app;
revoke all on schema app from public;
grant usage on schema app to authenticated, service_role;

-- 010 1234 5678, +2010…, ٠١٠… are all the same number: 201012345678
create or replace function app.phone(t text) returns text
language sql immutable set search_path = '' as $$
  select nullif(case
    when n ~ '^01[0-9]{9}$' then '2' || n
    when n ~ '^1[0-9]{9}$' then '20' || n
    else n end, '')
  from (select regexp_replace(regexp_replace(
    translate(coalesce(t, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'), '[^0-9]', '', 'g'), '^00', '') as n) d
$$;

create or replace function app.good_marks(j jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(j) = 'object'
    and not exists (select 1 from jsonb_each_text(j) where value not in ('p', 'l', 'a'))
$$;

-- ------------------------------------------------------------------ tables

create table public.people (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'student' check (kind in ('student', 'instructor', 'admin')),
  status text not null default 'active' check (status in ('active', 'paused', 'left')),
  name text not null check (char_length(name) between 2 and 80),
  phone text unique check (phone ~ '^[0-9]{8,15}$'),
  email text not null default '' check (char_length(email) <= 120),
  level text not null default '' check (char_length(level) <= 60),
  rate numeric(10, 2) not null default 0 check (rate >= 0),          -- instructors: per hour
  note text not null default '' check (char_length(note) <= 2000),   -- only the office reads this
  user_id uuid unique references auth.users (id) on delete set null,
  since date not null default current_date,
  created_at timestamptz not null default now()
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  lang text not null default 'nl' check (lang in ('nl', 'de', 'en')),
  level text not null default 'A1' check (char_length(level) <= 10),
  instructor_id uuid references public.people (id) on delete set null,
  slots jsonb not null default '[]' check (jsonb_typeof(slots) = 'array'),   -- [{"d":6,"t":"19:00","m":120}], 0 = Sunday
  link text not null default '' check (link = '' or link ~* '^https?://'),
  note text not null default '' check (char_length(note) <= 500),
  open boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.groups (instructor_id);

create table public.members (
  group_id uuid not null references public.groups (id) on delete cascade,
  person_id uuid not null references public.people (id) on delete cascade,
  since date not null default current_date,
  primary key (group_id, person_id)
);
create index on public.members (person_id);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  day date not null,
  minutes int not null default 120 check (minutes between 10 and 720),
  topic text not null default '' check (char_length(topic) <= 200),
  att jsonb not null default '{}' check (app.good_marks(att)),       -- person id -> p present, l late, a absent
  instructor_id uuid references public.people (id) on delete set null,
  rate numeric(10, 2) not null default 0,                            -- what an hour cost on that day
  by_id uuid references public.people (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (group_id, day)
);
create index on public.sessions (instructor_id);

create table public.ledger (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people (id) on delete cascade,
  type text not null check (type in ('due', 'payment', 'payout')),   -- student owes, student paid, instructor was paid
  amount numeric(10, 2) not null check (amount > 0),
  day date not null default current_date,
  note text not null default '' check (char_length(note) <= 200),
  created_at timestamptz not null default now()
);
create index on public.ledger (person_id);

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 80),
  lang text not null default 'nl' check (lang in ('nl', 'de', 'en')),
  level text not null default 'A1' check (char_length(level) <= 10),
  about text not null default '' check (char_length(about) <= 500),
  units jsonb not null default '[]' check (jsonb_typeof(units) = 'array'),   -- [{"id":"k3f9","t":"Thema 1: Hallo"}], in order
  audience text not null default 'groups' check (audience in ('all', 'groups', 'staff')),
  shown boolean not null default true,
  pos int not null default 0,
  created_at timestamptz not null default now()
);

create table public.course_groups (
  course_id uuid not null references public.courses (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  primary key (course_id, group_id)
);
create index on public.course_groups (group_id);

create table public.files (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('html', 'file', 'link')),
  title text not null check (char_length(title) between 1 and 160),
  folder text not null default '' check (char_length(folder) <= 60),
  note text not null default '' check (char_length(note) <= 500),
  path text unique,
  name text not null default '',
  mime text not null default '',
  size bigint not null default 0,
  url text check (url ~* '^https?://'),
  audience text not null default 'all' check (audience in ('all', 'groups', 'staff')),
  shown boolean not null default true,
  created_at timestamptz not null default now(),
  course_id uuid references public.courses (id) on delete cascade,
  unit text not null default '',                                     -- the id of a unit of that course
  pos int not null default 0,
  check ((kind = 'link') = (url is not null) and (kind = 'link') = (path is null))
);
create index on public.files (course_id);

create table public.file_groups (
  file_id uuid not null references public.files (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  primary key (file_id, group_id)
);
create index on public.file_groups (group_id);

create table public.study (                                           -- what a student did in a file
  file_id uuid not null references public.files (id) on delete cascade,
  person_id uuid not null references public.people (id) on delete cascade,
  opens int not null default 0,
  minutes int not null default 0,
  last_at timestamptz not null default now(),
  pct numeric(4, 3),
  items jsonb not null default '[]',
  quizzes jsonb not null default '[]',
  misses jsonb not null default '{}',
  data text check (char_length(data) <= 500000),
  saved_at bigint not null default 0,
  finished boolean not null default false,
  primary key (file_id, person_id)
);
create index on public.study (person_id);

create table public.study_days (
  person_id uuid not null references public.people (id) on delete cascade,
  day date not null,
  minutes int not null default 0,
  primary key (person_id, day)
);

create table public.requests (                                        -- signed up, waiting for the office
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  kind text not null check (kind in ('student', 'instructor')),
  name text not null check (char_length(name) between 2 and 80),
  phone text not null unique check (phone ~ '^[0-9]{8,15}$'),
  level text not null default '' check (char_length(level) <= 60),
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);

create table public.invites (                                         -- one open sign-in link per person, only its hash is kept
  person_id uuid primary key references public.people (id) on delete cascade,
  hash text not null unique,
  expires_at timestamptz not null
);

-- ------------------------------------------------------------------ triggers

create or replace function app.tidy_person() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.name := btrim(regexp_replace(new.name, '\s+', ' ', 'g'));
  new.phone := app.phone(new.phone);
  return new;
end $$;
create trigger tidy before insert or update on public.people for each row execute function app.tidy_person();

-- the platform can never be left without an office account
create or replace function app.keep_an_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.kind = 'admin' and old.status = 'active'
     and (tg_op = 'DELETE' or new.kind <> 'admin' or new.status <> 'active')
     and not exists (select 1 from public.people p where p.kind = 'admin' and p.status = 'active' and p.id <> old.id) then
    raise exception 'last admin' using errcode = 'P0001';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger keep_an_admin before update or delete on public.people for each row execute function app.keep_an_admin();

create or replace function app.fill_session() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.instructor_id is null then
    select g.instructor_id into new.instructor_id from public.groups g where g.id = new.group_id;
  end if;
  if tg_op = 'INSERT' or new.instructor_id is distinct from old.instructor_id then
    new.rate := coalesce((select p.rate from public.people p where p.id = new.instructor_id), 0);
  end if;
  return new;
end $$;
create trigger fill before insert or update on public.sessions for each row execute function app.fill_session();

-- ------------------------------------------------------------------ who is asking

create or replace function app.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.people where user_id = (select auth.uid()) and kind = 'admin' and status = 'active')
$$;
create or replace function app.pid() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.people where user_id = (select auth.uid()) and status = 'active'
$$;
-- may the person who is asking see this course?
create or replace function app.sees_course(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.is_admin() or exists (
    select 1 from public.courses x join public.people p on p.id = app.pid()
    where x.id = c and x.shown and case p.kind
      when 'instructor' then x.audience in ('all', 'staff') or exists (
        select 1 from public.course_groups cg join public.groups g on g.id = cg.group_id
        where cg.course_id = x.id and g.instructor_id = p.id)
      else x.audience = 'all' or (x.audience = 'groups' and exists (
        select 1 from public.course_groups cg join public.members m on m.group_id = cg.group_id
        where cg.course_id = x.id and m.person_id = p.id)) end)
$$;
-- and this file? Inside a course both have to allow it: "all" on the file then means everybody in the course
create or replace function app.sees(f uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.is_admin() or exists (
    select 1 from public.files x join public.people p on p.id = app.pid()
    where x.id = f and x.shown and (x.course_id is null or app.sees_course(x.course_id)) and case p.kind
      when 'instructor' then x.audience in ('all', 'staff') or exists (
        select 1 from public.file_groups fg join public.groups g on g.id = fg.group_id
        where fg.file_id = x.id and g.instructor_id = p.id)
      else x.audience = 'all' or (x.audience = 'groups' and exists (
        select 1 from public.file_groups fg join public.members m on m.group_id = fg.group_id
        where fg.file_id = x.id and m.person_id = p.id)) end)
$$;
create or replace function app.sees_path(n text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.files x where x.path = n and app.sees(x.id))
$$;
create or replace function app.add_counts(a jsonb, b jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(k, v), '{}') from (
    select key as k, sum(value::int) as v
    from (select * from jsonb_each_text(a) union all select * from jsonb_each_text(b)) u
    group by key order by sum(value::int) desc limit 60) t
$$;

-- ------------------------------------------------------------------ permissions

do $$
declare t text;
begin
  foreach t in array array['people', 'groups', 'members', 'sessions', 'ledger', 'courses', 'course_groups', 'files', 'file_groups', 'study', 'study_days', 'requests', 'invites'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    if t <> 'invites' then
      execute format('grant select, insert, update, delete on public.%I to authenticated', t);
      execute format('create policy office on public.%I for all to authenticated using ((select app.is_admin())) with check ((select app.is_admin()))', t);
    end if;
  end loop;
end $$;

insert into storage.buckets (id, name, public, file_size_limit)
values ('files', 'files', false, 52428800) on conflict (id) do nothing;
create policy gn_office on storage.objects for all to authenticated
  using (bucket_id = 'files' and (select app.is_admin())) with check (bucket_id = 'files' and (select app.is_admin()));
create policy gn_read on storage.objects for select to authenticated
  using (bucket_id = 'files' and app.sees_path(name));

-- ------------------------------------------------------------------ functions people call

create or replace function public.ping() returns text language sql stable set search_path = '' as $$ select 'ok' $$;

create or replace function public.whoami() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select jsonb_build_object('role', case when p.status = 'active' then p.kind else 'stopped' end, 'id', p.id, 'name', p.name)
       from public.people p where p.user_id = (select auth.uid())),
    (select jsonb_build_object('role', 'waiting', 'name', r.name) from public.requests r where r.user_id = (select auth.uid())),
    jsonb_build_object('role', null))
$$;

-- everything the office screen needs, in one go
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
        (select coalesce(jsonb_agg(x.group_id), '[]') from public.course_groups x where x.course_id = c.id))), '[]') from public.courses c),
    'files', (select coalesce(jsonb_agg(to_jsonb(f) || jsonb_build_object('groups',
        (select coalesce(jsonb_agg(x.group_id), '[]') from public.file_groups x where x.file_id = f.id))), '[]') from public.files f),
    'requests', (select coalesce(jsonb_agg(to_jsonb(r) - 'user_id'), '[]') from public.requests r),
    'study', (select coalesce(jsonb_agg(to_jsonb(s) - 'data' - 'saved_at'), '[]') from public.study s),
    'days', (select coalesce(jsonb_agg(to_jsonb(d)), '[]') from public.study_days d where d.day > current_date - 15));
end $$;

-- put files in the order given
create or replace function public.arrange_files(ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.files f set pos = o.n from unnest(ids) with ordinality as o(id, n) where f.id = o.id;
end $$;

-- accept somebody who signed up: tie the login to the record the office already has, or make one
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
    insert into public.people (kind, name, phone, level, note, user_id)
    values (as_kind, r.name, r.phone, r.level, r.note, r.user_id) returning * into p;
  else
    if p.user_id is not null then raise exception 'has account' using errcode = '23505'; end if;
    if p.kind <> as_kind then raise exception 'other kind' using errcode = '22023'; end if;
    update public.people set user_id = r.user_id, status = 'active' where id = p.id;
  end if;
  delete from public.requests where id = r.id;
  if grp is not null and as_kind = 'student' then
    insert into public.members (group_id, person_id) values (grp, p.id) on conflict do nothing;
  end if;
  return p.id;
end $$;

-- a link with which one person picks a password, also used when a password is forgotten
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
  on conflict (person_id) do update set hash = excluded.hash, expires_at = excluded.expires_at;
  return c;
end $$;

-- only the accounts function may ask: is there a login with this number that belongs to nobody?
-- It is left behind when a sign-up breaks off, or when somebody plays with the public sign-up address.
create or replace function public.loose_login(number text) returns uuid
language sql stable security definer set search_path = '' as $$
  select u.id from auth.users u where u.email = number || '@gnplus.invalid'
    and not exists (select 1 from public.people p where p.user_id = u.id)
    and not exists (select 1 from public.requests r where r.user_id = u.id)
$$;

-- first screen of an instructor or a student
create or replace function public.home() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me public.people;
begin
  select * into me from public.people where id = app.pid();
  if me.id is null then raise exception 'not allowed' using errcode = '42501'; end if;
  return jsonb_build_object(
    'me', jsonb_build_object('id', me.id, 'name', me.name, 'kind', me.kind, 'level', me.level),
    'groups', case when me.kind = 'student' then
      (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'lang', g.lang, 'level', g.level, 'slots', g.slots, 'link', g.link,
          'instructor', (select i.name from public.people i where i.id = g.instructor_id),
          'sessions', (select coalesce(jsonb_agg(jsonb_build_object('day', s.day, 'topic', s.topic, 'minutes', s.minutes, 'mark', s.att ->> me.id::text) order by s.day desc), '[]')
                       from public.sessions s where s.group_id = g.id and s.att ? me.id::text))), '[]')
       from public.groups g join public.members m on m.group_id = g.id and m.person_id = me.id where g.open)
      else
      (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'lang', g.lang, 'level', g.level, 'slots', g.slots, 'link', g.link, 'note', g.note,
          'members', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name) order by p.name), '[]')
                      from public.members m join public.people p on p.id = m.person_id where m.group_id = g.id and p.status = 'active'),
          'sessions', (select coalesce(jsonb_agg(jsonb_build_object('day', s.day, 'topic', s.topic, 'minutes', s.minutes, 'att', s.att) order by s.day desc), '[]')
                       from public.sessions s where s.group_id = g.id and s.day > current_date - 200))), '[]')
       from public.groups g where g.instructor_id = me.id and g.open) end,
    'courses', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'lang', c.lang, 'level', c.level, 'about', c.about, 'units', c.units,
          'staff', me.kind <> 'student' and c.audience = 'staff') order by c.pos, c.created_at), '[]')
       from public.courses c where app.sees_course(c.id)),
    'files', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'title', f.title, 'folder', f.folder, 'note', f.note, 'path', f.path,
          'name', f.name, 'size', f.size, 'url', f.url, 'created_at', f.created_at, 'course_id', f.course_id, 'unit', f.unit, 'pos', f.pos,
          'staff', me.kind <> 'student' and f.audience = 'staff',
          'groups', (select coalesce(jsonb_agg(x.group_id), '[]') from public.file_groups x where x.file_id = f.id),
          'study', (select jsonb_build_object('minutes', s.minutes, 'pct', s.pct, 'last_at', s.last_at, 'finished', s.finished, 'quizzes', s.quizzes, 'misses', s.misses)
                    from public.study s where s.file_id = f.id and s.person_id = me.id))
          order by f.created_at desc), '[]')
       from public.files f where app.sees(f.id)),
    'taught', case when me.kind <> 'student' then
      (select coalesce(jsonb_agg(jsonb_build_object('day', s.day, 'minutes', s.minutes, 'group_id', s.group_id) order by s.day desc), '[]')
       from public.sessions s where s.instructor_id = me.id and s.day > current_date - 70) end,
    'study', case when me.kind <> 'student' then
      (select coalesce(jsonb_agg(jsonb_build_object('file_id', s.file_id, 'person_id', s.person_id, 'minutes', s.minutes, 'last_at', s.last_at, 'pct', s.pct, 'quizzes', s.quizzes, 'misses', s.misses)), '[]')
       from public.study s where app.sees(s.file_id) and s.person_id in (
         select m.person_id from public.members m join public.groups g on g.id = m.group_id where g.instructor_id = me.id and g.open)) end);
end $$;

-- attendance: the office, or the instructor of that group
create or replace function public.save_session(g uuid, d date, mins int, about text, marks jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare office boolean := app.is_admin(); me uuid := app.pid(); s public.sessions;
begin
  if not office then
    if me is null or not exists (select 1 from public.groups x where x.id = g and x.instructor_id = me and x.open) then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    if d > current_date + 1 or d < current_date - 45 then raise exception 'day' using errcode = '22023'; end if;
  end if;
  if exists (select 1 from jsonb_object_keys(marks) k
             where not exists (select 1 from public.members m where m.group_id = g and m.person_id::text = k)
               and not exists (select 1 from public.sessions x where x.group_id = g and x.day = d and x.att ? k)) then
    raise exception 'not in the group' using errcode = '22023';
  end if;
  insert into public.sessions (group_id, day, minutes, topic, att, by_id)
  values (g, d, mins, coalesce(btrim(about), ''), marks, me)
  on conflict (group_id, day) do update set minutes = excluded.minutes, topic = excluded.topic, att = excluded.att, by_id = excluded.by_id
  returning * into s;
  return case when office then to_jsonb(s) else to_jsonb(s) - 'rate' end;
end $$;

-- a student's own work inside a file
create or replace function app.student_of(f uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare me uuid;
begin
  select id into me from public.people where user_id = (select auth.uid()) and status = 'active' and kind = 'student';
  if me is null or not app.sees(f) then raise exception 'not allowed' using errcode = '42501'; end if;
  return me;
end $$;
create or replace function public.load_study(f uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('data', s.data, 'at', s.saved_at) from public.study s where s.file_id = f and s.person_id = app.student_of(f)
$$;
create or replace function public.save_study(f uuid, work text, at bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.student_of(f);
begin
  insert into public.study (file_id, person_id, data, saved_at) values (f, me, work, at)
  on conflict (file_id, person_id) do update set data = excluded.data, saved_at = excluded.saved_at, last_at = now();
end $$;
-- tick a file off, or take the tick away
create or replace function public.mark_done(f uuid, yes boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.student_of(f);
begin
  insert into public.study (file_id, person_id, finished) values (f, me, coalesce(yes, true))
  on conflict (file_id, person_id) do update set finished = excluded.finished, last_at = now();
end $$;
create or replace function public.track(f uuid, opened boolean default false, mins int default 0, done numeric default null,
  points jsonb default null, quiz jsonb default null, wrong jsonb default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.student_of(f); m int := least(greatest(coalesce(mins, 0), 0), 10);
begin
  if pg_column_size(points) > 8000 or pg_column_size(quiz) > 8000 or pg_column_size(wrong) > 8000
     or coalesce(jsonb_typeof(points), 'array') <> 'array' or coalesce(jsonb_typeof(quiz), 'array') <> 'array' or coalesce(jsonb_typeof(wrong), 'object') <> 'object' then
    raise exception 'too much' using errcode = '22023';
  end if;
  insert into public.study as s (file_id, person_id, opens, minutes, pct, items, quizzes, misses, finished)
  values (f, me, coalesce(opened, false)::int, m, case when done is not null then least(greatest(done, 0), 1) end, coalesce(points, '[]'), coalesce(quiz, '[]'), app.add_counts(coalesce(wrong, '{}'), '{}'), coalesce(done, 0) >= 1)
  on conflict (file_id, person_id) do update set
    opens = s.opens + excluded.opens, minutes = s.minutes + excluded.minutes, last_at = now(),
    pct = coalesce(excluded.pct, s.pct), finished = s.finished or excluded.finished,
    items = case when points is null then s.items else excluded.items end,
    quizzes = (select coalesce(jsonb_agg(t.q order by t.n), '[]') from (
      select e.q, e.n from jsonb_array_elements(s.quizzes || excluded.quizzes) with ordinality as e(q, n) order by e.n desc limit 30) t),
    misses = app.add_counts(s.misses, excluded.misses);
  if m > 0 then
    insert into public.study_days (person_id, day, minutes) values (me, (now() at time zone 'Africa/Cairo')::date, m)
    on conflict (person_id, day) do update set minutes = public.study_days.minutes + excluded.minutes;
  end if;
end $$;

-- nobody runs anything unless it is listed here
revoke execute on all functions in schema app from public, anon;
grant execute on all functions in schema app to authenticated, service_role;
revoke execute on function public.loose_login(text) from public, anon, authenticated;
grant execute on function public.loose_login(text) to service_role;
revoke execute on function public.ping(), public.whoami(), public.admin_all(), public.arrange_files(uuid[]), public.approve(uuid, text, uuid), public.make_invite(uuid), public.home(),
  public.save_session(uuid, date, int, text, jsonb), public.load_study(uuid), public.save_study(uuid, text, bigint), public.mark_done(uuid, boolean),
  public.track(uuid, boolean, int, numeric, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.whoami(), public.admin_all(), public.arrange_files(uuid[]), public.approve(uuid, text, uuid), public.make_invite(uuid), public.home(),
  public.save_session(uuid, date, int, text, jsonb), public.load_study(uuid), public.save_study(uuid, text, bigint), public.mark_done(uuid, boolean),
  public.track(uuid, boolean, int, numeric, jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.ping() to anon, authenticated;
