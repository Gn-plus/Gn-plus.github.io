-- An instructor sees how many minutes each student of their open groups studied per day, the last 90 days (the owner's wish of 1 Jan 2027:
-- instructors follow their students' study day by day). Only when the office lets instructors see results (i_results). Only changes home() and peek(); no data.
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

-- the office looks through the same eyes, days of study included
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
