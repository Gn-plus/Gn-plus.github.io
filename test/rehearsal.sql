-- A rehearsal on the real database with made-up people: every role, every function, the storage rules.
-- Nothing stays: the exception at the end carries the outcome and undoes everything.
do $$
declare
  ua uuid := gen_random_uuid(); ui uuid := gen_random_uuid(); us uuid := gen_random_uuid(); ux uuid := gen_random_uuid();
  i uuid; s uuid; x uuid; g uuid; g2 uuid; c uuid; c2 uuid; f1 uuid; f2 uuid; f3 uuid; f4 uuid;
  p text[] := array(select gen_random_uuid()::text || '.bin' from generate_series(1, 4));
  j jsonb; o jsonb := '{}'; t text; q text; who uuid;
begin
  insert into auth.users (id, email) select u, u::text || '@rehearsal.invalid' from unnest(array[ua, ui, us, ux]) u;
  insert into public.people (kind, name, phone, user_id) values ('admin', 'Rehearsal office', '99900000001', ua);
  insert into public.people (kind, name, phone, user_id, rate, note) values ('instructor', 'Rehearsal instructor', '99900000002', ui, 200, 'secret-note') returning id into i;
  insert into public.people (kind, name, phone, user_id, note) values ('student', 'Rehearsal student', '99900000003', us, 'secret-note') returning id into s;
  insert into public.people (kind, name, phone) values ('student', 'Rehearsal other', '99900000004') returning id into x;

  -- the office
  perform set_config('request.jwt.claims', jsonb_build_object('sub', ua, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  insert into public.groups (name, instructor_id, slots) values ('Rehearsal 1', i, '[{"d":1,"t":"19:00","m":90}]') returning id into g;
  insert into public.groups (name) values ('Rehearsal 2') returning id into g2;
  insert into public.members (group_id, person_id) values (g, s), (g2, x);
  insert into public.courses (title, units) values ('Rehearsal course', '[{"id":"u1","t":"Thema 1"}]') returning id into c;
  insert into public.courses (title) values ('Rehearsal closed') returning id into c2;
  insert into public.course_groups (course_id, group_id) values (c, g), (c2, g2);
  insert into storage.objects (bucket_id, name) select 'files', n from unnest(p) n;
  insert into public.files (kind, title, path, course_id, unit) values ('html', 'Rehearsal lesson', p[1], c, 'u1') returning id into f1;
  insert into public.files (kind, title, path, course_id, unit) values ('file', 'Rehearsal sound', p[2], c, 'u1') returning id into f2;
  insert into public.files (kind, title, path, course_id, unit, audience) values ('file', 'Rehearsal answers', p[3], c, 'u1', 'staff') returning id into f3;
  insert into public.files (kind, title, path, course_id) values ('file', 'Rehearsal elsewhere', p[4], c2) returning id into f4;
  perform public.arrange_files(array[f2, f1]);
  insert into public.ledger (person_id, type, amount) values (s, 'due', 1500);
  j := public.admin_all();
  o := o || jsonb_build_object('office: role', public.whoami() ->> 'role' = 'admin', 'office: order', (select f.pos from public.files f where f.id = f1) = 2,
    'office: everything', (select count(*) from jsonb_array_elements(j -> 'courses') e where (e ->> 'id')::uuid in (c, c2)) = 2 and (select count(*) from jsonb_array_elements(j -> 'files') e where (e ->> 'id')::uuid in (f1, f2, f3, f4)) = 4,
    'office: link', public.make_invite(x) ~ '^[0-9a-f]{32}$', 'office: files', (select count(*) from storage.objects where name = any (p)) = 4);

  -- the student
  execute 'reset role'; perform set_config('request.jwt.claims', jsonb_build_object('sub', us, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  perform public.track(f1, true, 3, .4, '[{"k":"a","v":1}]', '[{"s":7,"n":9,"t":1}]', '{"x":2}'); perform public.track(f1, false, 2, null, null, '[{"s":8,"n":9,"t":2}]', '{"x":1,"y":1}');
  perform public.save_study(f1, '{"a":"b"}', 5); perform public.mark_done(f2, true);
  j := public.home();
  o := o || jsonb_build_object('student: role', public.whoami() ->> 'role' = 'student', 'student: own group and course', jsonb_array_length(j -> 'groups') = 1 and j #>> '{groups,0,instructor}' = 'Rehearsal instructor' and (select count(*) from jsonb_array_elements(j -> 'courses') e where (e ->> 'id')::uuid in (c, c2)) = 1,
    'student: own files', (select array_agg(e ->> 'title' order by e ->> 'title') from jsonb_array_elements(j -> 'files') e where e ->> 'title' like 'Rehearsal%') = array['Rehearsal lesson', 'Rehearsal sound'],
    'student: nothing private', j::text !~ 'secret-note|9990000|1500|"rate"|"phone"', 'student: work', public.load_study(f1) ->> 'data' = '{"a":"b"}',
    'student: results', (select e -> 'study' from jsonb_array_elements(j -> 'files') e where (e ->> 'id')::uuid = f1) @> '{"pct":0.4,"minutes":5,"finished":false,"misses":{"x":3,"y":1}}' and (select jsonb_array_length(e #> '{study,quizzes}') from jsonb_array_elements(j -> 'files') e where (e ->> 'id')::uuid = f1) = 2,
    'student: tick', (select e #>> '{study,finished}' from jsonb_array_elements(j -> 'files') e where (e ->> 'id')::uuid = f2) = 'true', 'student: store', (select array_agg(name order by name) from storage.objects where name = any (p)) = (select array_agg(n order by n) from unnest(p[1:2]) n));

  -- the instructor
  execute 'reset role'; perform set_config('request.jwt.claims', jsonb_build_object('sub', ui, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  o := o || jsonb_build_object('instructor: attendance, no pay shown', (public.save_session(g, current_date, 90, 'x', jsonb_build_object(s, 'p')) -> 'minutes') = '90' and not public.save_session(g, current_date, 90, 'x', jsonb_build_object(s, 'p')) ? 'rate');
  j := public.home();
  o := o || jsonb_build_object('instructor: role', public.whoami() ->> 'role' = 'instructor', 'instructor: group and names', j #>> '{groups,0,members,0,name}' = 'Rehearsal student' and jsonb_array_length(j -> 'groups') = 1,
    'instructor: files with the answers', (select count(*) from jsonb_array_elements(j -> 'files') e where (e ->> 'id')::uuid in (f1, f2, f3, f4)) = 3, 'instructor: results', jsonb_array_length(j -> 'study') = 2, 'instructor: nothing private', j::text !~ 'secret-note|9990000|1500|"rate"|"phone"', 'instructor: store', (select count(*) from storage.objects where name = any (p)) = 3);

  -- what each of them, and a stranger with a login, must not do
  foreach who in array array[us, ui, ux] loop
    execute 'reset role'; perform set_config('request.jwt.claims', jsonb_build_object('sub', who, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
    t := case who when us then 'student' when ui then 'instructor' else 'stranger' end;
    o := o || jsonb_build_object(t || ': no tables', (select count(*) from public.people) + (select count(*) from public.ledger) + (select count(*) from public.files) + (select count(*) from public.courses) + (select count(*) from public.study) + (select count(*) from public.requests) = 0);
    foreach q in array array['select public.admin_all()', format('select public.arrange_files(array[%L::uuid])', f1), format('select public.make_invite(%L)', s), format('select public.mark_done(%L, true)', f4), format('select public.load_study(%L)', f4), format('select public.save_session(%L, current_date, 60, '''', ''{}'')', g2),
        'insert into storage.objects (bucket_id, name) values (''files'', gen_random_uuid()::text)', 'insert into public.people (name, kind) values (''Rehearsal thief'', ''admin'')', 'select public.loose_login(''1'')', 'select * from public.invites'] loop
      begin execute q; o := o || jsonb_build_object(t || ' COULD ' || q, false); exception when insufficient_privilege then null; end;
    end loop;
    update public.people set kind = 'admin' where id = s; update public.files set audience = 'all';
  end loop;
  o := o || jsonb_build_object('stranger: nothing at all', public.whoami() ->> 'role' is null and (select count(*) from storage.objects where name = any (p)) = 0);
  begin perform public.home(); o := o || '{"stranger COULD open home": false}'; exception when insufficient_privilege then null; end;

  -- somebody without a login
  execute 'reset role'; perform set_config('request.jwt.claims', '{"role":"anon"}', true); execute 'set local role anon';
  o := o || jsonb_build_object('anybody: ping', public.ping() = 'ok');
  foreach q in array array['select public.home()', 'select public.whoami()', 'select public.admin_all()', 'select count(*) from public.people', 'select count(*) from public.courses', format('select public.mark_done(%L, true)', f1)] loop
    begin execute q; o := o || jsonb_build_object('anybody COULD ' || q, false); exception when insufficient_privilege then null; end;
  end loop;

  execute 'reset role';
  o := o || jsonb_build_object('nobody changed anything', (select kind = 'student' from public.people where id = s) and (select audience = 'staff' from public.files where id = f3));
  raise exception 'REHEARSAL % of % passed. %', (select count(*) from jsonb_each_text(o) where value = 'true'), (select count(*) from jsonb_each_text(o)), coalesce((select string_agg(key, '; ') from jsonb_each_text(o) where value is distinct from 'true'), 'All good.');
end $$;
