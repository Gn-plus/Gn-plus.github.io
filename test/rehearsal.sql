-- A rehearsal on the real database with made-up people: every role, every function, the storage rules.
-- Nothing stays: the exception at the end carries the outcome and undoes everything.
do $$
declare
  ua uuid := gen_random_uuid(); ui uuid := gen_random_uuid(); us uuid := gen_random_uuid(); ux uuid := gen_random_uuid();
  i uuid; s uuid; x uuid; g uuid; g2 uuid; c uuid; c2 uuid; c3 uuid; c4 uuid; f1 uuid; f2 uuid; f3 uuid; f4 uuid; a uuid; e1 uuid;
  p text[] := array(select gen_random_uuid()::text || '.bin' from generate_series(1, 4));
  j jsonb; o jsonb := '{}'; t text; q text; who uuid;
begin
  insert into auth.users (id, email) select u, u::text || '@rehearsal.invalid' from unnest(array[ua, ui, us, ux]) u;
  insert into public.people (kind, name, phone, user_id) values ('admin', 'Rehearsal office', '99900000001', ua);
  insert into public.people (kind, name, phone, user_id, rate, note) values ('instructor', 'Rehearsal instructor', '99900000002', ui, 200, 'secret-note') returning id into i;
  insert into public.people (kind, name, phone, user_id, note) values ('student', 'Rehearsal student', '99900000003', us, 'secret-note') returning id into s;
  insert into public.people (kind, name, phone) values ('student', 'Rehearsal other', '99900000004') returning id into x;
  insert into public.devices (person_id, key, ok, session_id) select id, 'rehearsal', true, ua from public.people where user_id = ua;
  insert into public.fingers (id, person_id, key, alg) values ('rehearsal-finger-1', s, repeat('k', 60), -7);
  update public.people set forgot_at = now() where id = x;

  -- the office
  perform set_config('request.jwt.claims', jsonb_build_object('sub', ua, 'role', 'authenticated', 'session_id', ua)::text, true); execute 'set local role authenticated';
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
  -- kinds of accounts, a course for one kind and one for a single student, news, switches, a calendar of his own
  insert into public.academies (slug, name, color, logo, codes, pay) values ('rehearsal', 'Rehearsal academy', '#112233', 'data:image/png;base64,aGk=', 'reh', 54321) returning id into a;
  update public.people set academy_id = a where id = s;
  insert into public.courses (title, academies) values ('Rehearsal for a kind', array[a]) returning id into c3;
  insert into public.courses (title) values ('Rehearsal for one') returning id into c4;
  insert into public.course_people (course_id, person_id, until) values (c4, s, app.today()), (c2, s, app.today() - 1);
  insert into public.news (text, audience, academies) values ('Rehearsal news', 'groups', array[a]);
  insert into public.news (text, audience) values ('Rehearsal staff news', 'staff');
  update public.groups set moves = jsonb_build_array(jsonb_build_object('day', app.today() + 7, 't', '19:00', 'to', null)) where id = g;
  update public.settings set data = '{"academies": true, "s_attendance": false, "s_balance": true, "i_pay": true, "hello": "Rehearsal hello"}';
  insert into public.events (person_id, title, day, t, m, rule, alarm) values ((select id from public.people where user_id = ua), 'Rehearsal private', app.today(), '11:00', 120, '{"f":"w","n":1,"d":[0,6]}', 30) returning id into e1;
  insert into public.ledger (person_id, type, amount) values (s, 'due', 1500);
  j := public.admin_all();
  o := o || jsonb_build_object('office: role', public.whoami() ->> 'role' = 'admin', 'office: order', (select f.pos from public.files f where f.id = f1) = 2,
    'office: everything', (select count(*) from jsonb_array_elements(j -> 'courses') e where (e ->> 'id')::uuid in (c, c2)) = 2 and (select count(*) from jsonb_array_elements(j -> 'files') e where (e ->> 'id')::uuid in (f1, f2, f3, f4)) = 4,
    'office: kinds, news, switches', (select count(*) from jsonb_array_elements(j -> 'academies') e where (e ->> 'id')::uuid = a) = 1 and j -> 'news' @> '[{"text":"Rehearsal news"}]' and j #>> '{settings,s_balance}' = 'true', 'office: own calendar', j -> 'events' @> '[{"title":"Rehearsal private"}]',
    'office: eyes of a student', public.peek(s) #>> '{me,name}' = 'Rehearsal student' and public.peek(s) #>> '{events}' is null,
    'office: who forgot the password', (select bool_and((e ->> 'forgot_at') is not null = ((e ->> 'id')::uuid = x)) from jsonb_array_elements(j -> 'people') e where (e ->> 'id')::uuid in (i, s, x)), 'office: how many fingerprints, not which', j::text !~ 'rehearsal-finger' and (select (e ->> 'fingers')::int = 1 from jsonb_array_elements(j -> 'people') e where (e ->> 'id')::uuid = s),
    'office: link', public.make_invite(x) ~ '^[0-9a-f]{32}$', 'office: files', (select count(*) from storage.objects where name = any (p)) = 4);
  o := o || jsonb_build_object('office: a link is the answer', (select forgot_at is null from public.people where id = x));

  -- the student
  execute 'reset role'; perform set_config('request.jwt.claims', jsonb_build_object('sub', us, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  perform public.track(f1, true, 3, .4, '[{"k":"a","v":1}]', '[{"s":7,"n":9,"t":1}]', '{"x":2}'); perform public.track(f1, false, 2, null, null, '[{"s":8,"n":9,"t":2}]', '{"x":1,"y":1}');
  perform public.save_study(f1, '{"a":"b"}', 5); perform public.mark_done(f2, true);
  j := public.home();
  o := o || jsonb_build_object('student: role', public.whoami() ->> 'role' = 'student', 'student: her own fingerprints', public.whoami() -> 'fingers' = '["rehearsal-finger-1"]', 'student: own group and course', jsonb_array_length(j -> 'groups') = 1 and j #>> '{groups,0,instructor}' = 'Rehearsal instructor' and (select array_agg(e ->> 'title' order by e ->> 'title') from jsonb_array_elements(j -> 'courses') e where (e ->> 'id')::uuid in (c, c2, c3, c4)) = array['Rehearsal course', 'Rehearsal for a kind', 'Rehearsal for one'],
    'student: the sign of the academy', public.whoami() #>> '{academy,logo}' = 'data:image/png;base64,aGk=' and j #>> '{me,academy,name}' = 'Rehearsal academy' and j::text !~ '54321|"codes"|"pay": *[0-9]',
    'student: news', (select array_agg(e ->> 'text') from jsonb_array_elements(j -> 'news') e where e ->> 'text' like 'Rehearsal%') = array['Rehearsal news'], 'student: switches', (j ->> 'balance')::numeric = 1500 and not (j #>> '{show,attendance}')::boolean and (j #>> '{show,lessons}')::boolean, 'student: a cancelled lesson', j #> '{groups,0,moves,0,to}' = 'null' and j -> 'events' = 'null',
    'student: own files', (select array_agg(e ->> 'title' order by e ->> 'title') from jsonb_array_elements(j -> 'files') e where e ->> 'title' like 'Rehearsal%') = array['Rehearsal lesson', 'Rehearsal sound'],
    'student: nothing private', j::text !~ 'secret-note|9990000|Rehearsal private|staff news|"rate"|"phone"', 'student: work', public.load_study(f1) ->> 'data' = '{"a":"b"}',
    'student: results', (select e -> 'study' from jsonb_array_elements(j -> 'files') e where (e ->> 'id')::uuid = f1) @> '{"pct":0.4,"minutes":5,"finished":false,"misses":{"x":3,"y":1}}' and (select jsonb_array_length(e #> '{study,quizzes}') from jsonb_array_elements(j -> 'files') e where (e ->> 'id')::uuid = f1) = 2,
    'student: tick', (select e #>> '{study,finished}' from jsonb_array_elements(j -> 'files') e where (e ->> 'id')::uuid = f2) = 'true', 'student: store', (select array_agg(name order by name) from storage.objects where name = any (p)) = (select array_agg(n order by n) from unnest(p[1:2]) n));

  perform public.save_push('https://fcm.googleapis.com/fcm/send/' || us, repeat('B', 87), repeat('a', 22));
  begin perform public.save_push('https://example.com/x', repeat('B', 87), repeat('a', 22)); o := o || '{"student COULD send reminders elsewhere": false}'; exception when others then null; end;
  o := o || jsonb_build_object('student: reminders', (public.home() ->> 'push')::boolean);

  -- the instructor
  execute 'reset role'; perform set_config('request.jwt.claims', jsonb_build_object('sub', ui, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  o := o || jsonb_build_object('instructor: attendance, no pay shown', (public.save_session(g, current_date, 90, 'x', jsonb_build_object(s, 'p')) -> 'minutes') = '90' and not public.save_session(g, current_date, 90, 'x', jsonb_build_object(s, 'p')) ? 'rate');
  j := public.home();
  o := o || jsonb_build_object('instructor: role', public.whoami() ->> 'role' = 'instructor', 'instructor: group and names', j #>> '{groups,0,members,0,name}' = 'Rehearsal student' and jsonb_array_length(j -> 'groups') = 1,
    'instructor: files with the answers', (select count(*) from jsonb_array_elements(j -> 'files') e where (e ->> 'id')::uuid in (f1, f2, f3, f4)) = 3, 'instructor: results', jsonb_array_length(j -> 'study') = 2, 'instructor: nothing private', j::text !~ 'secret-note|9990000|1500|Rehearsal private|"rate"|"phone"', 'instructor: pay when switched on', (j #>> '{pay,left}')::numeric = 300, 'instructor: news', j -> 'news' @> '[{"text":"Rehearsal news"},{"text":"Rehearsal staff news"}]', 'instructor: store', (select count(*) from storage.objects where name = any (p)) = 3);

  insert into public.events (person_id, title, day) values (i, 'Rehearsal hers', app.today());
  o := o || jsonb_build_object('instructor: own calendar, and no other', (select array_agg(title) from public.events where title like 'Rehearsal%') = array['Rehearsal hers']);

  -- what each of them, and a stranger with a login, must not do
  foreach who in array array[us, ui, ux] loop
    execute 'reset role'; perform set_config('request.jwt.claims', jsonb_build_object('sub', who, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
    t := case who when us then 'student' when ui then 'instructor' else 'stranger' end;
    o := o || jsonb_build_object(t || ': no tables', (select count(*) from public.people) + (select count(*) from public.ledger) + (select count(*) from public.files) + (select count(*) from public.courses) + (select count(*) from public.study) + (select count(*) from public.requests) + (select count(*) from public.academies) + (select count(*) from public.news) + (select count(*) from public.settings) + (select count(*) from public.course_people) + (select count(*) from public.events where person_id <> i or who <> ui) = 0);
    foreach q in array array['select public.admin_all()', format('select public.arrange_files(array[%L::uuid])', f1), format('select public.make_invite(%L)', s), format('select public.mark_done(%L, true)', f4), format('select public.load_study(%L)', f4), format('select public.save_session(%L, current_date, 60, '''', ''{}'')', g2),
        'insert into storage.objects (bucket_id, name) values (''files'', gen_random_uuid()::text)', 'insert into public.people (name, kind) values (''Rehearsal thief'', ''admin'')', 'select public.loose_login(''1'')', 'select * from public.invites', format('select public.peek(%L)', i), 'select app.due()', format('select app.home_of(p) from public.people p where p.id = %L', i), 'select * from public.pushes', 'select * from public.rung', 'select * from public.fingers', format('insert into public.fingers (id, person_id, key, alg) values (''rehearsal-thief-01'', %L, repeat(''k'', 60), -7)', s), format('insert into public.events (person_id, title, day) values (%L, ''x'', current_date)', s)] loop
      begin execute q; o := o || jsonb_build_object(t || ' COULD ' || q, false); exception when insufficient_privilege then null; end;
    end loop;
    update public.people set kind = 'admin' where id = s; update public.files set audience = 'all'; update public.settings set data = '{}'; delete from public.events where id = e1;
  end loop;
  o := o || jsonb_build_object('stranger: nothing at all', public.whoami() ->> 'role' is null and (select count(*) from storage.objects where name = any (p)) = 0);
  begin perform public.home(); o := o || '{"stranger COULD open home": false}'; exception when insufficient_privilege then null; end;

  -- the office does not look into the calendar of somebody else
  execute 'reset role'; perform set_config('request.jwt.claims', jsonb_build_object('sub', ua, 'role', 'authenticated', 'session_id', ua)::text, true); execute 'set local role authenticated'; j := public.admin_all();
  o := o || jsonb_build_object('office: not the calendar of somebody else', (select count(*) from public.events where person_id = i) = 0 and j::text !~ 'Rehearsal hers' and public.peek(i)::text !~ 'Rehearsal hers');

  -- somebody without a login
  execute 'reset role'; perform set_config('request.jwt.claims', '{"role":"anon"}', true); execute 'set local role anon';
  j := public.door('rehearsal', true);
  o := o || jsonb_build_object('anybody: ping', public.ping() = 'ok', 'anybody: the front door', j -> 'academies' @> '[{"slug":"rehearsal","logo":"data:image/png;base64,aGk="}]' and j #>> '{office,hello}' = 'Rehearsal hello' and (j #>> '{join,student}')::boolean, 'anybody: no more than that', j::text !~ '54321|"codes"|"pay"|s_balance');
  foreach q in array array['select public.home()', 'select public.whoami()', 'select public.admin_all()', 'select count(*) from public.people', 'select count(*) from public.courses', 'select count(*) from public.academies', 'select count(*) from public.settings', 'select count(*) from public.events', format('select public.peek(%L)', s), format('select public.mark_done(%L, true)', f1)] loop
    begin execute q; o := o || jsonb_build_object('anybody COULD ' || q, false); exception when insufficient_privilege then null; end;
  end loop;

  execute 'reset role';
  o := o || jsonb_build_object('nobody changed anything', (select kind = 'student' from public.people where id = s) and (select audience = 'staff' from public.files where id = f3) and (select data ->> 's_balance' = 'true' from public.settings) and exists (select 1 from public.events where id = e1));
  delete from public.academies where id = a;
  o := o || jsonb_build_object('a kind that is removed lets its students go on as ordinary ones', (select p.academy_id = d.id from public.people p, public.academies d where p.id = s and d.plain));
  raise exception 'REHEARSAL % of % passed. %', (select count(*) from jsonb_each_text(o) where value = 'true'), (select count(*) from jsonb_each_text(o)), coalesce((select string_agg(key, '; ') from jsonb_each_text(o) where value is distinct from 'true'), 'All good.');
end $$;
