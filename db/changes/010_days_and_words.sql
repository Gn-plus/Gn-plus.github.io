-- A student sees the days of study as a street of houses, practising words counts as study too,
-- and the office gets the minutes of a month and of three, for the report of a student.
-- Already part of schema.sql: this file is only for a database that was made before it.

-- the days somebody studied, for the street on the first page: only ever called for that person, or by the office
create or replace function app.days_of(who uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'minutes', d.minutes) order by d.day), '[]')
  from public.study_days d where d.person_id = who and d.minutes > 0 and d.day > app.today() - 90
$$;
revoke execute on function app.days_of(uuid) from public, anon, authenticated;
grant execute on function app.days_of(uuid) to service_role;

create or replace function public.home() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me public.people;
begin
  select * into me from public.people where id = app.pid();
  if me.id is null then raise exception 'not allowed' using errcode = '42501'; end if;
  return app.home_of(me) || jsonb_build_object('push', exists (select 1 from public.pushes x where x.person_id = me.id),
    'days', case when me.kind = 'student' then app.days_of(me.id) end,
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
  return app.home_of(p) || jsonb_build_object('days', case when p.kind = 'student' then app.days_of(p.id) end);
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
revoke execute on function public.practise(int) from public, anon;
grant execute on function public.practise(int) to authenticated;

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
