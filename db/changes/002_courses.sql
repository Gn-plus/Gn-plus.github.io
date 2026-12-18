-- Courses with units, files inside them, "finished" ticks, and what the accounts page needs.
-- Already part of schema.sql: this file is only for a database that was made before it.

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
alter table public.files
  add column course_id uuid references public.courses (id) on delete cascade,
  add column unit text not null default '',                          -- the id of a unit of that course
  add column pos int not null default 0;
create index on public.files (course_id);
alter table public.study add column finished boolean not null default false;

do $$
declare t text;
begin
  foreach t in array array['courses', 'course_groups'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy office on public.%I for all to authenticated using ((select app.is_admin())) with check ((select app.is_admin()))', t);
  end loop;
end $$;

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

revoke execute on function app.sees_course(uuid), public.arrange_files(uuid[]), public.mark_done(uuid, boolean) from public, anon;
grant execute on function app.sees_course(uuid) to authenticated, service_role;
grant execute on function public.arrange_files(uuid[]), public.mark_done(uuid, boolean) to authenticated;
