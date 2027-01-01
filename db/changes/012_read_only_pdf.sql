-- A PDF is read inside the platform; whether students may also keep a copy is a choice for every file, and the answer is no unless the office says yes.
-- Already part of schema.sql: this file is only for a database that was made before it.

alter table public.files add column if not exists free boolean not null default false;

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
