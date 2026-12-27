-- A unit can have a day on which it opens ("on" in courses.units), and lessons can be made of data instead of an uploaded page.
-- Already part of schema.sql: this file is only for a database that was made before it.

alter table public.courses add column if not exists key text unique;       -- the name by which whoever writes a course finds it again
create table if not exists public.lessons (                                -- a lesson made of data: src/les.txt draws it
  file_id uuid primary key references public.files (id) on delete cascade,
  data jsonb not null
);
alter table public.lessons enable row level security;
revoke all on public.lessons from anon, authenticated;
grant all on public.lessons to service_role;
grant select, insert, update, delete on public.lessons to authenticated;
drop policy if exists office on public.lessons;
create policy office on public.lessons for all to authenticated using ((select app.is_admin())) with check ((select app.is_admin()));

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

create or replace function public.lesson(f uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if app.sees(f) is not true then raise exception 'not allowed' using errcode = '42501'; end if;
  return (select l.data from public.lessons l where l.file_id = f);
end $$;
revoke execute on function public.lesson(uuid) from public, anon;
grant execute on function public.lesson(uuid) to authenticated;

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
revoke execute on function app.begun(uuid, text), app.put_lesson(uuid, text, text, text, int, text, jsonb), app.put_unit(text, jsonb, int, jsonb), app.put_exam(text) from public, anon, authenticated;
grant execute on function app.begun(uuid, text), app.put_lesson(uuid, text, text, text, int, text, jsonb), app.put_unit(text, jsonb, int, jsonb), app.put_exam(text) to service_role;
