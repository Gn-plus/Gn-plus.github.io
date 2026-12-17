/* The same functions as api.js with made-up people. Nothing leaves the page. */
import { DAY, iso, at, phoneOf } from './ui.js';
import { lessonsOn } from './shared.js';

let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), pick = a => a[int(0, a.length - 1)];
const uid = () => Array.from({ length: 32 }, () => (rnd() * 16 | 0).toString(16)).join('').replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5');
const day = n => iso(Date.now() - n * DAY);
const wait = v => new Promise(r => setTimeout(() => r(v === undefined ? undefined : structuredClone(v)), 120));

const person = (kind, name, i, more) => ({ id: uid(), kind, status: 'active', name, phone: '2010000' + String(10000 + i), email: '', level: '', rate: 0, note: '', since: day(int(20, 160)), created_at: new Date(Date.now() - 2e9).toISOString(), login: true, ...more });
const office = person('admin', 'محمود الأسواني', 0);
const teachers = [['ريهام سعيد', 'هولندي A1-B1', 200], ['كريم نبيل', 'هولندي A1-A2', 180], ['سلمى فؤاد', 'ألماني A1-A2', 190]].map(([n, l, r], i) => person('instructor', n, i + 1, { level: l, rate: r, login: i < 2 }));
const NAMES = 'سارة عادل,أحمد سامي,منة خالد,كريم فتحي,يوسف جمال,نورهان علي,عمر طارق,هدير مصطفى,محمد رضا,آية حسن,مروان شريف,ندى إبراهيم,حسام وليد,ريم أشرف,زياد ماهر,بسنت كمال,عبد الله صبري,دينا هشام,مازن أيمن,شهد ياسر,أمنية ربيع,طه محمود'.split(',');
const pupils = NAMES.map((n, i) => person('student', n, i + 10, { level: i < 13 ? 'A1' : 'A2', login: i % 5 !== 4, status: i === 11 ? 'paused' : 'active' }));
const slot = (d, t, m = 120) => ({ d, t, m }), today = new Date().getDay();
const group = (name, lang, level, who, slots, list) => ({ id: uid(), name, lang, level, instructor_id: who.id, slots, link: 'https://zoom.us/j/0000000000', note: '', open: true, created_at: new Date(Date.now() - 60 * DAY).toISOString(), members: list.map(p => p.id) });
const groups = [
  group('هولندي مسائي', 'nl', 'A1', teachers[0], [slot(today, '19:00'), slot((today + 3) % 7, '19:00')], pupils.slice(0, 7)),
  group('هولندي صباحي', 'nl', 'A1', teachers[1], [slot(today, '11:00'), slot((today + 4) % 7, '11:00')], pupils.slice(7, 13)),
  group('كول سنتر', 'nl', 'A2', teachers[0], [slot((today + 1) % 7, '21:00'), slot((today + 5) % 7, '21:00')], pupils.slice(13, 18)),
  group('ألماني مبتدئين', 'de', 'A1', teachers[2], [slot((today + 2) % 7, '17:00', 90)], pupils.slice(18, 22)),
];
const TOPICS = ['Thema 1: Hallo', 'Thema 2: De school', 'Geen of niet', 'Thema 3: Wonen', 'مراجعة ومحادثة', 'Thema 4: Eten en drinken'];
const sessions = groups.flatMap((g, i) => lessonsOn(g, day(34), day(1)).filter(l => !(i === 1 && l.day > day(6))).map((l, k) => ({ id: uid(), group_id: g.id, day: l.day, minutes: l.m, topic: g.lang === 'de' ? `Lektion ${k + 1}` : TOPICS[k % 6], att: Object.fromEntries(g.members.map(m => [m, rnd() < .8 ? 'p' : rnd() < .4 ? 'l' : 'a'])), instructor_id: g.instructor_id, rate: teachers.find(t => t.id === g.instructor_id).rate })));
const ledger = pupils.flatMap((p, i) => [{ id: uid(), person_id: p.id, type: 'due', amount: 1500, day: day(28), note: 'اشتراك شهر' }, ...(i % 4 === 1 ? [{ id: uid(), person_id: p.id, type: 'payment', amount: 700, day: day(20), note: '' }] : i % 6 === 4 ? [] : [{ id: uid(), person_id: p.id, type: 'payment', amount: 1500, day: day(int(1, 24)), note: '' }])]);
ledger.push({ id: uid(), person_id: teachers[0].id, type: 'payout', amount: 1200, day: day(3), note: 'تحويل' });
const file = (kind, title, folder, name, size, audience = 'all', gs = [], url = null) => ({ id: uid(), kind, title, folder, note: '', path: url ? null : uid(), name, mime: '', size, url, audience, groups: gs, shown: true, created_at: new Date(Date.now() - int(1, 40) * DAY).toISOString() });
const files = [
  file('html', 'تحضير محادثات A1-A2', 'محادثة', 'gesprek.html', 915120), file('html', 'Geen of niet?', 'جرامر', 'geen-niet.html', 48000),
  file('file', 'Thema 2: De school', 'كتاب A1', 'thema2.pdf', 3400000, 'groups', [groups[0].id, groups[1].id]), file('file', 'Luisteren 3', 'استماع', 'luisteren3.mp3', 5200000, 'groups', [groups[2].id]),
  file('link', 'فيديو النطق: de g en de ch', 'استماع', '', 0, 'all', [], 'https://www.youtube.com/'), file('file', 'خطة شرح A1', 'للانستراكتورز', 'plan-a1.docx', 88000, 'staff'),
];
const MISS = ['ترتيب الجملة', 'النفي', 'الماضي', 'أدوات التعريف', 'om … te', 'حروف الجر'];
const study = [], days = [];
pupils.forEach((p, i) => {
  if (!p.login || i % 7 === 5) return;
  files.filter(f => f.kind === 'html').forEach((f, k) => { if (rnd() < .85 - k * .25) study.push({ file_id: f.id, person_id: p.id, opens: int(1, 8), minutes: int(6, 90), last_at: new Date(Date.now() - int(0, 8) * DAY).toISOString(), pct: int(1, 10) / 10,
    items: k ? [] : [{ k: 't', label: 'مواضيع حضّرها', v: int(1, 14), of: 16 }, { k: 's', label: 'جمل نطقها صح', v: int(0, 50) }], quizzes: Array.from({ length: int(0, 4) }, (_, j) => ({ s: int(9, 20), n: 20, t: Date.now() - (6 - j) * DAY })), misses: Object.fromEntries(Array.from({ length: int(1, 4) }, () => [pick(MISS), int(1, 4)])) }); });
  for (let d = 0; d < 14; d++) if (rnd() < .4) days.push({ person_id: p.id, day: day(d), minutes: int(5, 45) });
});
const requests = [{ id: uid(), kind: 'student', name: 'مصطفى حمدي', phone: '201000020001', level: 'A1', note: 'عايز ميعاد بالليل', created_at: new Date(Date.now() - 5e6).toISOString() }, { id: uid(), kind: 'instructor', name: 'هبة يسري', phone: '201000020002', level: 'هولندي A1-B2', note: '', created_at: new Date(Date.now() - DAY).toISOString() }];
const S = { people: [office, ...teachers, ...pupils], groups, sessions, ledger, files, requests, study, days };

const PAGE = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>Geen of niet?</title><style>body{font:18px/1.7 system-ui;margin:0 auto;padding:24px 20px;max-width:560px;color:#0f2350}h1{font-size:26px;margin:0}button{font:inherit;padding:10px 22px;border:2px solid #21468b;background:#fff;border-radius:4px;margin-inline-end:8px;color:inherit}.y{background:#e1f3e9;border-color:#17774a}.n{background:#fbe8e9;border-color:#ae1c28}fieldset{border:0;border-top:1px solid #c6d8ed;padding:16px 0;margin:0}legend{direction:ltr;font-weight:700;float:right;width:100%;text-align:left;margin-bottom:10px}</style></head><body><h1><bdi>Geen of niet?</bdi></h1><p>درس صغير للتجربة. أي ملف HTML ترفعه هيفتح كده جوه المنصة.</p><div id="q"></div><p id="r" role="status"></p><script>const Q=[['Ik heb ___ auto.','geen'],['Ik kom vandaag ___.','niet'],['Zij drinkt ___ koffie.','geen']];let ok=0,n=0,miss=[];Q.forEach(([t,a])=>{const f=document.createElement('fieldset');f.innerHTML='<legend lang="nl">'+t+'</legend>';['geen','niet'].forEach(w=>{const b=document.createElement('button');b.textContent=w;b.onclick=()=>{[...f.querySelectorAll('button')].forEach(x=>x.disabled=true);n++;if(w===a){ok++;b.className='y'}else{b.className='n';miss.push('النفي')}if(n===Q.length){r.textContent='نتيجتك '+ok+' من '+n+'.';window.MM&&MM.report({quiz:[ok,n],miss,pct:1})}};f.append(b)});q.append(f)})</${'script'}></body></html>`;

/* what home() in the database returns, worked out here */
function homeOf(me) {
  const pupil = me.kind === 'student', mine = S.groups.filter(g => g.open && (pupil ? g.members.includes(me.id) : g.instructor_id === me.id)), ids = mine.map(g => g.id);
  const sees = f => f.shown && (f.audience === 'all' || (f.audience === 'staff' && !pupil) || (f.audience === 'groups' && f.groups.some(g => ids.includes(g))));
  const last = (a, b) => b.day.localeCompare(a.day), crew = mine.flatMap(g => g.members);
  return {
    me: { id: me.id, name: me.name, kind: me.kind, level: me.level },
    groups: mine.map(({ id, name, lang, level, slots, link, note, members, instructor_id }) => ({ id, name, lang, level, slots, link, note,
      ...(pupil ? { instructor: S.people.find(p => p.id === instructor_id)?.name, sessions: S.sessions.filter(s => s.group_id === id && s.att[me.id]).sort(last).map(s => ({ day: s.day, topic: s.topic, minutes: s.minutes, mark: s.att[me.id] })) }
        : { members: S.people.filter(p => members.includes(p.id) && p.status === 'active').map(p => ({ id: p.id, name: p.name })), sessions: S.sessions.filter(s => s.group_id === id).sort(last) }) })),
    files: S.files.filter(sees).map(f => ({ ...f, study: S.study.find(s => s.file_id === f.id && s.person_id === me.id) || null })),
    taught: pupil ? null : S.sessions.filter(s => s.instructor_id === me.id).sort(last).map(s => ({ day: s.day, minutes: s.minutes, group_id: s.group_id })),
    study: pupil ? null : S.study.filter(s => crew.includes(s.person_id)),
  };
}

export function demo(role) {
  const me = role === 'student' ? pupils[0] : role === 'instructor' ? teachers[0] : office;
  let cb = () => {}, inside = true; const saved = {}, blobs = {};
  const set = v => { inside = v; cb(v ? me.id : null); };
  const T = { people: S.people, groups: S.groups, ledger: S.ledger, files: S.files, requests: S.requests };
  const base = { people: () => person('student', '', 0, { login: false, since: iso() }), groups: () => ({ slots: [], link: '', note: '', open: true, members: [], created_at: new Date().toISOString() }), ledger: () => ({ note: '', day: iso() }), files: () => ({ groups: [], shown: true, note: '', folder: '', size: 0, created_at: new Date().toISOString() }) };
  const rest = (table, r) => { const { members, groups: g, ...x } = r; return structuredClone(table === 'groups' ? x : table === 'files' ? x : r); };
  return {
    demo: true, role,
    on(f) { cb = f; setTimeout(() => set(true)); },
    async signIn() { await wait(); set(true); }, async signOut() { set(false); }, newPassword: () => wait(),
    async account(what, b) { await wait(); const p = S.people.find(x => x.id === b.person); if (what === 'remove') { if (p) p.login = false; if (b.request) S.requests.splice(S.requests.findIndex(r => r.id === b.request), 1); } return what === 'hello' ? { name: 'سارة عادل', phone: '201000010010' } : { ok: true, phone: '201000010010' }; },
    who: () => wait({ role: me.kind, id: me.id, name: me.name }), home: () => wait(homeOf(me)), all: () => wait(S),
    async approve(id, kind, grp) { await wait(); const i = S.requests.findIndex(r => r.id === id), r = S.requests.splice(i, 1)[0], p = person(kind, r.name, 0, { phone: r.phone, level: r.level, note: r.note, since: iso() }); S.people.push(p); if (grp) S.groups.find(g => g.id === grp).members.push(p.id); return p.id; },
    invite: () => wait('0123456789abcdef0123456789abcdef'),
    async saveSession(g, d, n, about, marks) { await wait(); let s = S.sessions.find(x => x.group_id === g && x.day === d); const i = S.groups.find(x => x.id === g).instructor_id; if (!s) S.sessions.push(s = { id: uid(), group_id: g, day: d, instructor_id: i, rate: S.people.find(p => p.id === i)?.rate || 0 }); Object.assign(s, { minutes: n, topic: about, att: marks }); return structuredClone(s); },
    async put(table, { id, ...row }) {
      await wait(); const list = T[table]; if (row.phone) { row.phone = phoneOf(row.phone); if (list.some(p => p.phone === row.phone && p.id !== id)) throw { code: '23505' }; }
      let r = id && list.find(x => x.id === id); if (!r) list.push(r = { ...base[table](), id: uid() }); Object.assign(r, row); return rest(table, r);
    },
    async many(table, rows) {
      await wait(); if (table === 'members') rows.forEach(r => { const m = S.groups.find(g => g.id === r.group_id).members; m.includes(r.person_id) || m.push(r.person_id); });
      else if (table === 'file_groups') rows.forEach(r => S.files.find(f => f.id === r.file_id).groups.push(r.group_id)); else return rows.map(r => { const x = { ...base[table](), ...r, id: uid() }; if (x.phone) x.phone = phoneOf(x.phone); T[table].push(x); return rest(table, x); });
      return rows;
    },
    async del(table, m) {
      await wait(); const hit = r => Object.entries(m).every(([k, v]) => Array.isArray(v) ? v.includes(r[k]) : r[k] === v);
      if (table === 'members') { const g = S.groups.find(x => x.id === m.group_id); for (const x of g ? [g] : S.groups) x.members = x.members.filter(p => !hit({ group_id: x.id, person_id: p })); return; }
      if (table === 'file_groups') { const f = S.files.find(x => x.id === m.file_id); if (f) f.groups = []; return; }
      const list = table === 'sessions' ? S.sessions : T[table]; for (let i = list.length; i--;) if (hit(list[i])) list.splice(i, 1);
    },
    async upload(f, path, progress) { for (let i = 1; i <= 5; i++) { await wait(); progress?.(i / 5); } blobs[path] = f; }, unstore: () => wait(),
    url: f => wait(blobs[f.path] ? URL.createObjectURL(blobs[f.path]) : 'about:blank'), async text(f) { await wait(); return blobs[f.path] ? blobs[f.path].text() : PAGE; },
    loadStudy: f => wait(saved[f] || null), async saveStudy(f, data, t) { await wait(); saved[f] = { data, at: t }; }, track: () => wait(),
  };
}
