/* The same functions as backend.js, with invented students. Nothing leaves the page. */
import { DAY, iso } from './ui.js';

let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = a => a[int(0, a.length - 1)];
const now = Date.now();
const wait = v => new Promise(r => setTimeout(() => r(structuredClone(v)), 180));

const groups = [{ id: 'g1', name: 'A1 السبت' }, { id: 'g2', name: 'A1 الأحد' }, { id: 'g3', name: 'A2 برايفت' }];
const lessons = [
  { id: 'hallo', n: 1, title: 'Thema 1: Hallo', sub: 'التعارف والعيلة', level: 'A1', on: true, all: true, groups: [], src: 'repo', v: 1 },
  { id: 'school', n: 2, title: 'Thema 2: De school', sub: 'الكورس والأيام', level: 'A1', on: true, all: true, groups: [], src: 'repo', v: 1 },
  { id: 'geen-niet', n: 3, title: 'Geen of niet?', sub: 'النفي، مع كويز', level: 'A1', on: true, all: true, groups: [], src: 'db', parts: 1, v: 2 },
  { id: 'gesprek', n: 4, title: 'تحضير محادثات A1-A2', sub: 'جمل ومواضيع وبروفة', level: 'A1-A2', on: true, all: false, groups: ['g1', 'g3'], src: 'repo', v: 1 },
  { id: 'callcenter', n: 5, title: '50 كلمة كول سنتر', sub: 'كلمات الشغل', level: 'A2', on: false, all: false, groups: ['g3'], src: 'db', parts: 1, v: 1 },
];
const MISS = ['ترتيب الجملة', 'النفي', 'الماضي: عملت ورحت', 'أدوات التعريف', 'عشان أعمل كذا', 'حروف الجر: مكان ووقت', 'الجمع'];
const NAMES = ['سارة عادل', 'أحمد سامي', 'منة الله خالد', 'كريم فتحي', 'يوسف جمال', 'نورهان علي', 'عمر طارق', 'هدير مصطفى', 'محمد رضا', 'آية حسن', 'مروان شريف', 'ندى إبراهيم'];
const users = [], progress = {};
NAMES.forEach((name, i) => {
  const id = 'd' + i, idle = i === 4 ? 12 : i === 9 ? 99 : int(0, 4);
  users.push({ id, name, phone: '0100000' + String(1000 + i), email: `student${i + 1}@example.com`, hint: '', status: i === 11 ? 'blocked' : 'active',
    groups: [groups[i % 3].id], at: now - int(20, 70) * DAY, okAt: now - int(10, 19) * DAY });
  if (idle === 99) return;
  const D = {}, L = {};
  for (let d = idle; d < 14; d++) if (d === idle || rnd() < .45) D[iso(now - d * DAY)] = int(6, 48);
  lessons.filter(l => l.on && (l.all || l.groups.includes(groups[i % 3].id))).forEach((l, k) => {
    if (k && rnd() < .3) return;
    const w = {};
    for (let j = int(1, 4); j--;) w[pick(MISS)] = int(1, 5);
    L[l.id] = { o: int(1, 9), m: int(8, 90), t: now - (idle + k) * DAY, p: int(1, 10) / 10, w,
      x: l.id === 'gesprek' ? [{ k: 't', label: 'مواضيع جاهزة', v: int(2, 14), of: 16 }, { k: 's', label: 'جمل نطقها صح', v: int(0, 60) }, { k: 'p', label: 'بروفات', v: int(0, 5) }] : [],
      q: Array.from({ length: int(0, 4) }, (_, j) => ({ s: int(9, 20), n: 20, t: now - (idle + 4 - j) * DAY })) };
  });
  progress[id] = { last: now - idle * DAY, D, L, V: { a: { n: 'Android', t: now } } };
});
progress.d2.V = { a: { n: 'Android', t: now }, b: { n: 'Windows', t: now }, c: { n: 'iPhone', t: now }, d: { n: 'Android', t: now } };
users.push(
  { id: 'p1', name: 'بسنت محمود', phone: '01000002001', email: 'student20@example.com', hint: 'مجموعة السبت A1', status: 'pending', groups: [], at: now - 3e6 },
  { id: 'p2', name: 'زياد أشرف', phone: '01000002002', email: 'student21@example.com', hint: '', status: 'pending', groups: [], at: now - DAY });
let box = [{ id: 'kleren', v: 1, title: 'Thema 6: De kleren', sub: 'الهدوم والساعة', level: 'A1', file: '', size: 1 }];

const PAGE = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Geen of niet?</title>
<style>body{font:18px/1.7 system-ui;margin:0;padding:24px 20px;max-width:560px;margin-inline:auto;color:#1d2a2e}h1{font-size:26px;margin:0 0 4px}button{font:inherit;padding:10px 22px;border:2px solid #0b6b4a;background:#fff;border-radius:10px;margin-inline-end:8px;cursor:pointer}.y{background:#dcebe4}.n{background:#f5e4e1;border-color:#a63d33}fieldset{border:0;border-top:1px solid #cdd9d5;padding:18px 0;margin:0}legend{direction:ltr;font-weight:700;float:right;width:100%;text-align:left;margin-bottom:10px}p{margin:0 0 18px}</style></head>
<body><h1><bdi>Geen of niet?</bdi></h1><p>درس صغير للتجربة. جاوب على الأسئلة، وارجع للداشبورد التجريبي تشوف شكل النتايج.</p><div id="q"></div><p id="r" role="status"></p>
<script>const Q=[['Ik heb ___ auto.','geen'],['Ik kom vandaag ___.','niet'],['Zij drinkt ___ koffie.','geen'],['Het boek is ___ duur.','niet']];let ok=0,n=0,miss=[];
Q.forEach(([t,a])=>{const f=document.createElement('fieldset');f.innerHTML='<legend lang="nl">'+t+'</legend>';['geen','niet'].forEach(w=>{const b=document.createElement('button');b.textContent=w;b.onclick=()=>{[...f.querySelectorAll('button')].forEach(x=>x.disabled=true);n++;if(w===a){ok++;b.className='y'}else{b.className='n';miss.push('النفي')}if(n===Q.length){r.textContent='نتيجتك '+ok+' من '+n+'.';localStorage.setItem('best',ok);window.MM&&MM.report({quiz:[ok,n],miss,pct:1})}};f.append(b)});q.append(f)});
if(localStorage.getItem('best'))r.textContent='آخر نتيجة ليك '+localStorage.getItem('best')+' من 4.'</${'script'}></body></html>`;

export function connect(role) {
  let cb = () => {}, user = null, me = null;
  const states = {}, mine = { last: now, D: {}, V: {}, L: { hallo: { o: 4, m: 52, t: now - DAY, p: 1 }, school: { o: 2, m: 21, t: now - 3 * DAY, p: .4 } } };
  const set = u => { user = u; cb(user); };
  return {
    demo: true,
    onUser(f) { cb = f; set(role === 'admin' ? { uid: 't', email: 'teacher@example.com' } : user); },
    async signIn(email) { await wait(); me = { name: 'سارة عادل', status: 'active', groups: ['g1'], email }; set({ uid: 'me', email }); },
    async signUp(email) { await wait(); me = null; set({ uid: 'me', email }); },
    async signOut() { me = null; set(null); },
    sendReset: () => wait(), resetEmail: () => wait('student@example.com'), finishReset: () => wait(), changePassword: () => wait(),
    me: () => wait(me),
    async join(d) { await wait(); me = { ...d, status: 'pending', groups: [] }; setTimeout(() => { if (me) me = { ...me, status: 'active', groups: ['g1'] }; }, 6000); },
    lessons: () => wait(lessons.filter(l => l.on)),
    progress: () => wait(mine),
    html: () => wait(PAGE),
    state: id => wait(states[id] || null),
    async saveState(id, d, c) { await wait(); states[id] = { d, c }; },
    async track(id, t) {
      const L = mine.L[id] ??= { o: 0, m: 0 };
      L.t = Date.now(); if (t.open) L.o++; if (t.min) L.m += t.min; if (t.pct != null) L.p = t.pct;
    },
    admin: {
      claimed: () => wait(true), claim: () => wait(), is: () => wait(role === 'admin'),
      load: () => wait({ users, progress, lessons, groups, inbox: box }),
      async setUser(id, d) { await wait(); Object.assign(users.find(u => u.id === id), d); },
      async removeUser(id) { await wait(); users.splice(users.findIndex(u => u.id === id), 1); delete progress[id]; },
      async saveGroups(g) { await wait(); groups.splice(0, 99, ...g); },
      async setLesson(id, d) { await wait(); Object.assign(lessons.find(l => l.id === id), d); },
      async order(ids) { await wait(); ids.forEach((id, i) => { lessons.find(l => l.id === id).n = i + 1; }); },
      async publishInbox(it, d) { await wait(); lessons.push({ id: it.id, ...d, src: 'repo', v: it.v }); },
      async upload(id, html, d, old) {
        await wait();
        const L = { id, ...d, src: 'db', parts: 1, v: (old?.v || 0) + 1 };
        old ? Object.assign(lessons.find(l => l.id === id), L) : lessons.push(L);
      },
      async removeLesson(L) { await wait(); lessons.splice(lessons.findIndex(l => l.id === L.id), 1); box = box.filter(i => i.id !== L.id); },
      security: () => wait({ version: true, locked: true }),
    },
  };
}
