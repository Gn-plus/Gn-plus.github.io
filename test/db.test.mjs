/* node test/db.test.mjs   Runs db/schema.sql on a real Postgres engine (PGlite) and tries,
   as every kind of visitor, the things that must work and the things that must not. */
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { phoneOf } from '../db/accounts.js';

const sql = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const db = new PGlite();
await db.exec(sql('stub.sql'));
await db.exec(process.env.SCHEMA ? readFileSync(process.env.SCHEMA, 'utf8') : sql('../db/schema.sql'));

let n = 0, bad = 0;
const check = (what, ok, more = '') => { n++; if (!ok) { bad++; console.log('FAIL', what, more); } };
async function as(who, text, args) {
  return db.transaction(async t => {
    await t.query("select set_config('request.jwt.claims', $1, true)", [who ? JSON.stringify({ sub: U[who], role: 'authenticated' }) : '']);
    await t.exec(`set local role ${who ? 'authenticated' : 'anon'}`);
    const r = await t.query(text, args);
    return r.rows.length || !r.affectedRows ? r.rows : [{ n: r.affectedRows }];
  });
}
const yes = async (who, what, text, args, test = r => r.length > 0) => { try { const r = await as(who, text, args); check(`${who}: ${what}`, test(r), JSON.stringify(r).slice(0, 200)); return r; } catch (e) { check(`${who}: ${what}`, false, e.message); } };
/* refused, or simply nothing there */
const no = async (who, what, text, args) => { try { const r = await as(who, text, args); check(`${who || 'stranger'} must not: ${what}`, r.length === 0 || (r.length === 1 && Object.values(r[0]).every(v => v === null || v === 0)), JSON.stringify(r).slice(0, 200)); } catch { check('', true); } };

/* ---- the cast ---- */
const U = {};
for (const k of ['boss', 'reham', 'karim', 'sara', 'omar', 'paused', 'waiting', 'nobody']) U[k] = (await db.query('insert into auth.users(email) values ($1) returning id', [k])).rows[0].id;
const P = {};
const person = async (k, kind, name, phone, more = {}) => { P[k] = (await db.query('insert into people(kind,name,phone,user_id,status,rate,note) values ($1,$2,$3,$4,$5,$6,$7) returning id', [kind, name, phone, U[k] ?? null, more.status || 'active', more.rate || 0, 'secret note'])).rows[0].id; };
await person('boss', 'admin', 'محمود  الأسواني ', '01092444750');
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
const TABLES = ['people', 'groups', 'members', 'sessions', 'ledger', 'courses', 'course_groups', 'files', 'file_groups', 'study', 'study_days', 'requests', 'invites'];
for (const t of TABLES) for (const w of [null, 'reham', 'sara', 'paused', 'waiting', 'nobody']) {
  await no(w, `read ${t}`, `select * from ${t}`); await no(w, `delete ${t}`, `delete from ${t}`);
}
await no('boss', 'read invites', 'select * from invites');
for (const w of [null, 'reham', 'sara', 'nobody']) {
  await no(w, 'become admin', "update people set kind='admin' where true"); await no(w, 'add a person', "insert into people(kind,name) values ('admin','x x')");
  await no(w, 'pay himself', "insert into ledger(person_id,type,amount) values ($1,'payment',1)", [P.sara]); await no(w, 'open a file to himself', "update files set audience='all' where true"); await no(w, 'open a course to himself', "update courses set audience='all' where true"); await no(w, 'add his group to a course', 'insert into course_groups values ($1,$2)', [C.a2, G.a1]); await no(w, 'arrange files', 'select arrange_files($1) is null as t where (select arrange_files($1)) is not null', [[F.a1]]);
  await no(w, 'join a group', 'insert into members(group_id,person_id) values ($1,$2)', [G.a2, P.sara]);
}
for (const t of ['people', 'groups', 'members', 'ledger', 'courses', 'course_groups', 'files', 'file_groups', 'requests']) await yes('boss', `read ${t}`, `select * from ${t}`);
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

/* ---- what an instructor and a student see ---- */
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

console.log(`${n - bad} of ${n} database checks passed`);
process.exit(bad ? 1 : 0);
