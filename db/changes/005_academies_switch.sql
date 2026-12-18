-- The other academies stand on the front door only when the office switches them on: the choice when signing up, their names and signs, and their links.
-- Already part of schema.sql: this file is only for a database that was made before it.

create or replace function public.door(want text default null, logos boolean default false) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'academies', (select coalesce(jsonb_agg(app.card(a.id, logos) order by a.pos, a.created_at), '[]') from public.academies a
      where (a.listed or a.slug = want) and (a.plain or a.slug = 'gn' or app.flag('academies'))),
    'join', jsonb_build_object('student', app.flag('join_student'), 'instructor', app.flag('join_instructor')),
    'office', (select jsonb_build_object('name', s.data ->> 'office_name', 'phone', s.data ->> 'office_phone', 'hello', s.data ->> 'hello') from public.settings s))
$$;
