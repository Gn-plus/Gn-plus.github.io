/* The same functions as api.js with made-up people. Nothing leaves the page. */
import { DAY, iso, dayFrom, phoneOf } from './ui.js';
import { lessonsOn } from './shared.js';
import { weekOf, shift } from './agenda.js';

let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), pick = a => a[int(0, a.length - 1)];
const uid = () => Array.from({ length: 32 }, () => (rnd() * 16 | 0).toString(16)).join('').replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5');
const day = n => dayFrom(-n);
const wait = v => new Promise(r => setTimeout(() => r(v === undefined ? undefined : structuredClone(v)), 120));

/* academies that do not exist, each with a sign of its own */
const badge = (w, text, c, mark) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} 60" width="${w * 4}" height="240">${mark}<text x="62" y="41" font-family="Georgia,serif" font-weight="700" font-size="31" fill="${c}">${text}</text></svg>`)}`;
const kindOfAccount = (slug, name, color, more) => ({ id: uid(), slug, name, color, logo: null, plain: false, listed: true, open: false, codes: '', pay: 0, pos: 0, created_at: new Date(Date.now() - 3e9).toISOString(), ...more });
const academies = [
  kindOfAccount('student', 'طلاب عاديين', '#50658C', { plain: true, pay: 400 }), kindOfAccount('gn', 'GN+', '#21468B', { codes: 'gn', pos: 1 }),
  kindOfAccount('tulp', 'Tulp', '#B3264A', { codes: 'tu', pay: 200, pos: 2, logo: badge(136, 'Tulp', '#B3264A', '<path d="M29 34C15 34 11 22 13 8c6 2 9 5 11 9 1-6 3-10 5-13 2 3 4 7 5 13 2-4 5-7 11-9 2 14-2 26-16 26zM29 34v22" fill="#B3264A" stroke="#B3264A" stroke-width="3" stroke-linejoin="round"/><path d="M29 54c-8 0-13-4-14-12M29 54c8 0 13-4 14-12" fill="none" stroke="#17774A" stroke-width="4" stroke-linecap="round"/>') }),
  kindOfAccount('duin', 'Duin', '#B4500F', { codes: 'du', pay: 250, pos: 3, logo: badge(140, 'Duin', '#B4500F', '<circle cx="38" cy="18" r="10" fill="#F58220"/><path d="M2 52c10-22 24-24 34-8 5-8 12-10 20 8z" fill="#B4500F"/>') }),
  kindOfAccount('molen', 'Molen', '#0B7A75', { codes: 'mo8', pay: 200, pos: 4 }),
], [PLAIN, GN, TULP, DUIN, MOLEN] = academies;

const person = (kind, name, i, more) => ({ id: uid(), kind, status: 'active', name, phone: '2010000' + String(10000 + i), email: '', level: '', rate: 0, note: '', since: day(int(20, 160)), created_at: new Date(Date.now() - 2e9).toISOString(), login: true, invited: null, academy_id: PLAIN.id, seen_at: new Date(Date.now() - int(0, 5) * DAY).toISOString(), code: kind === 'student' ? String(1000 + (i * 7919 + 4321) % 9000) : null, ...more });
const office = person('admin', 'محمود الأسواني', 0);
const teachers = [['ريهام سعيد', 'هولندي A1-B1', 200], ['كريم نبيل', 'هولندي A1-A2', 180], ['سلمى فؤاد', 'ألماني A1-A2', 190]].map(([n, l, r], i) => person('instructor', n, i + 1, { level: l, rate: r, login: i < 2 }));
const NAMES = 'سارة عادل,أحمد سامي,منة خالد,كريم فتحي,يوسف جمال,نورهان علي,عمر طارق,هدير مصطفى,محمد رضا,آية حسن,مروان شريف,ندى إبراهيم,حسام وليد,ريم أشرف,زياد ماهر,بسنت كمال,عبد الله صبري,دينا هشام,مازن أيمن,شهد ياسر,أمنية ربيع,طه محمود'.split(',');
const pupils = NAMES.map((n, i) => person('student', n, i + 10, { academy_id: (i < 7 ? GN : i < 10 ? TULP : i < 13 ? DUIN : i < 18 ? GN : i < 20 ? MOLEN : PLAIN).id, level: i < 13 ? 'A1' : 'A2', login: i % 5 !== 4, invited: i % 10 === 4 ? new Date(Date.now() - 2 * DAY).toISOString() : null, forgot_at: i === 3 ? new Date(Date.now() - 36e5).toISOString() : null, fingers: i % 3 ? 0 : 1, status: i === 11 ? 'paused' : 'active' }));
const slot = (d, t, m = 120) => ({ d, t, m }), today = new Date().getDay();
const group = (name, lang, level, who, slots, list) => ({ id: uid(), name, lang, level, instructor_id: who.id, slots, link: 'https://zoom.us/j/0000000000', note: '', open: true, academy_id: GN.id, moves: [], created_at: new Date(Date.now() - 60 * DAY).toISOString(), members: list.map(p => p.id) });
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
const course = (title, lang, level, about, names, gs) => ({ id: uid(), title, lang, level, about, units: names.map((t, i) => ({ id: 'u' + (i + 1), t })), audience: 'groups', groups: gs.map(g => g.id), academies: [], people: [], shown: true, pos: 0, created_at: new Date(Date.now() - 50 * DAY).toISOString() });
const courses = [
  course('هولندي A1', 'nl', 'A1', 'Taal Compleet A1 مع تمارين ومحادثات', ['Thema 1: Hallo', 'Thema 2: De school', 'Thema 3: Wonen', 'Thema 4: Eten en drinken'], groups.slice(0, 2)),
  course('هولندي A2 كول سنتر', 'nl', 'A2', 'كلمات ومكالمات لشغل الكول سنتر', ['Thema 1: Verhuizen', 'Thema 2: Nederland', 'Aan de telefoon'], [groups[2]]),
  course('ألماني A1', 'de', 'A1', '', ['Lektion 1: Hallo!', 'Lektion 2: Meine Familie'], [groups[3]]),
];
const at = {}, file = (c, unit, kind, title, name, size, more) => { const k = (c?.id || '') + unit; return { id: uid(), kind, title, folder: '', note: '', path: kind === 'link' ? null : uid(), name, mime: '', size, url: null, audience: 'all', groups: [], academies: [], course_id: c?.id ?? null, unit: unit && 'u' + unit, pos: at[k] = (at[k] || 0) + 1, shown: true, created_at: new Date(Date.now() - int(11, 40) * DAY).toISOString(), ...more }; };
const [A1, A2, DE] = courses, YT = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const files = [
  file(A1, 1, 'html', 'Hallo, ik ben…', 'thema1-hallo.html', 915120), file(A1, 1, 'file', 'Woordenlijst Thema 1', 'thema1-woorden.pdf', 1400000), file(A1, 1, 'file', 'Luisteren 1', 'luisteren1.mp3', 5200000),
  file(A1, 2, 'html', 'Geen of niet?', 'geen-niet.html', 48000), file(A1, 2, 'file', 'De school', 'thema2.pdf', 3400000), file(A1, 2, 'link', 'فيديو النطق: de g en de ch', '', 0, { url: YT }), file(A1, 2, 'file', 'إجابات Thema 2', 'antwoorden2.docx', 88000, { audience: 'staff' }),
  file(A1, 3, 'html', 'Mijn huis', 'thema3-wonen.html', 120000), file(A1, 3, 'file', 'صور البيت', 'huis.jpg', 820000), file(A1, 4, 'html', 'In het restaurant', 'thema4.html', 96000, { created_at: new Date(Date.now() - DAY).toISOString() }),
  file(A2, 1, 'html', 'Verhuizen', 'a2-thema1.html', 220000), file(A2, 2, 'file', 'Nederland', 'a2-thema2.pdf', 2100000), file(A2, 3, 'html', '50 woorden voor het callcenter', 'callcenter.html', 310000), file(A2, 3, 'file', 'مكالمة عميل زعلان', 'gesprek.mp3', 4100000),
  file(DE, 1, 'html', 'Hallo! Ich bin…', 'lektion1.html', 180000), file(DE, 2, 'file', 'Meine Familie', 'lektion2.pdf', 900000),
  file(null, '', 'html', 'تحضير محادثات A1-A2', 'gesprek.html', 915120, { audience: 'all' }), file(null, '', 'file', 'خطة شرح A1', 'plan-a1.docx', 88000, { audience: 'staff' }),
];
const MISS = ['ترتيب الجملة', 'النفي', 'الماضي', 'أدوات التعريف', 'om … te', 'حروف الجر'];
const study = [], days = [];
pupils.forEach((p, i) => {
  if (!p.login || i % 7 === 5) return;
  const open = files.filter(f => f.audience !== 'staff' && (!f.course_id || courses.find(c => c.id === f.course_id).groups.some(g => groups.find(x => x.id === g).members.includes(p.id))));
  open.forEach((f, k) => { if (rnd() > .95 - k * .11) return; const html = f.kind === 'html', pct = html ? Math.min(10, int(3, 14)) / 10 : null;
    study.push({ file_id: f.id, person_id: p.id, opens: int(1, 8), minutes: html ? int(6, 70) : int(0, 12), last_at: new Date(Date.now() - int(0, 8) * DAY).toISOString(), pct, finished: html ? pct >= 1 : rnd() < .6,
      items: f.course_id ? [] : [{ k: 't', label: 'مواضيع حضّرها', v: int(1, 14), of: 16 }, { k: 's', label: 'جمل نطقها صح', v: int(0, 50) }], quizzes: html ? Array.from({ length: int(0, 3) }, (_, j) => ({ s: int(9, 20), n: 20, t: Date.now() - (6 - j) * DAY })) : [], misses: html ? Object.fromEntries(Array.from({ length: int(1, 3) }, () => [pick(MISS), int(1, 4)])) : {} }); });
  for (let d = 0; d < 14; d++) if (rnd() < .4 && i) days.push({ person_id: p.id, day: day(d), minutes: int(5, 45) });
  if (!i) [[1, 26], [2, 18], [3, 41], [5, 12], [6, 33], [8, 20], [10, 15], [16, 20], [23, 12], [31, 9], [44, 10], [58, 6], [66, 8], [73, 5]].forEach(([d, minutes]) => days.push({ person_id: p.id, day: day(d), minutes }));      // the one whose screens are shown to everybody
});
courses[1].academies = [TULP.id]; courses[0].people = [{ id: pupils[20].id, until: dayFrom(12) }];
/* a week of somebody who teaches in many places */
const sat = weekOf(iso()), event = (title, a, n, t, m, more) => ({ id: uid(), title, academy_id: a?.id ?? null, day: shift(sat, n - 28), t, m, mode: '', link: '', place: '', note: '', rule: null, skip: [], alarm: 30, uid: null, created_at: new Date(Date.now() - 3e9).toISOString(), ...more }), weekly = (...d) => ({ rule: { f: 'w', n: 1, d } }), room = { mode: 'on', link: 'https://zoom.us/j/1111111111' };
const events = [
  event('Tu.A1.Online', TULP, 0, '13:00', 120, { ...weekly(6, 1), ...room }), event('Tu.A2.On', TULP, 1, '16:00', 120, { ...weekly(0, 2), ...room }), event('Du.B1.On', DUIN, 2, '13:00', 120, { ...weekly(1, 4), ...room }),
  event('Mo8 Off', MOLEN, 3, '12:00', 120, { ...weekly(2), mode: 'off', place: 'الدقي، الدور التالت' }), event('B1 مكثف', PLAIN, 5, '15:00', 120, { ...weekly(4, 0), ...room }), event('جيم', null, 3, '09:30', 60, weekly(2, 4)),
  event('كشف سنان', null, 28 + ((today + 3) % 7), '18:30', 45, { alarm: 120, place: 'شارع التحرير' }), event('أجازة رأس السنة', null, 42, null, 1440, { alarm: null }),
];
const news = [{ id: uid(), text: 'الأسبوع الجاي مراجعة على Thema 1 و2، والامتحان يوم الخميس.', audience: 'all', groups: [], academies: [], until: dayFrom(6), created_at: new Date(Date.now() - DAY).toISOString() }, { id: uid(), text: 'اتفقنا: ملف المكالمات يخلص قبل حصة السبت.', audience: 'groups', groups: [groups[2].id], academies: [TULP.id], until: null, created_at: new Date(Date.now() - 4 * DAY).toISOString() }];
const requests = [{ id: uid(), kind: 'student', academy_id: TULP.id, name: 'مصطفى حمدي', phone: '201000020001', level: 'A1', note: 'عايز ميعاد بالليل', created_at: new Date(Date.now() - 5e6).toISOString() }, { id: uid(), kind: 'instructor', academy_id: PLAIN.id, name: 'هبة يسري', phone: '201000020002', level: 'هولندي A1-B2', note: '', created_at: new Date(Date.now() - DAY).toISOString() }];
const S = { people: [office, ...teachers, ...pupils], groups, sessions, ledger, courses, files, requests, study, days, academies, events, news, settings: { academies: true }, push: false };

/* three real pages */
function paper() {
  const put = n => `BT /F1 26 Tf 60 760 Td (Thema 1, bladzijde ${n}) Tj ET ` + ['Hallo, ik ben Mayar.', 'Hoe heet jij?', 'Ik kom uit Egypte.', 'Waar woon je?', 'Ik woon in Giza.'].map((t, i) => `BT /F1 17 Tf 60 ${700 - i * 38} Td (${i + 1}. ${t}) Tj ET`).join(' ');
  const all = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[4 0 R 6 0 R 8 0 R]/Count 3>>', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>', ...[1, 2, 3].flatMap(n => [`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R>>>>/Contents ${3 + n * 2} 0 R>>`, `<</Length ${put(n).length}>>stream\n${put(n)}\nendstream`])];
  let out = '%PDF-1.4\n'; const at = all.map((o, i) => { const p = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; }), x = out.length;
  out += `xref\n0 ${all.length + 1}\n0000000000 65535 f \n${at.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size ${all.length + 1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
  return new Blob([out], { type: 'application/pdf' });
}
/* something to look at and to hear */
function sample(f) {
  if (/jpg$/.test(f.name)) return new Blob(['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="800" height="600"><rect width="400" height="300" fill="#E3EDF8"/><path d="M110 270V130l90-80 90 80v140z" fill="#fff" stroke="#21468B" stroke-width="6" stroke-linejoin="round"/><path d="M180 270v-70h40v70M140 150h32v32h-32zM228 150h32v32h-32z" fill="#C6D8ED" stroke="#21468B" stroke-width="5"/><path d="M0 270h400v30H0z" fill="#21468B"/></svg>'], { type: 'image/svg+xml' });
  if (/pdf$/.test(f.name)) return paper();
  if (!/mp3$/.test(f.name)) return new Blob(['<!doctype html><meta charset="utf-8"><body style="font:20px system-ui;padding:24px" dir="rtl">هنا بيفتح الملف نفسه.'], { type: 'text/html' });
  const rate = 8000, notes = [392, 440, 494, 587], n = rate * 2, b = new DataView(new ArrayBuffer(44 + n)), text = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  text(0, 'RIFF'); b.setUint32(4, 36 + n, true); text(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, rate, true); b.setUint32(28, rate, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); text(36, 'data'); b.setUint32(40, n, true);
  for (let i = 0; i < n; i++) { const k = i / n * 4, p = k % 1; b.setUint8(44 + i, 128 + 60 * Math.sin(2 * Math.PI * notes[k | 0] * i / rate) * Math.min(1, p * 12) * (1 - p)); }
  return new Blob([b], { type: 'audio/wav' });
}
const PAGE = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>Geen of niet?</title><style>body{font:18px/1.7 system-ui;margin:0 auto;padding:24px 20px;max-width:560px;color:#0f2350}h1{font-size:26px;margin:0}button{font:inherit;padding:10px 22px;border:2px solid #21468b;background:#fff;border-radius:4px;margin-inline-end:8px;color:inherit}.y{background:#e1f3e9;border-color:#17774a}.n{background:#fbe8e9;border-color:#ae1c28}fieldset{border:0;border-top:1px solid #c6d8ed;padding:16px 0;margin:0}legend{direction:ltr;font-weight:700;float:right;width:100%;text-align:left;margin-bottom:10px}</style></head><body><h1><bdi>Geen of niet?</bdi></h1><p>درس صغير للتجربة. أي ملف HTML ترفعه هيفتح كده جوه المنصة.</p><div id="q"></div><p id="r" role="status"></p><script>const Q=[['Ik heb ___ auto.','geen'],['Ik kom vandaag ___.','niet'],['Zij drinkt ___ koffie.','geen']];let ok=0,n=0,miss=[];Q.forEach(([t,a])=>{const f=document.createElement('fieldset');f.innerHTML='<legend lang="nl">'+t+'</legend>';['geen','niet'].forEach(w=>{const b=document.createElement('button');b.textContent=w;b.onclick=()=>{[...f.querySelectorAll('button')].forEach(x=>x.disabled=true);n++;if(w===a){ok++;b.className='y'}else{b.className='n';miss.push('النفي')}if(n===Q.length){r.textContent='نتيجتك '+ok+' من '+n+'.';window.MM&&MM.report({quiz:[ok,n],miss,pct:1})}};f.append(b)});q.append(f)})</${'script'}></body></html>`;

/* what home() in the database returns, worked out here */
const flag = k => typeof S.settings[k] === 'boolean' ? S.settings[k] : ['join_student', 'join_instructor', 's_lessons', 's_attendance', 's_results', 'i_results'].includes(k);
const cardOf = id => { const a = S.academies.find(x => x.id === id); return a && { id: a.id, slug: a.slug, name: a.name, color: a.color, plain: a.plain, logo: a.logo }; };
function homeOf(me) {
  const pupil = me.kind === 'student', mine = S.groups.filter(g => g.open && (pupil ? g.members.includes(me.id) : g.instructor_id === me.id)), ids = mine.map(g => g.id), crew = mine.flatMap(g => g.members), ac = pupil ? [me.academy_id] : S.people.filter(p => crew.includes(p.id)).map(p => p.academy_id);
  const alone = x => (x.people || []).find(y => (pupil ? y.id === me.id : crew.includes(y.id)) && (!y.until || y.until >= iso())), inner = x => x.audience === 'groups' && (x.academies.some(a => ac.includes(a)) || x.groups.some(g => ids.includes(g)));
  const lets = x => x.shown && (x.audience === 'all' || (x.audience === 'staff' && !pupil) || inner(x) || (x.audience !== 'staff' && !!alone(x))), C = id => S.courses.find(c => c.id === id), sees = f => lets(f) && (!f.course_id || lets(C(f.course_id)));
  const last = (a, b) => b.day.localeCompare(a.day), lessons = !pupil || flag('s_lessons'), came = !pupil || flag('s_attendance'), results = flag(pupil ? 's_results' : 'i_results'), earned = l => l.reduce((a, x) => a + x.minutes / 60 * x.rate, 0), taught = S.sessions.filter(s => s.instructor_id === me.id);
  return {
    me: { id: me.id, name: me.name, kind: me.kind, level: me.level, academy: pupil ? cardOf(me.academy_id) : null }, show: { lessons, attendance: came, results },
    balance: pupil && flag('s_balance') ? S.ledger.filter(l => l.person_id === me.id).reduce((a, l) => a + (l.type === 'due' ? l.amount : l.type === 'payment' ? -l.amount : 0), 0) : null,
    pay: !pupil && flag('i_pay') ? { month: earned(taught.filter(s => s.day.startsWith(iso().slice(0, 7)))), left: earned(taught) - S.ledger.filter(l => l.person_id === me.id && l.type === 'payout').reduce((a, l) => a + l.amount, 0) } : null,
    groups: mine.map(({ id, name, lang, level, slots, moves, link, note, members, instructor_id, academy_id }) => ({ id, name, lang, level, slots: lessons ? slots : [], moves: lessons ? moves : [], link: lessons ? link : '',
      ...(pupil ? { instructor: S.people.find(p => p.id === instructor_id)?.name, sessions: came ? S.sessions.filter(s => s.group_id === id && s.att[me.id]).sort(last).map(s => ({ day: s.day, topic: s.topic, minutes: s.minutes, mark: s.att[me.id] })) : [] }
        : { note, academy: cardOf(academy_id), members: S.people.filter(p => members.includes(p.id) && p.status === 'active').map(p => ({ id: p.id, name: p.name, ...(flag('i_phones') ? { phone: p.phone } : {}) })), sessions: S.sessions.filter(s => s.group_id === id).sort(last) }) })),
    courses: S.courses.filter(lets).map(c => ({ id: c.id, title: c.title, lang: c.lang, level: c.level, about: c.about, units: c.units, staff: !pupil && c.audience === 'staff', until: pupil && c.audience === 'groups' && !inner(c) ? alone(c)?.until ?? null : null })),
    files: S.files.filter(sees).map(f => { const t = S.study.find(s => s.file_id === f.id && s.person_id === me.id); return { ...f, staff: !pupil && f.audience === 'staff', study: t ? { ...t, ...(results ? {} : { quizzes: [], misses: {} }) } : null }; }),
    news: S.news.filter(n => (!n.until || n.until >= iso()) && (n.audience === 'all' || (n.audience === 'staff' && !pupil) || (n.audience === 'groups' && (n.academies.some(a => ac.includes(a)) || n.groups.some(g => ids.includes(g)))))).map(({ id, text, created_at }) => ({ id, text, created_at })),
    taught: pupil ? null : taught.sort(last).map(s => ({ day: s.day, minutes: s.minutes, group_id: s.group_id })),
    days: pupil ? S.days.filter(d => d.person_id === me.id).map(d => ({ day: d.day, minutes: d.minutes })) : null,
    pdays: pupil ? null : results ? S.days.filter(d => crew.includes(d.person_id)) : [],
    study: pupil ? null : results ? S.study.filter(s => crew.includes(s.person_id)) : [],
    events: pupil ? null : me.id === office.id ? S.events : S.mine ||= [], push: false,
  };
}

export function demo(role) {
  const me = role === 'student' ? pupils[0] : role === 'instructor' ? teachers[0] : office;
  let cb = () => {}; const saved = {}, blobs = {};
  const set = v => cb(v ? me.id : null);
  const T = { people: S.people, groups: S.groups, ledger: S.ledger, courses: S.courses, files: S.files, requests: S.requests, academies: S.academies, news: S.news, get events() { return me.id === office.id ? S.events : S.mine ||= []; } };
  const base = { people: () => person('student', '', 0, { login: false, since: iso(), seen_at: null }), academies: () => kindOfAccount('', '', '#21468B'), news: () => ({ groups: [], academies: [], until: null, created_at: new Date().toISOString() }), events: () => ({ academy_id: null, t: null, m: 60, mode: '', link: '', place: '', note: '', rule: null, skip: [], alarm: null, uid: null }), groups: () => ({ moves: [], academy_id: GN.id, slots: [], link: '', note: '', open: true, members: [], created_at: new Date().toISOString() }), ledger: () => ({ note: '', day: iso() }), courses: () => ({ groups: [], academies: [], people: [], units: [], about: '', shown: true, pos: 0, created_at: new Date().toISOString() }), files: () => ({ groups: [], academies: [], shown: true, note: '', folder: '', size: 0, course_id: null, unit: '', pos: 0, created_at: new Date().toISOString() }) };
  const rest = (table, r) => { const { members, people, groups: g, person_id, ...x } = r; return structuredClone(table === 'news' ? { ...x, groups: g } : table === 'ledger' ? { ...x, person_id } : x); };
  const saw = (f, more) => { let s = S.study.find(x => x.file_id === f && x.person_id === me.id); if (!s) S.study.push(s = { file_id: f, person_id: me.id, opens: 0, minutes: 0, pct: null, finished: false, items: [], quizzes: [], misses: {} }); more(s); s.last_at = new Date().toISOString(); };
  return {
    demo: true, role,
    on(f) { cb = f; setTimeout(() => set(true)); },
    async signIn() { await wait(); set(true); }, async signOut() { set(false); }, newPassword: () => wait(),
    async account(what, b) { await wait(); const p = S.people.find(x => x.id === b.person); if (what === 'remove') { if (p) p.login = false; if (b.request) S.requests.splice(S.requests.findIndex(r => r.id === b.request), 1); } if (what === 'set' && p) { p.login = true; p.invited = null; } return what === 'hello' ? { name: 'سارة عادل', phone: '201000010010' } : { ok: true, phone: '201000010010' }; },
    who: () => wait({ role: me.kind, id: me.id, name: me.name, academy: me.kind === 'student' ? cardOf(me.academy_id) : null }), peek: id => wait(homeOf(S.people.find(p => p.id === id))), myCode: () => wait(me.code || null),
    door: want => wait({ academies: S.academies.filter(a => (a.listed || a.slug === want) && (a.plain || a === GN || a.open || flag('academies'))).map(a => cardOf(a.id)), join: { student: flag('join_student'), instructor: flag('join_instructor') }, office: { name: S.settings.office_name, phone: S.settings.office_phone, hello: S.settings.hello } }), home: () => wait(homeOf(me)), all: () => wait({ ...S, spent: Object.fromEntries(pupils.map(p => { const m = S.days.filter(d => d.person_id === p.id).reduce((n, d) => n + d.minutes, 0); return [p.id, { 30: m, 90: m }]; })) }),
    async approve(id, kind, grp) { await wait(); const i = S.requests.findIndex(r => r.id === id), r = S.requests.splice(i, 1)[0], p = person(kind, r.name, 0, { phone: r.phone, level: r.level, note: r.note, since: iso(), academy_id: r.academy_id, seen_at: null }); S.people.push(p); if (grp) S.groups.find(g => g.id === grp).members.push(p.id); return p.id; },
    async invite(id) { await wait(); S.people.find(p => p.id === id).invited = new Date().toISOString(); return '0123456789abcdef0123456789abcdef'; },
    async patch(table, ids, row) { await wait(); return T[table].filter(x => ids.includes(x.id)).map(x => rest(table, Object.assign(x, row))); },
    async arrange(ids) { await wait(); ids.forEach((id, i) => { S.files.find(f => f.id === id).pos = i + 1; }); },
    async saveSession(g, d, n, about, marks) { await wait(); let s = S.sessions.find(x => x.group_id === g && x.day === d); const i = S.groups.find(x => x.id === g).instructor_id; if (!s) S.sessions.push(s = { id: uid(), group_id: g, day: d, instructor_id: i, rate: S.people.find(p => p.id === i)?.rate || 0 }); Object.assign(s, { minutes: n, topic: about, att: marks }); return structuredClone(s); },
    async put(table, { id, ...row }) {
      await wait(); if (table === 'settings') { S.settings = row.data; return { data: row.data }; } const list = T[table]; if (row.phone) { row.phone = phoneOf(row.phone); if (list.some(p => p.phone === row.phone && p.id !== id)) throw { code: '23505' }; }
      let r = id && list.find(x => x.id === id); if (!r) list.push(r = { ...base[table](), id: uid() }); Object.assign(r, row); if (table === 'people' && r.kind === 'student' && !r.code) { let c; do c = String(1000 + Math.floor(Math.random() * 9000)); while (list.some(p => p.code === c)); r.code = c; } return rest(table, r);
    },
    async many(table, rows) {
      await wait(); if (table === 'members') rows.forEach(r => { const m = S.groups.find(g => g.id === r.group_id).members; m.includes(r.person_id) || m.push(r.person_id); });
      else if (table === 'file_groups') rows.forEach(r => S.files.find(f => f.id === r.file_id).groups.push(r.group_id)); else if (table === 'course_people') rows.forEach(r => { const l = S.courses.find(c => c.id === r.course_id).people; l.some(x => x.id === r.person_id) || l.push({ id: r.person_id, until: r.until }); }); else if (table === 'course_groups') rows.forEach(r => { const g = S.courses.find(c => c.id === r.course_id).groups; g.includes(r.group_id) || g.push(r.group_id); }); else return rows.map(r => { const x = { ...base[table](), ...r, id: uid() }; if (x.phone) x.phone = phoneOf(x.phone); T[table].push(x); return rest(table, x); });
      return rows;
    },
    async del(table, m) {
      await wait(); const hit = r => Object.entries(m).every(([k, v]) => Array.isArray(v) ? v.includes(r[k]) : r[k] === v);
      if (table === 'members') { const g = S.groups.find(x => x.id === m.group_id); for (const x of g ? [g] : S.groups) x.members = x.members.filter(p => !hit({ group_id: x.id, person_id: p })); return; }
      if (table === 'file_groups') { const f = S.files.find(x => x.id === m.file_id); if (f) f.groups = []; return; }
      if (table === 'course_groups') { const c = S.courses.find(x => x.id === m.course_id); if (c) c.groups = m.group_id ? c.groups.filter(g => g !== m.group_id) : []; return; }
      if (table === 'course_people') { const c = S.courses.find(x => x.id === m.course_id); c.people = c.people.filter(x => ![m.person_id].flat().includes(x.id)); return; }
      if (table === 'academies') { S.people.forEach(p => { if (p.academy_id === m.id) p.academy_id = PLAIN.id; }); S.groups.forEach(g => { if (g.academy_id === m.id) g.academy_id = PLAIN.id; }); [...S.courses, ...S.files, ...S.news].forEach(x => { x.academies = x.academies.filter(a => a !== m.id); }); S.events.forEach(e => { if (e.academy_id === m.id) e.academy_id = null; }); }
      if (table === 'courses') for (let i = S.files.length; i--;) if (S.files[i].course_id === m.id) S.files.splice(i, 1);
      const list = table === 'sessions' ? S.sessions : T[table]; for (let i = list.length; i--;) if (hit(list[i])) list.splice(i, 1);
    },
    async upload(f, path, progress) { for (let i = 1; i <= 5; i++) { await wait(); progress?.(i / 5); } blobs[path] = f; }, unstore: () => wait(),
    async markDone(f, yes) { await wait(); saw(f, s => { s.finished = yes; }); },
    async practise(n) { await wait(); const d = S.days.find(x => x.person_id === me.id && x.day === iso()); if (d) d.minutes += n; else S.days.push({ person_id: me.id, day: iso(), minutes: n }); },
    number: () => '+201000010001', async part(f) { await wait(); return { data: await (blobs[f.path] || sample(f)).arrayBuffer(), whole: true }; },
    url: f => wait(URL.createObjectURL(blobs[f.path] || sample(f))), async text(f) { await wait(); return blobs[f.path] ? blobs[f.path].text() : PAGE; },
    loadStudy: f => wait(saved[f] || null), async saveStudy(f, data, t) { await wait(); saved[f] = { data, at: t }; }, 
    async track(f, t) { await wait(); if (me.kind === 'student') saw(f, s => { s.opens += t.open ? 1 : 0; s.minutes += t.min || 0; if (t.pct != null) { s.pct = t.pct; s.finished ||= t.pct >= 1; } if (t.quiz) s.quizzes.push(...t.quiz); for (const k in t.miss) s.misses[k] = (s.misses[k] || 0) + t.miss[k]; }); },
  };
}
