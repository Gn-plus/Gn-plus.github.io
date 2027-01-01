/* node test/db.test.mjs   Runs db/schema.sql on a real Postgres engine (PGlite) and tries,
   as every kind of visitor, the things that must work and the things that must not. */
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { phoneOf } from '../db/accounts.js';
import { falls, shift } from '../src/agenda.js';

const sql = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const db = new PGlite();
await db.exec(sql('stub.sql'));
await db.exec(process.env.SCHEMA ? readFileSync(process.env.SCHEMA, 'utf8') : sql('../db/schema.sql'));

let n = 0, bad = 0;
const check = (what, ok, more = '') => { n++; if (!ok) { bad++; console.log('FAIL', what, more); } };
async function as(who, text, args) {
  return db.transaction(async t => {
    await t.query("select set_config('request.jwt.claims', $1, true)", [who ? JSON.stringify({ sub: U[who], role: 'authenticated', session_id: SES[who] || U[who], amr: AMR[who] || [] }) : '']);
    await t.exec(`set local role ${who ? 'authenticated' : 'anon'}`);
    const r = await t.query(text, args);
    return r.rows.length || !r.affectedRows ? r.rows : [{ n: r.affectedRows }];
  });
}
const yes = async (who, what, text, args, test = r => r.length > 0) => { try { const r = await as(who, text, args); check(`${who}: ${what}`, test(r), JSON.stringify(r).slice(0, 200)); return r; } catch (e) { check(`${who}: ${what}`, false, e.message); } };
/* refused, or simply nothing there */
const no = async (who, what, text, args) => { try { const r = await as(who, text, args); check(`${who || 'stranger'} must not: ${what}`, r.length === 0 || (r.length === 1 && Object.values(r[0]).every(v => v === null || v === 0)), JSON.stringify(r).slice(0, 200)); } catch { check('', true); } };

/* ---- the cast ---- */
const U = {}, SES = {}, AMR = {};                                          // logins, and with which session and proof they come
for (const k of ['boss', 'reham', 'karim', 'sara', 'omar', 'paused', 'waiting', 'nobody']) U[k] = (await db.query('insert into auth.users(email) values ($1) returning id', [k])).rows[0].id;
const P = {};
const person = async (k, kind, name, phone, more = {}) => { P[k] = (await db.query('insert into people(kind,name,phone,user_id,status,rate,note) values ($1,$2,$3,$4,$5,$6,$7) returning id', [kind, name, phone, U[k] ?? null, more.status || 'active', more.rate || 0, 'secret note'])).rows[0].id; };
await person('boss', 'admin', 'محمود  الأسواني ', '01092444750');
await db.query("insert into devices(person_id,key,ok,session_id) values ($1,'boss',true,$2)", [P.boss, U.boss]);
await person('reham', 'instructor', 'ريهام', '01000000010', { rate: 200 });
await person('karim', 'instructor', 'كريم', '01000000011', { rate: 250 });
await person('sara', 'student', 'سارة عادل', '٠١٠٠٠٠٠٠٠٠١');
await person('omar', 'student', 'عمر طارق', '+20 100 000 0002');
await person('paused', 'student', 'ندى', '01000000003', { status: 'paused' });
await person('nologin', 'student', 'من غير حساب', '01000000004');
const G = {}, F = {};
for (const [k, i] of [['a1', 'reham'], ['a2', 'karim']]) G[k] = (await db.query('insert into groups(name,instructor_id) values ($1,$2) returning id', [k, P[i]])).rows[0].id;
for (const [g, p] of [['a1', 'sara'], ['a2', 'omar'], ['a1', 'paused']]) await db.query('insert into members(group_id,person_id) values ($1,$2)', [G[g], P[p]]);
for (const [k, aud, g, shown = true] of [['all', 'all'], ['a1', 'groups', 'a1'], ['a2', 'groups', 'a2'], ['staff', 'staff'], ['hidden', 'all', null, false]]) {
  F[k] = (await db.query("insert into files(kind,title,path,audience,shown) values ('html',$1,$1,$2,$3) returning id", [k, aud, shown])).rows[0].id;
  if (g) await db.query('insert into file_groups values ($1,$2)', [F[k], G[g]]);
  await db.query("insert into storage.objects(bucket_id,name) values ('files',$1)", [k]);
}
const C = {};
for (const [k, aud, g, shown = true] of [['a1', 'groups', 'a1'], ['a2', 'groups', 'a2'], ['all', 'all'], ['staff', 'staff'], ['hidden', 'all', null, false], ['nobody', 'groups']]) {
  C[k] = (await db.query("insert into courses(title,audience,shown,units) values ($1,$2,$3,'[{\"id\":\"u1\",\"t\":\"Thema 1\"}]') returning id", [k, aud, shown])).rows[0].id;
  if (g) await db.query('insert into course_groups values ($1,$2)', [C[k], G[g]]);
  for (const [x, a] of k === 'a1' ? [['', 'all'], ['-staff', 'staff']] : [['', 'all']]) {
    const t = `c-${k}${x}`; F[t] = (await db.query("insert into files(kind,title,path,audience,course_id,unit) values ('html',$1,$1,$2,$3,'u1') returning id", [t, a, C[k]])).rows[0].id;
    await db.query("insert into storage.objects(bucket_id,name) values ('files',$1)", [t]);
  }
}
await db.query("insert into ledger(person_id,type,amount) values ($1,'due',1500),($1,'payment',500)", [P.sara]);
await db.query("insert into requests(user_id,kind,name,phone) values ($1,'student','زياد',$2)", [U.waiting, '201000000009']);
await db.query("insert into invites values ($1,'h',now()+interval '1 day')", [P.nologin]);

/* ---- phone numbers: database and server function agree ---- */
for (const t of ['01092444750', '+20 109 244 4750', '0020 1092444750', '٠١٠٩٢٤٤٤٧٥٠', '1092444750', '+31 6 12345678', '', 'abc', '۰۱۰۹۲۴۴۴۷۵۰'])
  check('phone ' + t, ((await db.query('select app.phone($1) p', [t])).rows[0].p ?? '') === phoneOf(t));
check('name is tidied', (await db.query('select name from people where id=$1', [P.boss])).rows[0].name === 'محمود الأسواني');

/* ---- who am I ---- */
const role = async (w, r) => yes(w, 'whoami', 'select whoami() w', [], x => x[0].w.role === r);
await role('boss', 'admin'); await role('reham', 'instructor'); await role('sara', 'student'); await role('paused', 'stopped'); await role('waiting', 'waiting'); await role('nobody', null);
await no(null, 'whoami', 'select whoami()'); await yes(null, 'ping', 'select ping() p', [], r => r[0].p === 'ok');

/* ---- tables: the office only ---- */
const TABLES = ['people', 'groups', 'members', 'sessions', 'ledger', 'courses', 'course_groups', 'files', 'file_groups', 'lessons', 'study', 'study_days', 'requests', 'invites', 'academies', 'course_people', 'news', 'settings', 'pushes', 'rung', 'fingers'];
for (const t of TABLES) for (const w of [null, 'reham', 'sara', 'paused', 'waiting', 'nobody']) {
  await no(w, `read ${t}`, `select * from ${t}`); await no(w, `delete ${t}`, `delete from ${t}`);
}
await no('boss', 'read invites', 'select * from invites'); await no('boss', 'read the phones that get reminders', 'select * from pushes'); await no('boss', 'read what was said', 'select * from rung');
for (const w of [null, 'boss', 'reham', 'sara', 'nobody']) { await no(w, 'read fingerprints', 'select id from fingers'); await no(w, 'give somebody a fingerprint', "insert into fingers(id,person_id,key,alg) values ('thief-thief-thief',$1,repeat('x',60),-7)", [P.boss]); await no(w, 'take one over', 'update fingers set person_id=$1', [P.boss]); }
for (const w of [null, 'reham', 'sara', 'nobody']) {
  await no(w, 'become admin', "update people set kind='admin' where true"); await no(w, 'add a person', "insert into people(kind,name) values ('admin','x x')");
  await no(w, 'pay himself', "insert into ledger(person_id,type,amount) values ($1,'payment',1)", [P.sara]); await no(w, 'open a file to himself', "update files set audience='all' where true"); await no(w, 'open a course to himself', "update courses set audience='all' where true"); await no(w, 'add his group to a course', 'insert into course_groups values ($1,$2)', [C.a2, G.a1]); await no(w, 'arrange files', 'select arrange_files($1) is null as t where (select arrange_files($1)) is not null', [[F.a1]]);
  await no(w, 'join a group', 'insert into members(group_id,person_id) values ($1,$2)', [G.a2, P.sara]);
}
for (const t of ['people', 'groups', 'members', 'ledger', 'courses', 'course_groups', 'files', 'file_groups', 'requests', 'academies', 'settings']) await yes('boss', `read ${t}`, `select * from ${t}`);
await yes('boss', 'add a student', "insert into people(name,phone) values ('جديد','01000000077') returning id"); await yes('boss', 'edit', 'update people set level=$1 where id=$2 returning id', ['A1', P.sara]);
await no('boss', 'two people with one number', "insert into people(name,phone) values ('تاني','+201000000077')"); await no('boss', 'a javascript link', "insert into files(kind,title,url) values ('link','x','javascript:alert(1)')");
await no('boss', 'remove the last admin', 'delete from people where id=$1', [P.boss]); await no('boss', 'demote the last admin', "update people set kind='student' where id=$1", [P.boss]); await no('boss', 'pause the last admin', "update people set status='paused' where id=$1", [P.boss]);

/* ---- a login that belongs to nobody ---- */
await db.query("insert into auth.users(email) values ('201000000055@gnplus.invalid'),('201000000001@gnplus.invalid')"); await db.query("update people set user_id=(select id from auth.users where email='201000000001@gnplus.invalid') where phone='201000000004'");
for (const w of [null, 'boss', 'reham', 'sara', 'nobody']) await no(w, 'look up logins', "select loose_login('201000000055')");
check('a loose login is found', !!(await db.query("select loose_login('201000000055') i")).rows[0].i); check('one that has an owner is not', (await db.query("select loose_login('201000000001') i")).rows[0].i === null);
await db.query("update people set user_id=null where phone='201000000004'"); await db.query("delete from auth.users where email like '2010000000%'");

/* ---- office functions ---- */
for (const w of [null, 'reham', 'sara', 'paused', 'waiting', 'nobody']) {
  await no(w, 'admin_all', 'select admin_all()'); await no(w, 'make_invite', 'select make_invite($1)', [P.boss]);
  await no(w, 'approve', "select approve((select id from requests limit 1),'student')"); await no(w, 'approve by id', "select approve($1,'instructor')", [(await db.query('select id from requests')).rows[0].id]);
}
const all = (await yes('boss', 'admin_all', 'select admin_all() a', [], r => r[0].a.people.length === 8 && r[0].a.groups.length === 2 && r[0].a.courses.length === 6 && r[0].a.courses.find(c => c.title === 'a1').groups[0] === G.a1))?.[0].a; check('who was sent a link', !!all.people.find(p => p.id === P.nologin).invited && !all.people.find(p => p.id === P.sara).invited);
check('no login ids leak', !JSON.stringify(all).includes(U.sara)); check('login flag', all.people.find(p => p.id === P.sara).login === true && all.people.find(p => p.id === P.nologin).login === false);
const code = (await yes('boss', 'make_invite', 'select make_invite($1) c', [P.sara], r => /^[0-9a-f]{32}$/.test(r[0].c)))[0].c;
check('only the hash is stored', (await db.query("select hash = encode(sha256(convert_to($1,'UTF8')),'hex') ok from invites where person_id=$2", [code, P.sara])).rows[0].ok);

/* ---- fingerprints, and who forgot the password ---- */
const HALF = 'x'.repeat(60); await db.query("insert into fingers(id,person_id,key,alg) values ('finger-of-sara-01',$1,$3,-7),('finger-of-sara-02',$1,$3,-257),('finger-of-reham-01',$2,$3,-7)", [P.sara, P.reham, HALF]);
await yes('sara', 'whoami with fingerprints', 'select whoami() w', [], r => r[0].w.fingers.join() === 'finger-of-sara-01,finger-of-sara-02'); await yes('boss', 'whoami without', 'select whoami() w', [], r => r[0].w.fingers.length === 0); await yes('waiting', 'whoami while waiting', 'select whoami() w', [], r => !('fingers' in r[0].w));
await yes('boss', 'the office counts them', 'select admin_all() a', [], r => r[0].a.people.find(p => p.id === P.sara).fingers === 2 && r[0].a.people.find(p => p.id === P.boss).fingers === 0 && !JSON.stringify(r[0].a).includes('finger-of')); await yes('reham', 'nor does an instructor see any', 'select home() h', [], r => !JSON.stringify(r[0].h).includes('finger'));
for (const [why, id, alg] of [['short name', 'abc', -7], ['odd name', 'finger of nobody 1', -7], ['unknown kind', 'finger-of-nobody-1', -8]]) { let held = false; try { await db.query('insert into fingers(id,person_id,key,alg) values ($1,$2,$3,$4)', [id, P.sara, HALF, alg]); } catch (e) { held = e.code === '23514'; } check('a fingerprint with a ' + why, held); }
await db.query("update people set forgot_at=now() where id in ($1,$2)", [P.sara, P.reham]); await yes('boss', 'the office sees who forgot', 'select admin_all() a', [], r => r[0].a.people.filter(p => p.forgot_at).length === 2); await no('sara', 'look who forgot', 'select forgot_at from people');
await db.query("update invites set own=true where person_id=$1", [P.sara]); await yes('boss', 'a code of her own is not a link from the office', 'select admin_all() a', [], r => !r[0].a.people.find(p => p.id === P.sara).invited);
await yes('boss', 'a link is the answer', 'select make_invite($1)', [P.sara]); check('to her, and to nobody else', (await db.query('select (select forgot_at is null and not i.own from people p join invites i on i.person_id=p.id where p.id=$1) and (select forgot_at is not null from people where id=$2) ok', [P.sara, P.reham])).rows[0].ok);
const ghost = (await db.query("insert into people(name) values ('راحت') returning id")).rows[0].id; await db.query("insert into fingers(id,person_id,key,alg) values ('finger-of-nobody-9',$1,$2,-7)", [ghost, HALF]); await db.query('delete from people where id=$1', [ghost]); check('a fingerprint leaves with its person', (await db.query("select count(*)::int c from fingers where id='finger-of-nobody-9'")).rows[0].c === 0);
await db.query('update people set forgot_at=null'); await db.query('delete from fingers');

/* ---- what an instructor and a student see ---- */
await yes('sara', 'a file is for reading only unless the office says so', 'select home() h', [], r => r[0].h.files.length > 0 && r[0].h.files.every(f => f.free === false)); await no('sara', 'set a file free', 'update files set free = true returning id');
const hs = (await yes('sara', 'home', 'select home() h', [], r => r[0].h.groups.length === 1))[0].h;
check('student files', hs.files.map(f => f.title).sort().join() === 'a1,all,c-a1,c-all', hs.files.map(f => f.title)); check('student courses', hs.courses.map(c => c.title).sort().join() === 'a1,all' && hs.courses[0].units[0].t === 'Thema 1', hs.courses.map(c => c.title)); check('a file knows its place', hs.files.find(f => f.title === 'c-a1').course_id === C.a1 && hs.files.find(f => f.title === 'c-a1').unit === 'u1'); check('student is not told what is for instructors', !hs.files.some(f => f.staff) && !hs.courses.some(c => c.staff)); check('student sees no money, notes or numbers', !/1500|secret|20100000|rate|phone/.test(JSON.stringify(hs)));
check('student sees no classmates', !JSON.stringify(hs).includes('ندى') && !('members' in hs.groups[0])); check('student sees the instructor', hs.groups[0].instructor === 'ريهام');
const hr = (await yes('reham', 'home', 'select home() h', [], r => r[0].h.groups.length === 1 && r[0].h.groups[0].name === 'a1'))[0].h;
check('instructor files', hr.files.map(f => f.title).sort().join() === 'a1,all,c-a1,c-a1-staff,c-all,c-staff,staff', hr.files.map(f => f.title)); check('instructor courses', hr.courses.map(c => c.title).sort().join() === 'a1,all,staff', hr.courses.map(c => c.title)); check('instructor can tell which files students do not see', hr.files.filter(f => f.staff).map(f => f.title).sort().join() === 'c-a1-staff,staff'); check('instructor sees active members by name', hr.groups[0].members.map(m => m.name).join() === 'سارة عادل');
check('instructor sees no numbers, money or notes', !/1500|secret|20100000|"rate"|phone/.test(JSON.stringify(hr)));
for (const w of [null, 'paused', 'waiting', 'nobody']) await no(w, 'home', 'select home()');

/* ---- files in storage ---- */
const see = async (w, names) => { const r = w === null ? [] : await as(w, "select name from storage.objects where bucket_id='files' order by name"); check(`${w} storage`, r.map(x => x.name).join() === names, r.map(x => x.name).join()); };
await see('boss', 'a1,a2,all,c-a1,c-a1-staff,c-a2,c-all,c-hidden,c-nobody,c-staff,hidden,staff'); await see('reham', 'a1,all,c-a1,c-a1-staff,c-all,c-staff,staff'); await see('sara', 'a1,all,c-a1,c-all'); await see('omar', 'a2,all,c-a2,c-all'); await see('paused', ''); await see('waiting', ''); await see('nobody', '');
await no(null, 'read storage', 'select * from storage.objects');
for (const w of ['reham', 'sara', 'nobody']) { await no(w, 'upload', "insert into storage.objects(bucket_id,name) values ('files','evil')"); await no(w, 'delete a file', 'delete from storage.objects'); await no(w, 'rename a file', "update storage.objects set name='x'"); }
await yes('boss', 'upload', "insert into storage.objects(bucket_id,name) values ('files','new') returning id");

/* ---- attendance ---- */
const S = 'select save_session($1,$2,$3,$4,$5) s', today = (await db.query('select current_date::text d')).rows[0].d, old = (await db.query('select (current_date-60)::text d')).rows[0].d, soon = (await db.query('select (current_date+5)::text d')).rows[0].d;
await yes('reham', 'mark her group', S, [G.a1, today, 120, 'Thema 1', { [P.sara]: 'p' }], r => r[0].s.att[P.sara] === 'p' && !('rate' in r[0].s));
check('the hour price is kept with the session', +(await db.query('select rate from sessions')).rows[0].rate === 200);
await yes('reham', 'correct it', S, [G.a1, today, 90, 'Thema 1', { [P.sara]: 'l' }], r => r[0].s.minutes === 90); check('one session a day', (await db.query('select count(*)::int c from sessions')).rows[0].c === 1);
await no('reham', 'mark another group', S, [G.a2, today, 120, '', {}]); await no('sara', 'mark herself', S, [G.a1, today, 120, '', { [P.sara]: 'p' }]); await no('nobody', 'mark', S, [G.a1, today, 120, '', {}]);
await no('reham', 'mark long ago', S, [G.a1, old, 120, '', {}]); await no('reham', 'mark the future', S, [G.a1, soon, 120, '', {}]); await no('reham', 'mark an outsider', S, [G.a1, today, 120, '', { [P.omar]: 'p' }]); await no('reham', 'write nonsense', S, [G.a1, today, 120, '', { [P.sara]: 'x' }]);
await yes('boss', 'mark long ago', S, [G.a1, old, 120, '', { [P.sara]: 'a' }], r => r[0].s.rate === 200);
await db.query('update people set rate=300 where id=$1', [P.reham]); check('a new price does not change the past', +(await db.query('select rate from sessions where day=$1', [today])).rows[0].rate === 200);
check('student sees her own marks', (await as('sara', 'select home() h'))[0].h.groups[0].sessions.map(s => s.mark).join() === 'l,a');

/* ---- study ---- */
const T = 'select track($1,$2,$3,$4,$5,$6,$7)';
await as('sara', T, [F.a1, true, 3, 0.4, [{ k: 't', label: 'x', v: 1 }], [{ s: 8, n: 10 }], { 'النفي': 2 }]); await as('sara', T, [F.a1, false, 999, null, null, [{ s: 9, n: 10 }], { 'النفي': 1, 'الجمع': 1 }]);
const st = (await db.query('select * from study where person_id=$1', [P.sara])).rows[0];
check('study adds up', st.opens === 1 && st.minutes === 13 && +st.pct === 0.4 && st.quizzes.length === 2 && st.quizzes[1].s === 9 && st.misses['النفي'] === 3 && st.items.length === 1, JSON.stringify(st));
check('minutes per day', (await db.query('select minutes from study_days')).rows[0].minutes === 13);
await as('sara', 'select save_study($1,$2,$3)', [F.a1, '{"a":"1"}', 5]); check('work comes back', (await as('sara', 'select load_study($1) l', [F.a1]))[0].l.data === '{"a":"1"}'); check('saving keeps the score', (await db.query('select minutes from study where person_id=$1', [P.sara])).rows[0].minutes === 13);
await as('sara', 'select mark_done($1,true)', [F['c-a1']]); check('a tick is kept', (await as('sara', 'select home() h'))[0].h.files.find(f => f.title === 'c-a1').study.finished === true); await as('sara', 'select mark_done($1,false)', [F['c-a1']]); check('and can be taken away', (await db.query('select finished from study where file_id=$1', [F['c-a1']])).rows[0].finished === false);
await as('sara', T, [F['c-all'], false, 0, 1, null, null, null]); check('a lesson that reports 100% is finished', (await db.query('select finished from study where file_id=$1', [F['c-all']])).rows[0].finished === true); await as('sara', T, [F['c-all'], true, 1, 0.2, null, null, null]); check('and stays finished', (await db.query('select finished from study where file_id=$1', [F['c-all']])).rows[0].finished === true); await as('sara', T, [F['c-a1'], false, 0, 1, null, null, null]); check('a file opened before can still become finished', (await db.query('select finished from study where file_id=$1', [F['c-a1']])).rows[0].finished === true); await db.query("delete from study where file_id in ($1,$2)", [F['c-a1'], F['c-all']]);
for (const [w, f] of [['sara', 'c-a2'], ['sara', 'c-staff'], ['sara', 'c-a1-staff'], ['sara', 'c-hidden'], ['sara', 'c-nobody'], ['paused', 'c-all'], ['reham', 'c-a1']]) { let ok = false; try { await as(w, 'select mark_done($1,true)', [F[f]]); } catch { ok = true; } check(`${w} must not finish ${f}`, ok); }
await as('boss', 'select arrange_files($1)', [[F['c-a2'], F['c-a1']]]); check('the office arranges files', (await db.query("select string_agg(title, ',' order by pos) t from files where pos > 0")).rows[0].t === 'c-a2,c-a1'); await as('boss', 'delete from courses where id=$1', [C.nobody]); check('a course takes its files along', (await db.query("select count(*)::int c from files where title='c-nobody'")).rows[0].c === 0);
for (const [w, f] of [['sara', 'a2'], ['sara', 'staff'], ['sara', 'hidden'], ['omar', 'a1'], ['paused', 'all'], ['reham', 'a1'], ['nobody', 'all']]) { await no(w, `track ${f}`, 'select track($1,true) is null as t where false or track($1,true) is not null', [F[f]]); await no(w, `load ${f}`, 'select load_study($1)', [F[f]]); let ok = false; try { await as(w, 'select save_study($1,$2,1)', [F[f], 'x']); } catch { ok = true; } check(`${w} must not save ${f}`, ok); }
await as('sara', T, [F.all, true, 1, null, null, null, null]);
check('instructor sees the work of his own students only', (await as('reham', 'select home() h'))[0].h.study.length === 2 && (await as('karim', 'select home() h'))[0].h.study.length === 0);
{ let ok = false; try { await as('sara', T, [F.a1, false, 0, null, 'x'.repeat(9000), null, null]); } catch { ok = true; } check('no flooding', ok); }
/* her days: words count without a file, and nobody but herself and the office sees them */
const daysOf = async w => (await as(w, 'select home() h'))[0].h.days, before = (await daysOf('sara'))[0].minutes; await as('sara', 'select practise($1)', [3]); await as('sara', 'select practise($1)', [500]); await as('sara', 'select practise($1)', [-4]);
check('practising words counts for the day, ten minutes at a time', (await daysOf('sara')).length === 1 && (await daysOf('sara'))[0].minutes === before + 13, JSON.stringify(await daysOf('sara')));
check('it leaves no trace in a file', (await db.query('select sum(minutes)::int m from study where person_id=$1', [P.sara])).rows[0].m === (await db.query('select sum(minutes)::int m from study')).rows[0].m);
check('others get their own days only', (await daysOf('omar')).length === 0 && await daysOf('reham') === null);
check('the office sees them through her eyes', (await as('boss', 'select peek($1) h', [P.sara]))[0].h.days.length === 1);
/* what the report of a month and of three counts: days, not the minutes of the files since the beginning */
await db.query("insert into study_days (person_id, day, minutes) values ($1, app.today() - 29, 7), ($1, app.today() - 30, 11), ($1, app.today() - 89, 5), ($1, app.today() - 90, 1000)", [P.sara]);
const spent = (await as('boss', 'select admin_all() a'))[0].a.spent, now13 = before + 13; check('minutes of 30 and of 90 days', spent[P.sara]['30'] === now13 + 7 && spent[P.sara]['90'] === now13 + 23 && !spent[P.omar], JSON.stringify(spent));
await db.query('delete from study_days where person_id=$1 and day < app.today()', [P.sara]);
for (const w of ['reham', 'boss', 'paused', 'waiting', 'nobody', null]) { let ok = false; try { await as(w, 'select practise(5)'); } catch (e) { ok = e.code === '42501'; } check(`${w || 'a stranger'} cannot practise`, ok); }
for (const w of ['sara', 'reham', null]) { let ok = false; try { await as(w, 'select app.days_of($1)', [P.sara]); } catch (e) { ok = e.code === '42501'; } check(`${w || 'a stranger'} cannot ask for somebody's days`, ok); }

/* ---- a course that is written, and days on which its units open ---- */
{
  const many = (n, x) => Array.from({ length: n }, () => x), one = t => ({ t, goals: ['x'], words: many(15, ['de a', 'b', 'c', 'd']), grammar: many(2, { t: 'g', say: ['x'], ex: [], do: [] }), talk: { t: 'x', who: ['a', 'b'], lines: many(8, [0, 'a', 'b']), say: [] }, read: { t: 'x', text: many(6, ['a', 'b']), ask: many(4, ['q', ['a', 'b']]) }, test: many(12, ['q', ['a', 'b'], 'm']) }), meta = { title: 'Geschreven A1', lang: 'nl', level: 'A1' };
  const put = (n, u) => db.query('select app.put_unit($1,$2,$3,$4)', ['nl-a1', meta, n, u]);
  await put(1, one('Thema 1')); await put(2, one('Thema 2')); await db.query("select app.put_exam('nl-a1')");
  const c = (await db.query("select * from courses where key='nl-a1'")).rows[0], fs = (await db.query('select id, path, unit from files where course_id=$1 order by path', [c.id])).rows, f = p => fs.find(x => x.path === 'gn/nl-a1/' + p).id;
  check('two units and an exam', c.units.length === 3 && fs.length === 11 && c.audience === 'groups');
  let bad = false; try { await put(3, { ...one('x'), words: [] }); } catch { bad = true; } check('half a unit is refused', bad);
  const sees = async w => (await as(w, 'select home() h'))[0].h, opens = async (w, id) => { try { return !!(await as(w, 'select lesson($1) l', [id]))[0].l; } catch (e) { return e.code; } };
  check('a new course is open to nobody', !(await sees('sara')).courses.some(x => x.id === c.id) && await opens('sara', f('t1/words')) === '42501' && await opens(null, f('t1/words')) === '42501' && await opens('boss', f('t1/words')) === true);
  await db.query("update courses set audience='all', units=jsonb_set(units,'{1,on}',to_jsonb((app.today()+1)::text)) where id=$1", [c.id]);
  const h = await sees('sara'); check('what has its day still to come stays shut', h.files.filter(x => x.course_id === c.id).length === 6 && h.courses.find(x => x.id === c.id).units[1].on && await opens('sara', f('t1/words')) === true && await opens('sara', f('t2/words')) === '42501');
  { let no = false; try { await as('sara', T, [f('t2/words'), true, 0, null, null, null, null]); } catch { no = true; } check('and takes no work', no); }
  check('an instructor sees it already', await opens('reham', f('t2/words')) === true);
  await as('sara', T, [f('t1/words'), true, 3, 1, null, null, null]); await put(2, one('Thema 2 nieuw'));
  const again = (await db.query('select * from courses where id=$1', [c.id])).rows[0]; check('written again: the day, who sees it and the work stay', again.units[1].on && again.units[1].t === 'Thema 2 nieuw' && again.audience === 'all' && (await db.query('select count(*)::int n from study where file_id=$1', [f('t1/words')])).rows[0].n === 1);
  await db.query('update courses set units=jsonb_set(units,\'{1,on}\',to_jsonb(app.today()::text)) where id=$1', [c.id]); check('it opens on its day', await opens('sara', f('t2/words')) === true);
  for (const w of ['sara', 'reham', 'boss']) { let no = false; try { await as(w, "select app.put_exam('nl-a1')"); } catch (e) { no = e.code === '42501'; } check(`${w} cannot write a course that way`, no); }
  await db.query('delete from courses where id=$1', [c.id]); await db.query("delete from study_days where person_id=$1 and minutes=3", [P.sara]); check('gone with the course', (await db.query('select count(*)::int n from lessons')).rows[0].n === 0);
}

/* ---- accepting people ---- */
const rq = (await db.query('select id from requests')).rows[0].id;
await yes('boss', 'approve into a group', 'select approve($1,$2,$3) p', [rq, 'student', G.a1], r => !!r[0].p); await role('waiting', 'student');
check('he is in the group', (await as('waiting', 'select home() h'))[0].h.groups.length === 1); await no('boss', 'approve twice', "select approve($1,'student')", [rq]);
const again = async (phone, kind) => (await db.query("insert into requests(user_id,kind,name,phone) values ($1,$2,'اسم تاني',$3) returning id", [U.nobody, kind, phone])).rows[0].id;
let r2 = await again('201092444750', 'student'); await no('boss', 'give the office record to a stranger', "select approve($1,'student')", [r2]); await no('boss', 'same as instructor', "select approve($1,'instructor')", [r2]); await db.query('delete from requests');
r2 = await again('201000000004', 'instructor'); await no('boss', 'turn a student record into an instructor by mistake', "select approve($1,'instructor')", [r2]); await db.query('delete from requests');
r2 = await again('201000000004', 'student'); await yes('boss', 'tie to the record he has', 'select approve($1,$2) p', [r2, 'student'], r => r[0].p === P.nologin);
check('the name from the office stays', (await db.query('select name from people where id=$1', [P.nologin])).rows[0].name === 'من غير حساب');
await as('boss', 'delete from people where id=$1', [P.omar]); await role('omar', null);

/* ================================================================ account types, a calendar, switches */
await db.query("insert into academies(slug,name,color,codes,pos) values ('tulp','Tulp','#6B3FA0','tu',2),('duin','Duin','#B4500F','du',3),('molen','Molen','#0B7A75','mo8 mol8',4)");
const one = async (q, a) => (await db.query(q, a)).rows[0], home = async w => (await as(w, 'select home() h'))[0].h, titles = l => l.map(x => x.title).sort().join();
const ac = Object.fromEntries((await db.query('select id, slug from academies')).rows.map(r => [r.slug, r.id]));
check('five kinds to begin with, plain ones first', (await db.query("select string_agg(slug, ',' order by pos) t from academies")).rows[0].t === 'student,gn,tulp,duin,molen'); check('everybody begins as a plain student', (await one('select count(*)::int c from people where academy_id <> $1', [ac.student])).c === 0);

/* the front door; to begin with only the two kinds of the house */
await yes(null, 'see no other academy as long as the office did not switch them on', 'select door(null, true) d', [], r => r[0].d.academies.map(a => a.slug).join() === 'student,gn' && !/tulp|duin|molen/i.test(JSON.stringify(r[0].d)));
await yes(null, 'not reach one by its link either, only those of the house', "select door('tulp', true) d, door('gn') g", [], r => !/tulp/i.test(JSON.stringify(r[0].d)) && r[0].g.academies.length === 2); await db.query("update academies set open=true where slug='tulp'"); await yes(null, 'see the one that is open, and only that one', "select door() d, door('duin') g", [], r => r[0].d.academies.map(a => a.slug).join() === 'student,gn,tulp' && !/duin|molen/i.test(JSON.stringify(r[0]))); await db.query("update academies set open=false where slug='tulp'"); await db.query(`update settings set data = '{"academies": true}'`);
await db.query("update academies set listed=false where slug='duin'"); await db.query("update academies set logo='data:image/png;base64,iVBORw0KGgo=' where slug='tulp'");
const d1 = (await yes(null, 'read the front door', 'select door() d', [], r => r[0].d.academies.map(a => a.slug).join() === 'student,gn,tulp,molen'))[0].d; check('without pictures unless asked', !JSON.stringify(d1).includes('base64') && !JSON.stringify(d1).includes('pay'));
await yes(null, 'follow a link to an academy that is not listed', "select door('duin', true) d", [], r => r[0].d.academies.some(a => a.slug === 'duin') && r[0].d.academies.find(a => a.slug === 'tulp').logo.startsWith('data:image/png')); await db.query("update academies set listed=true where slug='duin'");
await db.query("update settings set data = '{}'");
for (const bad of ['data:image/svg+xml;base64,PHN2Zz4=', 'https://x.nl/a.png', 'data:image/png;base64,"><script>']) await no('boss', 'use as a logo ' + bad.slice(0, 20), 'update academies set logo=$1 where slug=$2', [bad, 'gn']);
await no('boss', 'remove the plain kind', "delete from academies where slug='student'"); await no('boss', 'an academy called instructor', "insert into academies(slug,name) values ('instructor','x')");

/* a course for an academy, and for one student */
await db.query('update people set academy_id=$1 where id=$2', [ac.tulp, P.sara]);
const X = {}; for (const [k, aud, list] of [['free', 'groups', [ac.tulp]], ['duin', 'groups', [ac.duin]], ['plain', 'groups', [ac.student]], ['shut', 'groups', []], ['crew', 'staff', [ac.tulp]]]) {
  X[k] = (await one("insert into courses(title,audience,academies) values ($1,$2,$3) returning id", ['x-' + k, aud, list])).id; F['x-' + k] = (await one("insert into files(kind,title,path,audience,course_id) values ('html',$1,$1,'all',$2) returning id", ['x-' + k, X[k]])).id; await db.query("insert into storage.objects(bucket_id,name) values ('files',$1)", ['x-' + k]);
}
F['l-free'] = (await one("insert into files(kind,title,path,audience,academies) values ('file','l-free','l-free','groups',$1) returning id", [[ac.tulp]])).id; await db.query("insert into storage.objects(bucket_id,name) values ('files','l-free')");
const xs = async w => titles((await home(w)).courses.filter(c => c.title.startsWith('x-'))), xf = async w => titles((await home(w)).files.filter(f => /^[xl]-/.test(f.title))), store = async w => (await as(w, "select name from storage.objects where name ~ '^[xl]-' order by name")).map(r => r.name).join();
check('a Tulp student gets the Tulp course', await xs('sara') === 'x-free' && await xf('sara') === 'l-free,x-free' && await store('sara') === 'l-free,x-free', [await xs('sara'), await xf('sara'), await store('sara')]);
check('a plain one gets his', await xs('waiting') === 'x-plain' && await store('waiting') === 'x-plain', await xs('waiting')); check('her instructor sees what she can open', await xs('reham') === 'x-crew,x-free,x-plain' && (await store('reham')).includes('l-free'), await xs('reham')); check('another instructor does not', await xs('karim') === 'x-crew', await xs('karim'));
await db.query('insert into course_people values ($1,$2,app.today()),($3,$2,app.today()-1),($4,$2,null)', [X.duin, P.sara, X.plain, X.crew]);
check('one course for one student, up to its last day; never the one for instructors', await xs('sara') === 'x-duin,x-free' && await store('sara') === 'l-free,x-duin,x-free', await xs('sara')); check('she is told when it closes, and only where it does', (await home('sara')).courses.find(c => c.title === 'x-duin').until === (await one('select app.today()::text d')).d && (await home('sara')).courses.find(c => c.title === 'x-free').until === null);
check('her instructor sees that one as well', (await xs('reham')).includes('x-duin')); await db.query('update courses set shown=false where id=$1', [X.duin]); check('hidden is hidden', await xs('sara') === 'x-free'); await db.query('update courses set shown=true where id=$1', [X.duin]);
for (const w of [null, 'reham', 'sara', 'waiting']) { await no(w, 'give himself a course', 'insert into course_people values ($1,$2)', [X.shut, P.sara]); await no(w, 'change his own kind', 'update people set academy_id=$1', [ac.gn]); await no(w, 'flip a switch', "update settings set data='{\"s_balance\":true}'"); await no(w, 'look as somebody else', 'select peek($1)', [P.sara]); await no(w, 'make news', "insert into news(text) values ('x')"); }

/* what an academy leaves behind */
const gone = (await one("insert into academies(slug,name) values ('tmp','Tmp') returning id")).id; await db.query('update people set academy_id=$1 where id=$2', [gone, P.waiting ?? P.nologin]); await db.query('update courses set academies=array[$1::uuid,$2::uuid] where id=$3', [gone, ac.gn, X.shut]); await yes('boss', 'remove an academy', 'delete from academies where id=$1 returning id', [gone]);
check('its students become plain, its name leaves the lists', (await one('select academy_id a from people where id=$1', [P.waiting ?? P.nologin])).a === ac.student && (await one('select academies a from courses where id=$1', [X.shut])).a.join() === ac.gn);

/* signing up for an academy */
await db.query('update people set user_id=null, academy_id=$1 where id=$2', [ac.student, P.nologin]); await db.query("insert into requests(user_id,kind,name,phone,academy_id) values ($1,'student','س س','201000000004',$2)", [U.nobody, ac.duin]);
check('while she waits she sees its sign', (await as('nobody', 'select whoami() w'))[0].w.academy.slug === 'duin'); await as('boss', "select approve((select id from requests),'student')"); check('and belongs to it when accepted', (await one('select academy_id a from people where id=$1', [P.nologin])).a === ac.duin && (await as('nobody', 'select whoami() w'))[0].w.academy.name === 'Duin');
await db.query('update people set user_id=null, academy_id=$1 where id=$2', [ac.gn, P.nologin]); await db.query("insert into requests(user_id,kind,name,phone,academy_id) values ($1,'student','س س','201000000004',$2)", [U.nobody, ac.duin]); await as('boss', "select approve((select id from requests),'student')"); check('but what the office wrote counts', (await one('select academy_id a from people where id=$1', [P.nologin])).a === ac.gn);
check('the office sees who was here', !!(await as('boss', 'select admin_all() a'))[0].a.people.find(p => p.id === P.sara).seen_at);

await db.query('update people set user_id=null where id=$1', [P.nologin]); await db.query("insert into requests(user_id,kind,name,phone,academy_id) values ($1,'student','وجه جديد','201000000066',$2)", [U.nobody, ac.molen]); await as('boss', "select approve((select id from requests),'student')"); check('somebody new comes in with the academy of the sign-up', (await one("select academy_id a from people where phone='201000000066'")).a === ac.molen);

/* the switches */
const set = d => db.query('update settings set data=$1', [d]); await db.query("update groups set link='https://zoom.us/j/1', slots='[{\"d\":1,\"t\":\"19:00\",\"m\":120}]' where id=$1", [G.a1]); let h = await home('sara');
check('to begin with: lessons, attendance and results, no balance', h.show.lessons && h.groups[0].link === 'https://zoom.us/j/1' && h.groups[0].slots.length === 1 && h.show.attendance && h.show.results && h.balance === null && h.groups[0].sessions.length === 2);
await set({ s_lessons: false, s_attendance: false, s_results: false, s_balance: true }); h = await home('sara'); check('switched off is not sent at all', !h.show.lessons && h.groups[0].link === '' && h.groups[0].slots.length === 0 && h.groups[0].sessions.length === 0 && h.files.every(f => !f.study || (!f.study.quizzes.length && !Object.keys(f.study.misses).length)) && h.files.some(f => f.study)); check('the balance is, when switched on', +h.balance === 1000, h.balance);
check('an instructor gets no numbers and no pay', !/phone|2010000/.test(JSON.stringify(await home('reham'))) && (await home('reham')).pay === null); await set({ i_phones: true, i_pay: true, i_results: false }); h = await home('reham'); check('unless it is switched on', h.groups[0].members.find(m => m.name === 'سارة عادل').phone === '201000000001' && +h.pay.left > 0 && h.study.length === 0, JSON.stringify(h.pay)); check('a student still gets none', !/2010000/.test(JSON.stringify(await home('sara')))); await set({ join_student: false, s_balance: 'x' }); check('the door follows', (await as(null, 'select door() d'))[0].d.join.student === false && (await as(null, 'select door() d'))[0].d.join.instructor === true); check('nonsense in a switch is ignored', (await home('sara')).balance === null); await set({});

/* news */
for (const [t, aud, acs, gs, until] of [['n-all', 'all', [], [], null], ['n-free', 'groups', [ac.tulp], [], null], ['n-a2', 'groups', [], [G.a2], null], ['n-crew', 'staff', [], [], null], ['n-old', 'all', [], [], '2020-01-01']]) await db.query('insert into news(text,audience,academies,groups,until) values ($1,$2,$3,$4,$5)', [t, aud, acs, gs, until]);
const hears = async w => (await home(w)).news.map(n => n.text).sort().join(); check('news reaches those it is for', await hears('sara') === 'n-all,n-free' && await hears('waiting') === 'n-all' && await hears('karim') === 'n-a2,n-all,n-crew' && await hears('reham') === 'n-all,n-crew,n-free', [await hears('sara'), await hears('waiting'), await hears('karim'), await hears('reham')]);

/* looking as somebody else */
for (const w of ['sara', 'reham']) { const { push, events, ...mine } = await home(w); check(`the office sees exactly what ${w} sees`, JSON.stringify((await as('boss', 'select peek($1) h', [P[w]]))[0].h) === JSON.stringify(mine)); }
await no('boss', 'look as the office', 'select peek($1)', [P.boss]);

/* a calendar of one's own */
const E = "insert into events(person_id,title,day,t,m,rule,alarm) values ($1,$2,$3,$4,$5,$6,$7) returning id";
await yes('boss', 'write in his calendar', E, [P.boss, 'Tu.A1.On', '2026-12-19', '11:00', 120, { f: 'w', n: 1, d: [6, 0] }, 30]); await yes('reham', 'write in hers', E, [P.reham, 'private', '2026-12-19', '12:00', 60, null, 60]);
for (const w of ['sara', 'waiting', 'nobody', null]) await no(w, 'keep a calendar', E, [P.sara, 'x', '2026-12-19', '12:00', 60, null, null]); await no('reham', 'write in his calendar', E, [P.boss, 'x', '2026-12-19', '12:00', 60, null, null]); await no('boss', 'write in hers', E, [P.reham, 'x', '2026-12-19', '12:00', 60, null, null]);
check('nobody reads another calendar, the office neither', (await as('boss', 'select title from events')).map(x => x.title).join() === 'Tu.A1.On' && (await as('reham', 'select title from events')).map(x => x.title).join() === 'private' && (await as('karim', 'select * from events')).length === 0 && !JSON.stringify((await as('boss', 'select admin_all() a'))[0].a).includes('private') && !JSON.stringify((await as('boss', 'select peek($1) h', [P.reham]))[0].h).includes('private'));
await no('reham', 'give her event away', 'update events set person_id=$1', [P.boss]); check('own events come along at the start', (await home('reham')).events.length === 1 && (await as('boss', 'select admin_all() a'))[0].a.events[0].title === 'Tu.A1.On' && (await home('sara')).events === null);
for (const [what, rule] of [['every nothing', { f: 'w', n: 0, d: [1] }], ['a week without days', { f: 'w', n: 1, d: [] }], ['an unknown rhythm', { f: 'x', n: 1 }]]) await no('boss', 'repeat ' + what, E, [P.boss, 'x', '2026-12-19', '12:00', 60, rule, null]);
let seed = 7; const rnd = k => (seed = seed * 16807 % 2147483647) % k, sample = Array.from({ length: 4000 }, () => { const day = shift('2026-01-01', rnd(900)), d = shift(day, rnd(800) - 20), f = 'dwmy'[rnd(4)], rule = rnd(6) ? { f, n: 1 + rnd(4), ...(f === 'w' ? { d: [...new Set([rnd(7), rnd(7), rnd(7)])] } : {}), ...(rnd(3) ? {} : { until: shift(day, rnd(500)) }) } : null; return { day, rule, skip: rnd(9) ? [] : [d], d: rnd(5) ? d : day }; });
const inDb = (await db.query("select app.falls((x->>'day')::date, nullif(x->'rule','null'::jsonb), array(select jsonb_array_elements_text(x->'skip'))::date[], (x->>'d')::date) f from jsonb_array_elements($1::jsonb) with ordinality as e(x,n) order by n", [JSON.stringify(sample)])).rows.map(r => r.f); check('the page and the database repeat alike', inDb.every((f, i) => f === falls(sample[i], sample[i].d)) && inDb.filter(Boolean).length > 200, JSON.stringify(sample[inDb.findIndex((f, i) => f !== falls(sample[i], sample[i].d))]) + inDb.filter(Boolean).length);

/* reminders */
const K = 'B'.repeat(87), A = 'a'.repeat(22), PUSH = 'select save_push($1,$2,$3)', fcm = k => 'https://fcm.googleapis.com/fcm/send/' + k, due = async at => (await db.query('select app.due($1::timestamptz) d', [at])).rows[0].d || [];
for (const w of ['boss', 'reham', 'sara']) await as(w, PUSH, [fcm(w), K, A]); for (const w of ['nobody2', null]) if (w === null) await no(w, 'ask for reminders', PUSH, [fcm('x'), K, A]); await no('sara', 'send reminders somewhere else', PUSH, ['https://evil.example/x', K, A]); await no('sara', 'send reminders to a look-alike', PUSH, ['https://fcm.googleapis.com.evil.example/x', K, A]);
check('nothing before its time', (await due('2026-12-19T08:29:00Z')).length === 0); let r = await due('2026-12-19T08:31:00Z'); check('half an hour before, on his phone only', r.length === 1 && r[0].endpoint === fcm('boss') && r[0].title === 'Tu.A1.On' && r[0].body === 'بعد 30 دقيقة، 11 ص', JSON.stringify(r)); check('once', (await due('2026-12-19T08:32:00Z')).length === 0); check('again the next day', (await due('2026-12-20T08:30:30Z')).length === 1); check('in summer too, by the clock on the wall', (await due('2027-06-05T07:30:30Z')).length === 1 && (await due('2027-06-06T08:30:30Z')).length === 0);
await db.query("update events set skip=array['2026-12-26'::date] where title='Tu.A1.On'"); check('not on a day it was taken out', (await due('2026-12-26T08:30:30Z')).length === 0); check('late is late', (await due('2026-12-27T08:45:00Z')).length === 0);
await db.query("update groups set slots='[{\"d\":1,\"t\":\"19:00\",\"m\":120},{\"d\":4,\"t\":\"19:00\",\"m\":120}]', moves='[{\"day\":\"2026-12-21\",\"t\":\"19:00\",\"to\":{\"day\":\"2026-12-22\",\"t\":\"18:00\",\"m\":120}},{\"day\":\"2026-12-24\",\"t\":\"19:00\",\"to\":null}]' where id=$1", [G.a1]);
check('a lesson that moved is announced where it went', (await due('2026-12-21T16:30:30Z')).length === 0 && (await due('2026-12-22T15:30:30Z')).map(x => x.endpoint.split('/').at(-1)).sort().join() === 'reham,sara'); check('a cancelled one is not', (await due('2026-12-24T16:30:30Z')).length === 0); check('the next one is', (await due('2026-12-28T16:30:30Z')).length === 2); await set({ s_lessons: false }); check('students whose lessons are switched off are left alone', (await due('2026-12-31T16:30:30Z')).map(x => x.endpoint).join() === fcm('reham')); await set({});
await db.query('update groups set academy_id=$1 where id=$2', [ac.tulp, G.a1]); await db.query("insert into events(person_id,title,academy_id,day,t,m,rule,alarm) values ($1,'same lesson',$2,'2026-12-01','19:00',120,'{\"f\":\"w\",\"n\":1,\"d\":[1]}',30)", [P.reham, ac.tulp]); r = await due('2027-01-04T16:30:30Z'); check('a lesson written down twice rings once', r.filter(x => x.endpoint === fcm('reham')).length === 1 && r.length === 2, JSON.stringify(r));
await db.query("update groups set moves='[{\"day\":\"2027-01-11\",\"t\":\"19:00\",\"to\":null}]' where id=$1", [G.a1]); check('and not at all when the group cancels it', (await due('2027-01-11T16:30:30Z')).length === 0); await db.query("delete from events where title='same lesson'"); await db.query("update groups set academy_id=default, moves='[]' where id=$1", [G.a1]);
await db.query("insert into news(text,audience,academies) values ('خبر','groups',$1)", [[ac.tulp]]); r = await due(new Date(Date.now() + 1000).toISOString()); check('news goes to those it is for', r.filter(x => x.body === 'خبر').map(x => x.endpoint.split('/').at(-1)).sort().join() === 'reham,sara', JSON.stringify(r.map(x => [x.endpoint, x.body])));
for (let i = 0; i < 8; i++) await as('sara', PUSH, [fcm('sara' + i), K, A]); check('no more than six phones each', (await one('select count(*)::int c from pushes where person_id=$1', [P.sara])).c === 6); await as('reham', 'select drop_push($1)', [fcm('boss')]); check('nobody switches off another phone', (await one('select count(*)::int c from pushes where person_id=$1', [P.boss])).c === 1); await as('boss', 'select drop_push($1)', [fcm('boss')]); check('but his own', (await one('select count(*)::int c from pushes where person_id=$1', [P.boss])).c === 0);
for (const w of ['boss', 'reham', 'sara', null]) await no(w, 'call the bell', 'select app.due()'); for (const w of ['reham', 'sara']) await no(w, 'build a home for somebody', 'select app.home_of(p) from people p');

/* the office opens on known devices only */
{
  U.partner = (await one("insert into auth.users(email) values ('partner') returning id")).id;
  const key = c => c.repeat(64), sid = async k => { SES[k] = (await one('select gen_random_uuid() u')).u; }, knock = async (w, c, n = 'x') => (await as(w, 'select knock($1,$2) k', [key(c), n]))[0].k, mine = async () => (await as('boss', 'select my_devices() d'))[0].d, me = async () => (await as('boss', 'select whoami() w'))[0].w, answer = (id, y) => as('boss', 'select answer_device($1,$2)', [id, y]).then(() => 'done', e => e.code);
  await db.query("update devices set key='session old' where key='boss'"); const home0 = SES.boss = U.boss; check('who was in already gets a key, and stays in', (await knock('boss', 'a', 'هاتف')).state === 'in' && (await mine()).length === 1 && (await mine())[0].here && (await mine())[0].name === 'هاتف' && (await me()).role === 'admin');
  await sid('boss'); const new1 = SES.boss; let w = await me(); check('number and password on a new device: held, and nothing more than the name', w.role === 'held' && !w.id && !w.fingers);
  const shut = async what => { for (const t of ['people', 'ledger', 'settings', 'events', 'requests', 'files']) await no('boss', what + ': read ' + t, `select count(*)::int c from ${t}`); for (const q of ['select admin_all()', `select make_invite('${P.sara}')`, `select peek('${P.sara}')`, 'select home()', "insert into news(text) values ('x')", `select answer_device((select id from devices limit 1), true)`]) await no('boss', what + ': ' + q.slice(0, 30), q); const s = (await as('boss', 'select count(*)::int c from storage.objects'))[0].c; check(what + ': no files', s === 0, s); check(what + ': no list of devices', (await mine()).length === 0); };
  await shut('held before it knocks'); const k1 = await knock('boss', 'b', 'Windows'); check('it waits with two digits', k1.state === 'held' && /^\d\d$/.test(k1.code), JSON.stringify(k1)); check('and the same ones while it waits', (await knock('boss', 'b', 'Windows')).code === k1.code); await shut('while it waits');
  SES.boss = home0; let l = await mine(), ask = l.find(d => !d.ok); check('the old device sees who asks, with the same digits', l.length === 2 && ask.name === 'Windows' && ask.code === k1.code && !ask.here);
  for (const x of ['sara', 'reham', null]) await no(x, 'say yes for the office', 'select answer_device($1,true)', [ask.id]); await db.query("insert into people(kind,name,phone,user_id) values ('admin','شريك','01000000098',$1)", [U.partner]); await as('partner', 'select knock($1)', [key('9')]); check('the first device of somebody new in the office is in', (await as('partner', 'select whoami() w'))[0].w.role === 'admin'); await no('partner', 'say yes for somebody else in the office', 'select answer_device($1,true)', [ask.id]); check('nor see the devices', (await as('partner', 'select my_devices() d'))[0].d.length === 1);
  check('a yes lets it in at once', await answer(ask.id, true) === 'done'); SES.boss = new1; check('with everything', (await me()).role === 'admin' && (await knock('boss', 'b')).state === 'in' && (await mine()).length === 2);
  await sid('boss'); check('the next time it needs nobody', (await me()).role === 'held' && (await knock('boss', 'b', 'Windows')).state === 'in' && (await me()).role === 'admin'); const in2 = SES.boss; SES.boss = new1; check('and the session before it is out', (await me()).role === 'held');
  await sid('boss'); const thief = SES.boss; const k2 = await knock('boss', 'c', 'dief'); SES.boss = home0; ask = (await mine()).find(d => d.code === k2.code); check('a no', await answer(ask.id, false) === 'done' && !(await mine()).some(d => d.id === ask.id)); SES.boss = thief; check('stays a no', (await knock('boss', 'c')).state === 'refused' && (await me()).role === 'held'); SES.boss = home0; check('and cannot become a yes by mistake', await answer(ask.id, true) === 'P0002');
  AMR.boss = [{ method: 'otp', timestamp: 1000 }]; SES.boss = thief; check('an old fingerprint proves nothing', (await knock('boss', 'd')).state === 'held'); AMR.boss = [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }]; check('nor does a fresh password', (await knock('boss', 'd')).state === 'held'); AMR.boss = [{ method: 'otp', timestamp: Math.floor(Date.now() / 1000) }]; check('a finger that was just given does', (await knock('boss', 'd')).state === 'in' && (await me()).role === 'admin'); delete AMR.boss;
  SES.boss = home0; const gone = (await mine()).find(d => d.name === 'Windows'); check('a device is taken off', await answer(gone.id, false) === 'done'); SES.boss = in2; check('and is out at once', (await me()).role === 'held' && (await knock('boss', 'b')).state === 'refused'); SES.boss = home0; check('not the one in hand', await answer((await mine()).find(d => d.here).id, false) === 'P0002');
  for (const c of '12345678') { await sid('boss'); await knock('boss', c); } check('whoever keeps trying does not fill the list', (await one('select count(*)::int c from devices where person_id=$1 and not ok', [P.boss])).c <= 5); SES.boss = home0; await db.query("update devices set asked_at=now()-interval '10 minutes' where not ok"); ask = (await one('select id from devices where person_id=$1 and not ok and not refused limit 1', [P.boss])).id; check('a question from ten minutes ago is not asked any more, nor answered', (await mine()).every(d => d.ok) && await answer(ask, true) === 'P0002');
  check('nonsense is no device', await as('boss', "select knock('x')").then(() => 0, e => e.code) === '22023'); check('others are not asked for one', (await knock('sara', 'e')).state === 'in' && (await one('select count(*)::int c from devices where person_id=$1', [P.sara])).c === 0); for (const x of ['boss', 'sara', null]) await no(x, 'touch the devices directly', 'select count(*) from devices');
  await db.query("insert into invites values ($1,'mine',now()+interval '10 minutes',true)", [P.boss]); await db.query('delete from invites where person_id=$1', [P.boss]); check('a code of the own finger leaves the devices alone', (await me()).role === 'admin');
  await db.query("insert into invites values ($1,'office',now()+interval '1 day')", [P.boss]); await db.query('delete from invites where person_id=$1', [P.boss]); check('a link from the office begins anew', (await me()).role === 'held' && (await knock('boss', 'f')).state === 'in' && (await me()).role === 'admin' && (await mine()).length === 1); await db.query('delete from people where user_id=$1', [U.partner]);
}

/* student codes (012) */
{
  const c = (await db.query("select kind, code from people")).rows;
  check('every student has a code of four digits', c.filter(x => x.kind === 'student').every(x => /^[1-9][0-9]{3}$/.test(x.code)), JSON.stringify(c));
  check('instructors and the office have none', c.filter(x => x.kind !== 'student').every(x => x.code === null));
  check('no two students share one', new Set(c.filter(x => x.code).map(x => x.code)).size === c.filter(x => x.code).length);
  const before = (await db.query('select code from people where id = $1', [P.sara])).rows[0].code;
  await as('boss', "update people set code = '0000', name = 'سارة عادل' where id = $1", [P.sara]);
  check('a code never changes, not even by the office', (await db.query('select code from people where id = $1', [P.sara])).rows[0].code === before);
  await yes('sara', 'reads her own code', 'select public.my_code() as c', [], r => r[0]?.c === before);
  await yes('reham', 'an instructor has no code', 'select public.my_code() as c', [], r => r[0]?.c === null);
  await no(null, 'read a code without signing in', 'select public.my_code() as c');
  await no('sara', 'pick a free code', 'select app.new_code() as c');
}

/* what is made later */
await db.exec("create table public.later (id int); create sequence public.later_n; create function public.later_f() returns int language sql security definer as 'select 1'; create function app.later_g() returns int language sql security definer as 'select 1'");
const later = await one(`select (select bool_or(has_table_privilege(r, 'public.later', v)) from unnest(array['anon','authenticated']) r, unnest(array['select','insert','update','delete','truncate']) v) t, (select bool_or(has_sequence_privilege(r, 'public.later_n', 'usage')) from unnest(array['anon','authenticated']) r) s, (select bool_or(has_function_privilege(r, f, 'execute')) from unnest(array['anon','authenticated']) r, unnest(array['public.later_f()','app.later_g()']) f) f, has_table_privilege('service_role', 'public.later', 'select') own`);
check('whatever is made later starts closed for everybody', !later.t && !later.s && !later.f && later.own, JSON.stringify(later)); await db.exec('drop table public.later; drop sequence public.later_n; drop function public.later_f(); drop function app.later_g()');

console.log(`${n - bad} of ${n} database checks passed`);
process.exit(bad ? 1 : 0);
