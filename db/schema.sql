-- GN+ platform database (Supabase / Postgres).
-- The office (admin) works on the tables directly. Instructors and students never touch a
-- table: they get what is theirs through the functions at the bottom, and nothing else.
-- The one exception is events: a calendar belongs to its owner, and nobody else can read it.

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

create or replace function app.today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Africa/Cairo')::date $$;

-- ------------------------------------------------------------------ tables

-- what kind of student somebody is: the plain one, or one of an academy with its own sign
create table public.academies (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,23}$' and slug <> 'instructor'),   -- the sign-up link: #new-gn
  name text not null check (char_length(name) between 1 and 40),
  color text not null default '#21468B' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  logo text check (char_length(logo) <= 200000 and logo ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$'),
  plain boolean not null default false,                              -- belongs to no academy; this row always stays
  listed boolean not null default true,                              -- offered to everybody who signs up
  open boolean not null default false,                               -- stands on the door, also while the switch `academies` hides the others
  codes text not null default '' check (char_length(codes) <= 80),   -- how a calendar writes it: "tu tlp"
  pay numeric(10, 2) not null default 0 check (pay >= 0),            -- what an hour there brings the office
  pos int not null default 0,
  created_at timestamptz not null default now()
);
insert into public.academies (id, slug, name, color, plain, codes, pos) values
  ('00000000-0000-4000-8000-000000000001', 'student', 'طلاب عاديين', '#50658C', true, '', 0),
  ('00000000-0000-4000-8000-000000000002', 'gn', 'GN+', '#21468B', false, 'gn', 1);      -- other academies are added by the office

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
  created_at timestamptz not null default now(),
  academy_id uuid not null default '00000000-0000-4000-8000-000000000001' references public.academies (id) on delete set default,
  seen_at timestamptz,                                               -- when this person was last here
  forgot_at timestamptz,                                             -- asked the office for a new password, and has no link yet
  code text unique check (code ~ '^[0-9]{4}$')                       -- a student's own number (012), given by app.give_code()
);
create index on public.people (academy_id);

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
  created_at timestamptz not null default now(),
  academy_id uuid not null default '00000000-0000-4000-8000-000000000001' references public.academies (id) on delete set default,
  moves jsonb not null default '[]' check (jsonb_typeof(moves) = 'array')    -- one lesson put off or cancelled: [{"day":"2026-12-20","t":"19:00","to":{"day":"2026-12-21","t":"18:00","m":120}}], to = null: cancelled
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
  units jsonb not null default '[]' check (jsonb_typeof(units) = 'array'),   -- [{"id":"k3f9","t":"Thema 1: Hallo","on":"2027-01-03"}], in order; "on": not before that day
  audience text not null default 'groups' check (audience in ('all', 'groups', 'staff')),
  shown boolean not null default true,
  pos int not null default 0,
  created_at timestamptz not null default now(),
  academies uuid[] not null default '{}',                            -- with audience "groups": also everybody of these academies
  key text unique                                                    -- the name by which whoever writes a course finds it again
);

create table public.course_groups (
  course_id uuid not null references public.courses (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  primary key (course_id, group_id)
);
create index on public.course_groups (group_id);

create table public.course_people (                                   -- one course for one student, if need be up to a day
  course_id uuid not null references public.courses (id) on delete cascade,
  person_id uuid not null references public.people (id) on delete cascade,
  until date,
  primary key (course_id, person_id)
);
create index on public.course_people (person_id);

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
  academies uuid[] not null default '{}',
  free boolean not null default false,                              -- a PDF: may students keep a copy, or only read it here?
  check ((kind = 'link') = (url is not null) and (kind = 'link') = (path is null))
);
create index on public.files (course_id);
create table public.lessons (                                        -- a lesson made of data: src/les.txt draws it
  file_id uuid primary key references public.files (id) on delete cascade,
  data jsonb not null
);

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
  created_at timestamptz not null default now(),
  academy_id uuid not null default '00000000-0000-4000-8000-000000000001' references public.academies (id) on delete set default
);

create table public.invites (                                         -- one open sign-in link per person, only its hash is kept
  person_id uuid primary key references public.people (id) on delete cascade,
  hash text not null unique,
  expires_at timestamptz not null,
  own boolean not null default false                                 -- made by this person's own fingerprint, not by the office
);

create table public.fingers (                                        -- a phone or computer that answers for its owner after a fingerprint, a face or the code of its lock (a passkey); the half kept here cannot open anything
  id text primary key check (char_length(id) between 16 and 1400 and id ~ '^[A-Za-z0-9_-]+$'),
  person_id uuid not null references public.people (id) on delete cascade,
  key text not null check (char_length(key) between 40 and 3000),
  alg int not null check (alg in (-7, -257)),
  answered bigint not null default 0,                                -- when the last question it answered was asked (ms): that one and older ones are not accepted again
  made_at timestamptz not null default now()
);
create index on public.fingers (person_id);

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

-- a free number from 1000 to 9999
create or replace function app.new_code() returns text
language plpgsql volatile set search_path = '' as $$
declare c text;
begin
  if (select count(*) from public.people where code is not null) >= 8900 then raise exception 'no codes left' using errcode = 'P0001'; end if;
  loop
    c := (1000 + floor(random() * 9000))::int::text;
    exit when not exists (select 1 from public.people where code = c);
  end loop;
  return c;
end $$;

-- a student gets one when added, and keeps it for good
create or replace function app.give_code() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.code is not null then new.code := old.code; end if;
  if new.kind = 'student' and new.code is null then new.code := app.new_code(); end if;
  return new;
end $$;
create trigger give_code before insert or update on public.people for each row execute function app.give_code();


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

-- an academy goes: its students become plain ones by themselves, its name has to leave the lists too
create or replace function app.forget_academy() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.plain then raise exception 'stays' using errcode = 'P0001'; end if;
  update public.courses set academies = array_remove(academies, old.id) where old.id = any (academies);
  update public.files set academies = array_remove(academies, old.id) where old.id = any (academies);
  update public.news set academies = array_remove(academies, old.id) where old.id = any (academies);
  return old;
end $$;
create trigger forget before delete on public.academies for each row execute function app.forget_academy();

-- ------------------------------------------------------------------ who is asking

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
-- whose calendar is this? only the office and instructors have one
create or replace function app.staff_pid() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.people p where p.user_id = (select auth.uid()) and (p.kind = 'instructor' or (p.kind = 'admin' and app.let_in(p.id))) and p.status = 'active'
$$;
-- a switch of the office; as long as it said nothing, these are on
create or replace function app.flag(k text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select (s.data -> k)::boolean from public.settings s where jsonb_typeof(s.data -> k) = 'boolean'),
    k in ('join_student', 'join_instructor', 's_lessons', 's_attendance', 's_results', 'i_results'))
$$;

-- may this person see this course?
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
-- has the day of its unit come?
create or replace function app.begun(c uuid, u text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.courses x, jsonb_array_elements(x.units) y where x.id = c and y ->> 'id' = u and (y ->> 'on') > app.today()::text)
$$;
-- and this file? Inside a course both have to allow it: "all" on the file then means everybody in the course
create or replace function app.may(who uuid, f uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.files x join public.people p on p.id = who
    where x.id = f and x.shown and (x.course_id is null or app.may_course(who, x.course_id)) and case p.kind
      when 'instructor' then x.audience in ('all', 'staff') or exists (
        select 1 from public.groups g where g.instructor_id = p.id and (
          exists (select 1 from public.file_groups fg where fg.file_id = x.id and fg.group_id = g.id)
          or exists (select 1 from public.members m join public.people s on s.id = m.person_id where m.group_id = g.id and s.academy_id = any (x.academies))))
      else app.begun(x.course_id, x.unit) and (x.audience = 'all' or (x.audience = 'groups' and (p.academy_id = any (x.academies) or exists (
        select 1 from public.file_groups fg join public.members m on m.group_id = fg.group_id
        where fg.file_id = x.id and m.person_id = p.id)))) end)
$$;
-- is this word meant for this person?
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
-- the same two, for whoever is asking
create or replace function app.sees_course(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select app.is_admin() or app.may_course(app.pid(), c) $$;
create or replace function app.sees(f uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select app.is_admin() or app.may(app.pid(), f) $$;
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
  foreach t in array array['people', 'groups', 'members', 'sessions', 'ledger', 'courses', 'course_groups', 'files', 'file_groups', 'lessons', 'study', 'study_days', 'requests', 'invites', 'academies', 'course_people', 'news', 'settings', 'events', 'pushes', 'rung', 'devices', 'fingers'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    if t not in ('invites', 'events', 'pushes', 'rung', 'fingers', 'devices') then
      execute format('grant select, insert, update, delete on public.%I to authenticated', t);
      execute format('create policy office on public.%I for all to authenticated using ((select app.is_admin())) with check ((select app.is_admin()))', t);
    end if;
  end loop;
end $$;

grant select, insert, update, delete on public.events to authenticated;
create policy own on public.events for all to authenticated using (person_id = (select app.staff_pid())) with check (person_id = (select app.staff_pid()));

insert into storage.buckets (id, name, public, file_size_limit)
values ('files', 'files', false, 52428800) on conflict (id) do nothing;
create policy gn_office on storage.objects for all to authenticated
  using (bucket_id = 'files' and (select app.is_admin())) with check (bucket_id = 'files' and (select app.is_admin()));
create policy gn_read on storage.objects for select to authenticated
  using (bucket_id = 'files' and app.sees_path(name));

-- ------------------------------------------------------------------ functions people call

create or replace function public.ping() returns text language sql stable set search_path = '' as $$ select 'ok' $$;

-- how an academy shows itself
create or replace function app.card(a uuid, pic boolean default true) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', x.id, 'slug', x.slug, 'name', x.name, 'color', x.color, 'plain', x.plain) || case when pic then jsonb_build_object('logo', x.logo) else '{}' end
  from public.academies x where x.id = a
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

-- what stands on the front door: who can sign up, and for which academy. `want` is the academy of a link, listed or not.
-- as long as the office did not switch `academies` on, there are only the two kinds of the house and what is `open`; the links of the others are closed too
create or replace function public.door(want text default null, logos boolean default false) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'academies', (select coalesce(jsonb_agg(app.card(a.id, logos) order by a.pos, a.created_at), '[]') from public.academies a
      where (a.listed or a.slug = want) and (a.plain or a.slug = 'gn' or a.open or app.flag('academies'))),
    'join', jsonb_build_object('student', app.flag('join_student'), 'instructor', app.flag('join_instructor')),
    'office', (select jsonb_build_object('name', s.data ->> 'office_name', 'phone', s.data ->> 'office_phone', 'hello', s.data ->> 'hello') from public.settings s))
$$;

-- everything the office screen needs, in one go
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
    -- the minutes of the last 30 and 90 days, for a report: of the days themselves only two weeks are sent
    'spent', (select coalesce(jsonb_object_agg(t.person_id, t.m), '{}') from (select d.person_id, jsonb_build_object('30', coalesce(sum(d.minutes) filter (where d.day > app.today() - 30), 0), '90', sum(d.minutes)) m
      from public.study_days d where d.day > app.today() - 90 group by d.person_id) t),
    'academies', (select coalesce(jsonb_agg(to_jsonb(a) order by a.pos, a.created_at), '[]') from public.academies a),
    'news', (select coalesce(jsonb_agg(to_jsonb(w) order by w.created_at desc), '[]') from public.news w),
    'settings', (select x.data from public.settings x),
    'events', (select coalesce(jsonb_agg(to_jsonb(e) - 'person_id'), '[]') from public.events e where e.person_id = app.pid()),
    'push', exists (select 1 from public.pushes x where x.person_id = app.pid()));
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
  on conflict (person_id) do update set hash = excluded.hash, expires_at = excluded.expires_at, own = false;
  update public.people set forgot_at = null where id = person and forgot_at is not null;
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

-- first screen of an instructor or a student: only what is theirs, and only what the office switched on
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
          'name', f.name, 'size', f.size, 'url', f.url, 'created_at', f.created_at, 'course_id', f.course_id, 'unit', f.unit, 'pos', f.pos, 'free', f.free,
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
-- the days somebody studied, for the street on the first page: only ever called for that person, or by the office
create or replace function app.days_of(who uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'minutes', d.minutes) order by d.day), '[]')
  from public.study_days d where d.person_id = who and d.minutes > 0 and d.day > app.today() - 90
$$;
create or replace function public.home() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me public.people;
begin
  select * into me from public.people where id = app.pid();
  if me.id is null then raise exception 'not allowed' using errcode = '42501'; end if;
  return app.home_of(me) || jsonb_build_object('push', exists (select 1 from public.pushes x where x.person_id = me.id),
    'days', case when me.kind = 'student' then app.days_of(me.id) end,
    'pdays', case when me.kind <> 'student' and app.flag('i_results') then
      (select coalesce(jsonb_agg(jsonb_build_object('person_id', d.person_id, 'day', d.day, 'minutes', d.minutes) order by d.day), '[]')
       from public.study_days d where d.minutes > 0 and d.day > app.today() - 90 and d.person_id in (
         select m.person_id from public.members m join public.groups g on g.id = m.group_id where g.instructor_id = me.id and g.open)) end,
    'events', case when me.kind <> 'student' then (select coalesce(jsonb_agg(to_jsonb(e) - 'person_id'), '[]') from public.events e where e.person_id = me.id) end);
end $$;
-- the office looks at the platform the way one person sees it; a calendar stays its owner's
create or replace function public.peek(person uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p public.people;
begin
  if not app.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into p from public.people where id = person and kind <> 'admin';
  if p.id is null then raise exception 'gone' using errcode = 'P0002'; end if;
  return app.home_of(p) || jsonb_build_object('days', case when p.kind = 'student' then app.days_of(p.id) end,
    'pdays', case when p.kind <> 'student' and app.flag('i_results') then
      (select coalesce(jsonb_agg(jsonb_build_object('person_id', d.person_id, 'day', d.day, 'minutes', d.minutes) order by d.day), '[]')
       from public.study_days d where d.minutes > 0 and d.day > app.today() - 90 and d.person_id in (
         select m.person_id from public.members m join public.groups g on g.id = m.group_id where g.instructor_id = p.id and g.open)) end);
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

-- practising words is study as well, but without a file: it only counts for the day
create or replace function public.practise(mins int) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid; m int := least(greatest(coalesce(mins, 0), 0), 10);
begin
  select id into me from public.people where user_id = (select auth.uid()) and status = 'active' and kind = 'student';
  if me is null then raise exception 'not allowed' using errcode = '42501'; end if;
  if m > 0 then
    insert into public.study_days as d (person_id, day, minutes) values (me, app.today(), m)
    on conflict (person_id, day) do update set minutes = least(d.minutes + excluded.minutes, 1440);
  end if;
end $$;

create or replace function public.lesson(f uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if app.sees(f) is not true then raise exception 'not allowed' using errcode = '42501'; end if;
  return (select l.data from public.lessons l where l.file_id = f);
end $$;
-- one lesson of a course that is written, not uploaded; the same lesson again takes the place of the old one, and the work of students stays
create or replace function app.put_lesson(c uuid, k text, u text, part text, n int, name text, body jsonb) returns void
language plpgsql set search_path = '' as $$
declare f uuid; p text := 'gn/' || k || '/' || u || '/' || part;
begin
  insert into public.files (kind, title, path, name, mime, size, audience, course_id, unit, pos)
  values ('html', name, p, part || '.html', 'text/html', octet_length(body::text), 'all', c, u, n)
  on conflict (path) do update set size = excluded.size returning id into f;
  insert into public.lessons (file_id, data) values (f, body) on conflict (file_id) do update set data = excluded.data;
end $$;
-- A whole unit. meta: {title, lang, level, about}; one: {t, goals, words, grammar, talk, read, test}, see tools/COURSE.md.
-- A new course is open to nobody. Who may see it and on which day a unit opens belong to the office: neither is touched here.
create or replace function app.put_unit(k text, meta jsonb, n int, one jsonb) returns text
language plpgsql set search_path = '' as $$
declare c public.courses; u text := 't' || n; base jsonb;
begin
  if k !~ '^[a-z0-9-]{3,40}$' or jsonb_array_length(one -> 'words') < 15 or jsonb_array_length(one -> 'grammar') < 2 or jsonb_array_length(one #> '{talk,lines}') < 8
     or jsonb_array_length(one #> '{read,text}') < 6 or jsonb_array_length(one #> '{read,ask}') < 4 or jsonb_array_length(one -> 'test') < 12 or coalesce(one ->> 't', '') = '' then
    raise exception 'unit % is not complete', n using errcode = '22023'; end if;
  insert into public.courses (key, title, lang, level, about, audience) values (k, meta ->> 'title', meta ->> 'lang', meta ->> 'level', coalesce(meta ->> 'about', ''), 'groups') on conflict (key) do nothing;
  select * into c from public.courses where key = k for update;
  if exists (select 1 from jsonb_array_elements(c.units) y where y ->> 'id' = u) then
    update public.courses set units = (select jsonb_agg(case when y ->> 'id' = u then y || jsonb_build_object('t', one ->> 't') else y end order by o) from jsonb_array_elements(c.units) with ordinality z(y, o)) where id = c.id;
  else update public.courses set units = c.units || jsonb_build_object('id', u, 't', one ->> 't') where id = c.id; end if;
  base := jsonb_build_object('lang', c.lang, 'level', c.level, 'unit', one ->> 't');
  perform app.put_lesson(c.id, k, u, 'words', 1, 'الكلمات', base || jsonb_build_object('k', 'words', 'goals', one -> 'goals', 'body', one -> 'words'));
  perform app.put_lesson(c.id, k, u, 'grammar', 2, 'القواعد', base || jsonb_build_object('k', 'grammar', 'body', one -> 'grammar'));
  perform app.put_lesson(c.id, k, u, 'talk', 3, 'المحادثة', base || jsonb_build_object('k', 'talk', 'body', one -> 'talk'));
  perform app.put_lesson(c.id, k, u, 'read', 4, 'القراءة', base || jsonb_build_object('k', 'read', 'body', one -> 'read'));
  perform app.put_lesson(c.id, k, u, 'test', 5, 'اختبار الوحدة', base || jsonb_build_object('k', 'test', 'body', one -> 'test'));
  return c.id || ' ' || u;
end $$;
-- the last unit: an exam out of the tests of all the others
create or replace function app.put_exam(k text) returns int
language plpgsql set search_path = '' as $$
declare c public.courses; all_of jsonb;
begin
  select * into c from public.courses where key = k for update; if c.id is null then raise exception 'no such course' using errcode = 'P0002'; end if;
  select jsonb_agg(q) into all_of from public.lessons l join public.files f on f.id = l.file_id, jsonb_array_elements(l.data -> 'body') q where f.course_id = c.id and l.data ->> 'k' = 'test';
  if not c.units @> '[{"id":"slot"}]' then update public.courses set units = c.units || '{"id":"slot","t":"الاختبار النهائي"}'::jsonb where id = c.id; end if;
  perform app.put_lesson(c.id, k, 'slot', 'exam', 1, 'الاختبار النهائي', jsonb_build_object('lang', c.lang, 'level', c.level, 'unit', c.title, 'k', 'exam', 'body', all_of));
  return jsonb_array_length(all_of);
end $$;

-- ------------------------------------------------------------------ reminders

-- does something that repeats happen on this day? calendar.js has the same rule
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

-- a phone of the person who is asking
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

-- what has to be said now: calendar alarms, lessons that begin in half an hour, and news. Everything is said once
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

-- nobody runs anything unless it is listed here
revoke execute on all functions in schema app from public, anon;
grant execute on all functions in schema app to authenticated, service_role;
revoke execute on function app.home_of(public.people), app.days_of(uuid), app.due(timestamptz), app.begun(uuid, text), app.put_lesson(uuid, text, text, text, int, text, jsonb), app.put_unit(text, jsonb, int, jsonb), app.put_exam(text) from authenticated;
revoke execute on function public.loose_login(text) from public, anon, authenticated;
grant execute on function public.loose_login(text) to service_role;
revoke execute on function public.ping(), public.whoami(), public.admin_all(), public.arrange_files(uuid[]), public.approve(uuid, text, uuid), public.make_invite(uuid), public.home(), public.peek(uuid), public.door(text, boolean), public.save_push(text, text, text), public.drop_push(text),
  public.save_session(uuid, date, int, text, jsonb), public.load_study(uuid), public.save_study(uuid, text, bigint), public.mark_done(uuid, boolean),
  public.track(uuid, boolean, int, numeric, jsonb, jsonb, jsonb), public.practise(int), public.lesson(uuid) from public, anon;
grant execute on function public.whoami(), public.admin_all(), public.arrange_files(uuid[]), public.approve(uuid, text, uuid), public.make_invite(uuid), public.home(), public.peek(uuid), public.door(text, boolean), public.save_push(text, text, text), public.drop_push(text),
  public.save_session(uuid, date, int, text, jsonb), public.load_study(uuid), public.save_study(uuid, text, bigint), public.mark_done(uuid, boolean),
  public.track(uuid, boolean, int, numeric, jsonb, jsonb, jsonb), public.practise(int), public.lesson(uuid) to authenticated;
grant execute on function public.ping(), public.door(text, boolean) to anon, authenticated;
revoke execute on function public.knock(text, text), public.my_devices(), public.answer_device(uuid, boolean) from public, anon;
grant execute on function public.knock(text, text), public.my_devices(), public.answer_device(uuid, boolean) to authenticated;

-- what is made later starts closed as well: whoever needs a right to it gets it by name
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;

-- a student reads their own code (012)
create or replace function public.my_code() returns text
language sql stable security definer set search_path = '' as $$
  select p.code from public.people p where p.user_id = (select auth.uid())
$$;
revoke execute on function app.new_code(), app.give_code() from public, anon, authenticated;
revoke execute on function public.my_code() from public, anon;
grant execute on function public.my_code() to authenticated;
