/* Tries a real Supabase project from the outside, the way the office, an instructor, a student and
   a stranger would, and clears everything it made. Only made-up people are used.
     GN_CODE=<sign-in code of a spare office account> node test/live.mjs [url key]
   Without url and key it reads config.js. The spare account itself stays: remove it afterwards. */
import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'node:fs';
import { phone as device } from './finger.mjs';

const conf = readFileSync(new URL('../config.js', import.meta.url), 'utf8');
const URL_ = process.argv[2] || /url:\s*['"]([^'"]+)/.exec(conf)?.[1], KEY = process.argv[3] || /key:\s*['"]([^'"]+)/.exec(conf)?.[1], CODE = process.env.GN_CODE;
if (!URL_ || !KEY || !CODE) { console.error('needs a url, a key and GN_CODE'); process.exit(2); }

let n = 0, bad = 0;
const ok = (what, yes, more) => { n++; if (!yes) { bad++; console.log('FAIL', what, more === undefined ? '' : JSON.stringify(more).slice(0, 400)); } };
const client = () => createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const accounts = async (body, token) => { const r = await fetch(`${URL_}/functions/v1/accounts`, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) }); return { http: r.status, ...await r.json().catch(() => ({})) }; };
const enter = async (phone, password) => { const c = client(), { data, error } = await c.auth.signInWithPassword({ email: `${phone}@gnplus.invalid`, password }); if (!error) await c.rpc('knock', { secret: 'ab'.repeat(32), called: 'test' }); return { c, error, token: data?.session?.access_token, role: error ? null : (await c.rpc('whoami')).data?.role }; };
const secret = () => 'T' + crypto.randomUUID(), num = i => `2010000007${String(i).padStart(2, '0')}`;
const TABLES = ['people', 'groups', 'members', 'sessions', 'ledger', 'courses', 'course_groups', 'files', 'file_groups', 'study', 'study_days', 'requests', 'invites', 'academies', 'course_people', 'news', 'settings', 'pushes', 'rung', 'fingers'];

/* ---- the office ---- */
ok('a made-up link is refused', (await accounts({ do: 'hello', code: 'f'.repeat(32) })).error === 'link', await accounts({ do: 'hello', code: 'f'.repeat(32) }));
const who = await accounts({ do: 'hello', code: CODE }); ok('the spare office link works', !!who.name, who);
const pass = secret(), got = await accounts({ do: 'claim', code: CODE, password: pass }); ok('it turns into an account', !!got.phone, got);
const A = await enter(got.phone, pass); ok('signing in with a number and a password works', A.role === 'admin', A.error);
if (A.role !== 'admin') { console.log(`${n - bad} of ${n}: stopped here`); process.exit(1); }
const admin = A.c, must = ({ data, error }) => { if (error) throw error; return data; };
const before = must(await admin.rpc('admin_all')), count = s => Object.fromEntries(Object.entries(s).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, v.length]));

const made = { people: [], groups: [], courses: [], files: [], paths: [], academies: [], news: [], events: [] };
const person = async (kind, name, i, more) => { const p = must(await admin.from('people').insert({ kind, name, phone: num(i), ...more }).select().single()); made.people.push(p.id); return p; };
const put = async (title, kind, type, body, audience, groups, more) => {
  const path = `${crypto.randomUUID()}.${type.split('/')[1].slice(0, 4)}`, r = await fetch(`${URL_}/storage/v1/object/files/${path}`, { method: 'POST', headers: { apikey: KEY, authorization: `Bearer ${A.token}`, 'content-type': type, 'cache-control': 'max-age=3600' }, body });
  if (!r.ok) throw new Error('upload ' + r.status + ' ' + (await r.text()).slice(0, 200)); made.paths.push(path);
  const f = must(await admin.from('files').insert({ kind, title, path, name: title, mime: type, size: body.length, audience, ...more }).select().single()); made.files.push(f.id);
  if (groups) must(await admin.from('file_groups').insert(groups.map(group_id => ({ file_id: f.id, group_id }))).select()); return f;
};
async function clear() {
  for (const id of made.people) await accounts({ do: 'remove', person: id }, A.token);
  if (made.paths.length) await admin.storage.from('files').remove(made.paths);
  if (made.files.length) await admin.from('files').delete().in('id', made.files);
  if (made.courses.length) await admin.from('courses').delete().in('id', made.courses);
  if (made.groups.length) await admin.from('groups').delete().in('id', made.groups);
  if (made.people.length) await admin.from('people').delete().in('id', made.people);
  for (const t of ['academies', 'news', 'events']) if (made[t].length) await admin.from(t).delete().in('id', made[t]);
}

try {
  const T = await person('instructor', 'فحص انستراكتور', 1, { rate: 200, note: 'سر المكتب' }), S1 = await person('student', 'فحص طالب أول', 2, { note: 'سر المكتب' }), S2 = await person('student', 'فحص طالب تاني', 3);
  ok('numbers are tidied by the database', must(await admin.from('people').update({ phone: '٠١٠ ٠٠٠٠ ٠٧٠٢' }).eq('id', S1.id).select().single()).phone === num(2));
  ok('one number, one person', (await admin.from('people').insert({ name: 'فحص مكرر', phone: num(2) }).select()).error?.code === '23505');
  const group = async (name, who) => { const g = must(await admin.from('groups').insert({ name, instructor_id: who, slots: [{ d: 1, t: '19:00', m: 90 }], link: 'https://zoom.us/j/1' }).select().single()); made.groups.push(g.id); return g; };
  const G1 = await group('فحص ١', T.id), G2 = await group('فحص ٢', null);
  must(await admin.from('members').upsert([{ group_id: G1.id, person_id: S1.id }, { group_id: G2.id, person_id: S2.id }], { onConflict: 'group_id,person_id', ignoreDuplicates: true }).select());
  must(await admin.from('ledger').insert({ person_id: S1.id, type: 'due', amount: 1500 }).select());
  const page = '<!doctype html><title>فحص</title><h1>مرحبا</h1>', F1 = await put('فحص درس', 'html', 'text/html', page, 'groups', [G1.id]), F2 = await put('فحص لمجموعة تانية', 'file', 'application/pdf', '%PDF-1.4 x', 'groups', [G2.id]), F3 = await put('فحص للانستراكتورز', 'file', 'text/plain', 'plan', 'staff');
  const course = async (title, g) => { const c = must(await admin.from('courses').insert({ title, level: 'A1', units: [{ id: 'u1', t: 'Thema 1' }] }).select().single()); made.courses.push(c.id); must(await admin.from('course_groups').insert({ course_id: c.id, group_id: g }).select()); return c; };
  const C1 = await course('فحص كورس', G1.id), C2 = await course('فحص كورس تاني', G2.id), F4 = await put('فحص جوه الكورس', 'file', 'audio/wav', 'RIFF', 'all', null, { course_id: C1.id, unit: 'u1' }), F5 = await put('فحص إجابات', 'file', 'text/plain', 'answers', 'staff', null, { course_id: C1.id, unit: 'u1' }), F6 = await put('فحص كورس مقفول', 'file', 'text/plain', 'closed', 'all', null, { course_id: C2.id });
  ok('files are put in order', !(await admin.rpc('arrange_files', { ids: [F5.id, F4.id] })).error && must(await admin.from('files').select('pos').eq('id', F4.id).single()).pos === 2);

  const join = async (p, again) => { const code = must(await admin.rpc('make_invite', { person: p.id })), password = secret(); const h = await accounts({ do: 'hello', code }); ok(`${p.kind}: the link knows the name`, h.name === p.name && h.again === !!again, h); const r = await accounts({ do: 'claim', code, password }); ok(`${p.kind}: the link gives an account`, r.phone === p.phone, r); ok(`${p.kind}: and works once`, (await accounts({ do: 'claim', code, password: secret() })).error === 'link'); return { ...await enter(p.phone, password), password }; };
  const I = await join(T), S = await join(S1);
  ok('instructor signs in', I.role === 'instructor', I.error); ok('student signs in', S.role === 'student', S.error);

  /* ---- nobody but the office touches a table ---- */
  const anon = { c: client(), name: 'stranger' };
  for (const [name, c] of [['student', S.c], ['instructor', I.c], ['stranger', anon.c]]) {
    for (const t of TABLES) { const r = await c.from(t).select('*').limit(5); ok(`${name} reads nothing from ${t}`, !!r.error || r.data.length === 0, r.data); }
    ok(`${name} cannot add a person`, !!(await c.from('people').insert({ name: 'فحص دخيل', kind: 'admin' }).select()).error);
    ok(`${name} cannot become the office`, !(await c.from('people').update({ kind: 'admin' }).eq('id', S1.id).select()).data?.length && must(await admin.from('people').select('kind').eq('id', S1.id).single()).kind === 'student');
    for (const [fn, a] of [['admin_all', {}], ['peek', { person: S1.id }], ['approve', { request: S1.id, as_kind: 'student' }], ['make_invite', { person: S1.id }], ['loose_login', { number: num(2) }], ['arrange_files', { ids: [F1.id] }]]) ok(`${name} cannot run ${fn}`, !!(await c.rpc(fn, a)).error);
    ok(`${name} cannot upload`, !!(await c.storage.from('files').upload(`x-${crypto.randomUUID()}.txt`, new Blob(['x']))).error);
    await c.storage.from('files').remove(made.paths); ok(`${name} cannot delete files`, (await admin.storage.from('files').download(F1.path)).data?.size > 0);
    for (const b of [{ do: 'remove', person: S2.id }, { do: 'phone', person: S2.id }, { do: 'set', person: S2.id, password: secret() }]) ok(`${name} cannot ${b.do} a login`, (await accounts(b, name === 'student' ? S.token : name === 'instructor' ? I.token : undefined)).error === 'not-allowed');
  }
  ok('a stranger has no home', !!(await anon.c.rpc('home')).error); ok('the wake-up question is open to all', (await anon.c.rpc('ping')).data === 'ok');

  /* ---- what a student gets ---- */
  const open = async (c, f) => { const { data, error } = await c.storage.from('files').download(f.path); return error ? null : data.text(); }, sign = async (c, f) => { const { data } = await c.storage.from('files').createSignedUrl(f.path, 60); return data && (await fetch(data.signedUrl)).status; };
  const hs = must(await S.c.rpc('home')), hst = JSON.stringify(hs);
  ok('student: own group, course and files only', hs.groups.length === 1 && hs.groups[0].id === G1.id && hs.groups[0].instructor === T.name && hs.courses.filter(c => made.courses.includes(c.id)).map(c => c.id).join() === C1.id && made.files.filter(f => hst.includes(f)).join() === [F1.id, F4.id].join(), hs); ok('student: no numbers, notes or money', !/سر المكتب|20100000|"rate"|"phone"|1500/.test(hst));
  ok('student: opens the lesson', await open(S.c, F1) === page); ok('student: gets a link to it', await sign(S.c, F1) === 200); ok('student: opens a file of the course', await open(S.c, F4) === 'RIFF' && await sign(S.c, F4) === 200); for (const f of [F2, F3, F5, F6]) ok('student: not somebody else’s file', await open(S.c, f) === null && !await sign(S.c, f));
  ok('student: the store lists nothing else', (await S.c.storage.from('files').list()).data.every(x => [F1.path, F4.path].includes(x.name) || !made.paths.includes(x.name)));
  ok('student: a tick is kept', !(await S.c.rpc('mark_done', { f: F4.id, yes: true })).error && must(await S.c.rpc('home')).files.find(f => f.id === F4.id).study.finished === true); ok('student: but not on other files', !!(await S.c.rpc('mark_done', { f: F6.id, yes: true })).error);
  ok('student: work is kept', !(await S.c.rpc('save_study', { f: F1.id, work: '{"a":"ب"}', at: 5 })).error && (await S.c.rpc('load_study', { f: F1.id })).data?.data === '{"a":"ب"}');
  const track = a => S.c.rpc('track', { f: F1.id, opened: false, mins: 0, done: null, points: null, quiz: null, wrong: null, ...a }); ok('student: results are kept', !(await track({ opened: true, mins: 3 })).error && !(await track({ done: .4, quiz: [{ s: 7, n: 9, t: 1 }], wrong: { 'النفي': 2 } })).error);
  const st = must(await admin.from('study').select('*').eq('person_id', S1.id).eq('file_id', F1.id)); ok('the office sees them', st.length === 1 && st[0].opens === 1 && st[0].minutes === 3 && +st[0].pct === .4 && st[0].quizzes.length === 1 && st[0].misses['النفي'] === 2, st);
  ok('student: no work in other files', !!(await S.c.rpc('save_study', { f: F2.id, work: 'x', at: 1 })).error); ok('student: no attendance', !!(await S.c.rpc('save_session', { g: G1.id, d: new Date().toISOString().slice(0, 10), mins: 60, about: '', marks: {} })).error);

  /* ---- what an instructor gets ---- */
  const day = new Date().toISOString().slice(0, 10), hi = must(await I.c.rpc('home')), hit = JSON.stringify(hi);
  ok('instructor: own group with names', hi.groups.length === 1 && hi.groups[0].members.map(m => m.name).join() === S1.name, hi.groups); ok('instructor: no numbers, notes or money', !/سر المكتب|20100000|"rate"|"phone"|1500/.test(hit)); ok('instructor: sees the result', hi.study.some(s => s.person_id === S1.id && s.quizzes[0]?.s === 7));
  ok('instructor: files of the group and of the staff', await open(I.c, F1) === page && await open(I.c, F3) === 'plan' && await open(I.c, F2) === null && await open(I.c, F5) === 'answers' && await open(I.c, F6) === null);
  const s1 = (await I.c.rpc('save_session', { g: G1.id, d: day, mins: 90, about: 'فحص', marks: { [S1.id]: 'p' } })); ok('instructor: takes attendance', s1.data?.minutes === 90 && !('rate' in s1.data), s1); ok('instructor: not in another group', !!(await I.c.rpc('save_session', { g: G2.id, d: day, mins: 90, about: '', marks: {} })).error); ok('the pay is worked out', +must(await admin.from('sessions').select('rate').eq('group_id', G1.id).single()).rate === 200);

  /* ---- kinds of accounts, news, a calendar of one's own ---- */
  const LOGO = 'data:image/png;base64,iVBORw0KGgo=', K = must(await admin.from('academies').insert({ slug: 'fahs-' + crypto.randomUUID().slice(0, 6), name: 'فحص أكاديمية', logo: LOGO, codes: 'fhs', pay: 321, listed: false }).select().single()); made.academies.push(K.id);
  const shown = must(await admin.from('settings').select('data').single()).data?.academies === true, front = must(await anon.c.rpc('door', { want: K.slug, logos: true })), hid = must(await anon.c.rpc('door')); ok(shown ? 'the front door knows an academy by its link, and no more than its sign' : 'the academies are switched off: their links are closed', (shown ? front.academies.find(a => a.slug === K.slug)?.logo === LOGO : front.academies.every(a => a.plain || a.slug === 'gn')) && !/321|"codes"|"pay"/.test(JSON.stringify(front))); ok('one that is not listed stays out of the list', !hid.academies.some(a => a.slug === K.slug));
  must(await admin.from('people').update({ academy_id: K.id }).eq('id', S1.id).select()); must(await admin.from('courses').update({ academies: [K.id] }).eq('id', C2.id).select()); made.news.push(must(await admin.from('news').insert({ text: 'فحص إعلان', audience: 'groups', academies: [K.id] }).select().single()).id);
  const hk = must(await S.c.rpc('home')); ok('student: sign, courses and news of the academy', hk.me.academy.logo === LOGO && hk.courses.some(c => c.id === C2.id) && hk.news.some(n => n.text === 'فحص إعلان'), hk.me); must(await admin.from('courses').update({ academies: [] }).eq('id', C2.id).select()); ok('and closed again', !must(await S.c.rpc('home')).courses.some(c => c.id === C2.id));
  const day0 = new Date().toISOString().slice(0, 10), ev = (person_id, title) => ({ person_id, title, day: day0, t: '11:00', m: 60, rule: { f: 'w', n: 1, d: [1, 3] }, alarm: null }), mine = must(await admin.rpc('whoami')).id;
  made.events.push(must(await admin.from('events').insert(ev(mine, 'فحص ميعاد')).select().single()).id); ok('instructor: a calendar of her own', !(await I.c.from('events').insert(ev(T.id, 'فحص خاص')).select()).error && must(await I.c.from('events').select('title')).map(e => e.title).join() === 'فحص خاص'); ok('nobody writes in another one, students keep none', !!(await I.c.from('events').insert(ev(mine, 'x')).select()).error && !!(await S.c.from('events').insert(ev(S1.id, 'x')).select()).error);
  ok('the office does not see hers', !JSON.stringify(must(await admin.rpc('admin_all'))).includes('فحص خاص') && must(await admin.from('events').select('title')).every(e => e.title !== 'فحص خاص')); const eyes = must(await admin.rpc('peek', { person: S1.id })); ok('the office sees what a student sees', eyes.me.name === S1.name && JSON.stringify(eyes.courses) === JSON.stringify(must(await S.c.rpc('home')).courses));
  const push = `https://fcm.googleapis.com/fcm/send/fahs-${crypto.randomUUID()}`; ok('reminders can be asked for, and only from a real push service', !(await S.c.rpc('save_push', { endpoint: push, key: 'B'.repeat(87), auth: 'a'.repeat(22) })).error && must(await S.c.rpc('home')).push === true && !!(await S.c.rpc('save_push', { endpoint: 'https://example.com/x', key: 'B'.repeat(87), auth: 'a'.repeat(22) })).error); ok('and stopped', !(await S.c.rpc('drop_push', { endpoint: push })).error && must(await S.c.rpc('home')).push === false);
  const p2 = secret(); ok('the office picks a password', (await accounts({ do: 'set', person: S2.id, password: p2 }, A.token)).phone === S2.phone && (await enter(S2.phone, p2)).role === 'student');

  /* ---- signing up, forgetting, stopping ---- */
  const p4 = secret(), j = await accounts({ do: 'join', kind: 'student', name: 'فحص تسجيل', phone: '0' + num(4).slice(2), password: p4, level: 'A1', note: '' }); ok('anybody can ask for an account', j.ok, j);
  const W = await enter(num(4), p4); ok('and waits', W.role === 'waiting' && !!(await W.c.rpc('home')).error, W.error); const rq = must(await admin.rpc('admin_all')).requests.find(r => r.phone === num(4)), id4 = must(await admin.rpc('approve', { request: rq.id, as_kind: 'student', grp: G1.id })); made.people.push(id4); ok('until the office agrees', (await W.c.rpc('whoami')).data.role === 'student' && must(await W.c.rpc('home')).groups.length === 1);
  const around = await client().auth.signUp({ email: `${num(5)}@gnplus.invalid`, password: secret() }); if (around.data?.session) { const c = client(); await c.auth.setSession(around.data.session); ok('a login made around us opens nothing', (await c.rpc('whoami')).data.role === null && !!(await c.rpc('home')).error); }
  const p5 = secret(), j5 = await accounts({ do: 'join', name: 'فحص رفض', phone: num(5), password: p5 }); ok('the number is still free for its owner', j5.ok && (await enter(num(5), p5)).role === 'waiting', j5); const r5 = must(await admin.rpc('admin_all')).requests.find(r => r.phone === num(5)); ok('refusing removes the login too', (await accounts({ do: 'remove', request: r5.id }, A.token)).ok && !!(await enter(num(5), p5)).error);
  /* a fingerprint made of software; the function only listens to the address of the platform itself */
  const home = process.env.GN_HOME || 'https://gn-plus.github.io', finger = device(home), pc = device(home, { rsa: true }), card = d => ({ do: 'enrol', id: d.id, key: d.key, alg: d.alg }), touch = async (d, over) => accounts({ do: 'touch', ...d.touch((await accounts({ do: 'challenge' })).challenge, over) });
  ok('a fingerprint needs somebody who is signed in', (await accounts(card(finger))).error === 'not-allowed'); const on = [await accounts(card(finger), S.token), await accounts(card(pc), S.token)]; ok('a phone and a computer are known by their fingerprint', on.every(x => x.ok), on);
  ok('the student sees her own', must(await S.c.rpc('whoami')).fingers.join() === [finger.id, pc.id].join()); ok('another address, another phone or no finger is refused', (await touch(finger, { origin: 'https://evil.example' })).error === 'finger-again' && (await touch(finger, { by: device(home).pair })).error === 'finger-again' && (await touch(finger, { flags: 1 })).error === 'finger-again');
  const t = await touch(finger); ok('the finger gives a code and a token', /^[0-9a-f]{32}$/.test(t.code) && !!t.token, { ...t, code: !!t.code, token: !!t.token }); const inn = client(), v = await inn.auth.verifyOtp({ token_hash: t.token, type: 'email' }); ok('the token signs in without a password', !v.error && must(await inn.rpc('whoami')).id === S1.id, v.error);
  const t2 = await touch(pc), word = secret(); ok('the computer does too, and the code picks a new password', (await accounts({ do: 'claim', code: t2.code, password: word })).phone === S1.phone && (await enter(S1.phone, word)).role === 'student', t2.error); S.password = word;
  await accounts({ do: 'forgot', phone: S1.phone }); ok('the office sees who wants a link', !!must(await admin.from('people').select('forgot_at').eq('id', S1.id).single()).forgot_at);
  const again = await join(S1, true); ok('a link from the office answers it, and puts the fingerprints off', !must(await admin.from('people').select('forgot_at').eq('id', S1.id).single()).forgot_at && (await touch(finger)).error === 'finger'); ok('a forgotten password is replaced', again.role === 'student' && !!(await enter(S1.phone, S.password)).error);
  must(await admin.from('people').update({ phone: num(6) }).eq('id', S1.id).select()); ok('a new number becomes the login', (await accounts({ do: 'phone', person: S1.id }, A.token)).ok && (await enter(num(6), again.password)).role === 'student');
  const stay = await enter(num(6), again.password); must(await admin.from('people').update({ status: 'paused' }).eq('id', S1.id).select()); ok('a stopped student is out at once', (await stay.c.rpc('whoami')).data.role === 'stopped' && !!(await stay.c.rpc('home')).error && await open(stay.c, F1) === null);
} catch (e) { ok('the check itself ran to the end', false, { message: e.message, code: e.code }); }

await clear();
const after = must(await admin.rpc('admin_all')); ok('nothing is left behind', JSON.stringify(count(after)) === JSON.stringify(count(before)), [count(before), count(after)]); ok('no test login is left either', !!(await enter(num(1), 'x')).error && !(await admin.storage.from('files').list()).data.some(x => made.paths.includes(x.name)));
console.log(`${n - bad} of ${n} live checks passed`); process.exit(bad ? 1 : 0);
