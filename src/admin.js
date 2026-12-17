/* The teacher's dashboard: who asked to join, who is studying, which lessons are open to whom. */
import { connect, root } from './backend.js';
import { connect as demo } from './demo.js';
import { show } from './viewer.js';
import {
  $, h, mount, field, chips, sheet, ask, busy, toast, errText, copy, icon, node, header, footer, link, wa, ltr,
  ago, mins, count, students, DAY, iso, dayName, limit, nm,
} from './ui.js';

const app = $('#app');
const isDemo = new URLSearchParams(location.search).has('demo');
const B = isDemo ? demo('admin') : window.MM_CONFIG ? connect(window.MM_CONFIG) : null;
const A = B?.admin;
const LEVELS = ['A1', 'A1-A2', 'A2', 'B1', 'B2', 'C1'];
let S, tab = 'students', group = '', find = '', hold = false, guard = null;

/* ---- numbers ---- */
const prog = u => S.progress[u.id] || {};
const days = n => Array.from({ length: n }, (_, i) => Date.now() - (n - 1 - i) * DAY);
const spent = (p, n) => days(n).reduce((a, t) => a + (p.D?.[iso(t)] || 0), 0);
const sorted = () => [...S.lessons].sort((a, b) => (a.n || 99) - (b.n || 99));
const opensFor = u => sorted().filter(l => l.on && (l.all || l.groups?.some(g => u.groups?.includes(g))));
const gname = id => S.groups.find(g => g.id === id)?.name;
const gnames = ids => (ids || []).map(gname).filter(Boolean).join('، ');
const best = q => (q || []).filter(x => x.n).sort((a, b) => b.s / b.n - a.s / a.n || b.n - a.n)[0];
function mistakes(list) {
  const m = {};
  for (const p of list) for (const l of Object.values(p.L || {})) for (const [k, n] of Object.entries(l.w || {})) m[k] = (m[k] || 0) + n;
  return Object.entries(m).sort((a, b) => b[1] - a[1]);
}

/* ---- charts ---- */
function activity(values) {                          // [[time, minutes], ...] oldest first
  const top = Math.max(...values.map(v => v[1]), 1), all = values.reduce((a, v) => a + v[1], 0);
  const read = h('p.read', { 'aria-live': 'polite' });
  const rest = () => mount(read, all ? ['المجموع ', h('b', null, mins(all))] : 'مفيش مذاكرة في المدة دي.');
  const tell = ([t, m]) => mount(read, dayName(t), ': ', h('b', null, m ? mins(m) : 'مفيش'));
  rest();
  return h('div', null, read,
    h('div.cols', { onmouseleave: rest }, values.map(v => h('button', {
      type: 'button', 'aria-label': `${dayName(v[0])}: ${v[1] ? mins(v[1]) : 'مفيش'}`,
      onmouseenter: () => tell(v), onfocus: () => tell(v), onclick: () => tell(v), onblur: rest,
    }, h('i', { vars: { v: v[1] / top } })))),
    h('div.axis', { 'aria-hidden': 'true' }, h('span', null, 'من أسبوعين'), h('span', null, 'النهارده')),
    all > 0 && h('details.tbl', null, h('summary', null, 'اعرضها جدول'), h('table', null,
      h('tr', null, h('th', null, 'اليوم'), h('th', null, 'المذاكرة')),
      [...values].reverse().filter(v => v[1]).map(v => h('tr', null, h('td', null, dayName(v[0])), h('td', null, mins(v[1])))))));
}
function ranked(list) {
  const top = list[0][1];
  return h('ol.bars', null, list.map(([k, n]) => h('li', null, h('span', null, k), h('i', { vars: { v: n / top }, 'aria-hidden': 'true' }), h('b', null, n))));
}
const trail = u => h('span.trail', { 'aria-hidden': 'true' }, opensFor(u).map(l => {
  const p = prog(u).L?.[l.id];
  return h('i', { cls: p ? 'on' : '', title: l.title, vars: { v: p ? Math.max(.08, p.p || 0) : 0 } });
}));

/* ---- frame ---- */
function render() {
  const waiting = S.users.filter(u => u.status === 'pending').length;
  const tabs = [['students', 'الطلبة'], ['requests', 'الطلبات', waiting], ['lessons', 'الدروس', fresh().length], ['settings', 'الإعدادات']];
  const again = h('button.btn.quiet', { type: 'button', onclick: () => busy(again, () => reload('اتحدّث')) }, 'حدّث');
  mount(app, isDemo && h('div.demo', null, 'داشبورد تجريبي، والطلبة اللي فيه وهميين.'),
    header(again, h('button.btn.quiet', { type: 'button', onclick: () => B.signOut() }, 'خروج')),
    h('nav.nav', { 'aria-label': 'الأقسام' }, h('div.wrap', null, tabs.map(([k, t, n]) =>
      h('button', { type: 'button', 'aria-current': k === tab ? 'page' : null, onclick: () => { tab = k; render(); scrollTo(0, 0); } }, t, n > 0 && h('span.badge', null, n))))),
    h('main.wrap', null,
      guard && !(guard.version && guard.locked) && tab !== 'settings' && h('div.warn', null, h('p', null, 'الحماية محتاجة مراجعة قبل ما تبعت اللينك للطلبة. ',
        h('button.text', { type: 'button', onclick: () => { tab = 'settings'; render(); } }, 'افتح الإعدادات'))),
      { students: viewStudents, requests: viewRequests, lessons: viewLessons, settings: viewSettings }[tab]()),
    footer());
}
let loaded = 0;
async function reload(msg) { S = await limit(A.load()); loaded = Date.now(); render(); if (msg) toast(msg); }

/* ---- students ---- */
function viewStudents() {
  const active = S.users.filter(u => u.status !== 'pending');
  if (!active.length) return [h('h1', null, 'الطلبة'), h('div.panel', null,
    h('p', null, 'لسه مفيش طلبة. ابعت اللينك لطلبتك، وكل واحد يسجل هيظهرلك في «الطلبات».'),
    h('button.btn.pri', { type: 'button', onclick: () => copy(invite(), 'الرسالة اتنسخت') }, 'انسخ رسالة الدعوة'))];
  const here = active.filter(u => !group || u.groups?.includes(group));
  const on = here.filter(u => u.status === 'active');
  const week = on.filter(u => (prog(u).last || 0) > Date.now() - 7 * DAY);
  const idle = on.filter(u => !week.includes(u)).sort((a, b) => (prog(a).last || 0) - (prog(b).last || 0));
  const wrong = mistakes(on.map(prog)).slice(0, 5);
  const rows = h('ul.list');
  const fill = () => {
    const q = find.trim().toLowerCase();
    const list = here.filter(u => !q || u.name.toLowerCase().includes(q) || u.phone.includes(q) || u.email.includes(q))
      .sort((a, b) => (prog(b).last || 0) - (prog(a).last || 0));
    mount(rows, list.length ? list.map(u => h('li', null, h('button.stu', { type: 'button', onclick: () => openStudent(u) },
      h('span', null, h('b', null, u.name), u.status === 'blocked' && [' ', h('span.tag.red', null, 'موقوف')]),
      h('small.end', null, ago(prog(u).last)),
      h('small', null, gnames(u.groups) || 'من غير مجموعة'),
      h('small.end', null, spent(prog(u), 7) ? `${mins(spent(prog(u), 7))} الأسبوع ده` : ''),
      trail(u)))) : h('li', null, h('p.req', null, 'مفيش طالب بالاسم ده.')));
  };
  fill();
  const search = field('دوّر على طالب', { type: 'search', value: find, placeholder: 'اسم أو رقم أو إيميل', oninput: e => { find = e.target.value; fill(); } });
  return [
    S.groups.length > 0 && h('div.filter', { role: 'group', 'aria-label': 'المجموعة' }, [{ id: '', name: 'كل الطلبة' }, ...S.groups].map(g =>
      h('button.chip', { type: 'button', 'aria-pressed': String(group === g.id), onclick: () => { group = g.id; render(); } }, g.name))),
    h('h1.lead', null, on.length ? `${week.length} من ${on.length} ذاكروا في آخر 7 أيام` : 'مفيش طلبة شغالين هنا'),
    h('div.duo', null,
      h('section.panel', null, h('h2', null, 'مذاكرة آخر أسبوعين'), activity(days(14).map(t => [t, on.reduce((a, u) => a + (prog(u).D?.[iso(t)] || 0), 0)]))),
      h('section.panel', null, h('h2', null, 'أكتر حاجة بيغلطوا فيها'),
        wrong.length ? ranked(wrong) : h('p', null, 'هتظهر هنا لما الطلبة يحلوا كويزات.'))),
    idle.length > 0 && [h('div.head', null, h('h2', null, `${students(idle.length)} مذاكروش من أسبوع`)),
      h('ul.list', null, idle.slice(0, 5).map(u => h('li', null, h('div.stu.nudge', null, h('b', null, u.name),
        link(wa(u.phone, `أهلًا يا ${u.name.split(' ')[0]}، بقالك شوية مدخلتش على دروس الهولندي. مستنيك النهارده: ${root}`), 'btn sm', 'فكّره'),
        h('small', null, ago(prog(u).last)))))), h('br')],
    h('div.head', null, h('h2', null, group ? `طلبة ${gname(group)}` : 'كل الطلبة')), search, h('br'), rows,
  ];
}
function openStudent(u) {
  const p = prog(u), first = u.name.split(' ')[0];
  const save = async (d, msg) => { await A.setUser(u.id, d); d_.close(); await reload(msg); };
  const pick = chips(S.groups, u.groups, v => A.setUser(u.id, { groups: v }).then(() => { u.groups = v; toast('المجموعة اتغيرت'); render(); }).catch(e => toast(errText(e), true)));
  const devices = Object.keys(p.V || {}).length;
  const wrong = mistakes([p]).slice(0, 5);
  const act = h('div.row');
  const d_ = sheet(u.name,
    h('div.sec', null,
      h('div.row', null, link(wa(u.phone, `أهلًا يا ${first}، `), 'btn pri', 'واتساب'),
        u.status === 'blocked' && h('span.tag.red', null, 'الحساب موقوف'), devices > 3 && h('span.tag.sun', null, `دخل من ${count(devices, 'جهاز', 'جهازين', 'أجهزة', 'جهاز')}`)),
      h('br'),
      h('dl.kv', null, [['آخر دخول', ago(p.last)], ['الأسبوع ده', spent(p, 7) ? mins(spent(p, 7)) : 'مذاكرش'],
        ['الموبايل', ltr(u.phone)], ['الإيميل', ltr(u.email)], u.hint && ['كتب عن نفسه', u.hint], ['سجل', dayName(u.at)],
        devices > 0 && ['الأجهزة', Object.values(p.V).map(x => x.n).join('، ')]].filter(Boolean).map(([k, v]) => [h('dt', null, k), h('dd', null, v)]))),
    h('div.sec', null, h('h3', null, 'المجموعة'), S.groups.length ? pick : h('p', null, 'اعمل مجموعات من الإعدادات الأول.')),
    h('div.sec', null, h('h3', null, 'مذاكرة آخر أسبوعين'), activity(days(14).map(t => [t, p.D?.[iso(t)] || 0]))),
    ...opensFor(u).map(l => {
      const x = p.L?.[l.id];
      if (!x) return h('div.sec', null, h('h3', null, nm(l.title)), h('p', null, 'لسه مفتحوش.'));
      const b = best(x.q);
      return h('div.sec', null, h('h3', null, nm(l.title)),
        h('p', null, `ذاكر ${mins(x.m || 0)}، فتحه ${count(x.o || 1, 'مرة واحدة', 'مرتين', 'مرات', 'مرة')}، آخر مرة ${ago(x.t)}.`),
        (x.x || []).map(i => h('div', null, h('div.swap', null, h('span', null, i.label), h('b', null, i.of ? `${i.v} من ${i.of}` : i.v)),
          i.of && h('div.meter', { 'aria-hidden': 'true' }, h('i', { vars: { v: Math.min(1, i.v / i.of) } })))),
        b && h('div.swap', null, h('span', null, `أحسن كويز من ${count(x.q.length, 'محاولة واحدة', 'محاولتين', 'محاولات', 'محاولة')}`), h('b', null, `${b.s} من ${b.n}`)),
        x.q?.length > 1 && h('details.tbl', null, h('summary', null, 'كل المحاولات'), h('table', null,
          [...x.q].sort((a, c) => c.t - a.t).slice(0, 20).map(q => h('tr', null, h('td', null, dayName(q.t)), h('td', null, `${q.s} من ${q.n}`))))));
    }),
    wrong.length > 0 && h('div.sec', null, h('h3', null, `أكتر حاجة ${first} بيغلط فيها`), ranked(wrong)),
    h('div.sec', null, h('h3', null, 'الحساب'), act));
  const b1 = h('button.btn', { type: 'button', onclick: () => busy(b1, async () => { await B.sendReset(u.email); toast('رابط الباسورد اتبعت على إيميله'); }) }, 'ابعتله رابط باسورد جديد');
  const b2 = u.status === 'blocked'
    ? h('button.btn.pri', { type: 'button', onclick: () => busy(b2, () => save({ status: 'active' }, 'الحساب رجع')) }, 'رجّع الحساب')
    : h('button.btn', { type: 'button', onclick: async () => { if (await ask(`توقف حساب ${first}؟`, 'مش هيقدر يفتح أي درس لحد ما ترجعه. تقدمه هيفضل محفوظ.', 'وقّف الحساب', true)) busy(b2, () => save({ status: 'blocked' }, 'الحساب اتوقف')); } }, 'وقّف الحساب');
  const b3 = h('button.text', { type: 'button', onclick: async () => {
    if (await ask(`تمسح ${first}؟`, 'هيتمسح هو وكل تقدمه، ومش هينفع يرجعوا. لو عايزه ميدخلش بس، وقّف الحساب.', 'امسح', true)) busy(b3, async () => { await A.removeUser(u.id); d_.close(); await reload('الطالب اتمسح'); });
  } }, 'امسح الطالب');
  mount(act, b1, b2, b3);
}

/* ---- requests ---- */
function viewRequests() {
  const list = S.users.filter(u => u.status === 'pending').sort((a, b) => b.at - a.at);
  return [h('h1', null, 'الطلبات'), !list.length ? h('p.empty', null, 'مفيش طلبات مستنية. كل طالب يسجل هيظهر هنا.') :
    h('ul.list', null, list.map(u => {
      const pick = chips(S.groups, []);
      const yes = h('button.btn.pri', { type: 'button', onclick: () => busy(yes, async () => {
        await A.setUser(u.id, { status: 'active', groups: pick.value });
        await reload(`${u.name} اتقبل`);
        sheet('اتقبل', h('p', null, `${u.name} يقدر يفتح الدروس دلوقتي.`), h('div.row', null,
          link(wa(u.phone, `أهلًا يا ${u.name.split(' ')[0]}، حسابك على منصة الهولندي اتفعّل. ادخل من هنا: ${root}`), 'btn pri', 'بلّغه على واتساب'))).classList.add('small');
      }) }, 'اقبل');
      const no = h('button.btn', { type: 'button', onclick: async () => { if (await ask(`ترفض ${u.name}؟`, 'الطلب هيتمسح. يقدر يبعت طلب جديد بعد كده.', 'ارفض', true)) busy(no, async () => { await A.removeUser(u.id); await reload('الطلب اترفض'); }); } }, 'ارفض');
      return h('li.req', null, h('h2', null, u.name),
        h('dl.kv', null, [['الموبايل', ltr(u.phone)], ['الإيميل', ltr(u.email)], u.hint && ['المجموعة', u.hint], ['طلب', ago(u.at)]].filter(Boolean).map(([k, v]) => [h('dt', null, k), h('dd', null, v)])),
        S.groups.length > 0 && h('div', null, h('p.note', null, 'حطه في مجموعة:'), pick),
        h('div.row', null, yes, no, link(wa(u.phone, `أهلًا يا ${u.name.split(' ')[0]}، `), 'btn quiet', 'كلمه')));
    }))];
}

/* ---- lessons ---- */
const fresh = () => S.inbox.filter(i => { const l = S.lessons.find(x => x.id === i.id); return !l || (l.src === 'repo' && l.v < i.v); });
const audience = L => chips([{ id: '*', name: 'كل الطلبة' }, ...S.groups], L?.all ? ['*'] : L?.groups || ['*'], null, '*');
const reach = c => ({ all: c.value.includes('*'), groups: c.value.filter(x => x !== '*') });
function viewLessons() {
  const list = sorted(), news = fresh();
  return [h('div.head', null, h('h1', null, 'الدروس'), h('button.btn.pri', { type: 'button', onclick: () => editLesson() }, icon('plus'), 'ارفع درس')),
    news.length > 0 && h('section.panel', null, h('h2', null, 'جاهز للنشر'), news.map(i => {
      const old = S.lessons.find(l => l.id === i.id);
      const go = h('button.btn.pri.sm', { type: 'button', onclick: () => old
        ? busy(go, async () => { const { id, src, file, v, at, parts, ...keep } = old; await A.publishInbox(i, keep); await reload('التحديث اتنشر'); })
        : editLesson(null, i) }, old ? 'انشر التحديث' : 'انشر');
      return h('div.swap', null, h('span', null, h('b', null, nm(i.title)), h('br'), h('small', null, old ? 'نسخة جديدة من درس منشور' : [i.level, i.sub].filter(Boolean).join('، '))), go);
    })), news.length > 0 && h('br'),
    !list.length ? h('p.empty', null, 'لسه مفيش دروس. ارفع ملف HTML من جهازك، وهيفتح للطلبة المقبولين بس.') :
      h('ul.list', null, list.map((l, i) => {
        const opened = S.users.filter(u => u.status === 'active' && prog(u).L?.[l.id]).length;
        const move = by => { const ids = list.map(x => x.id); ids.splice(i + by, 0, ids.splice(i, 1)[0]); return A.order(ids).then(() => reload()); };
        const up = h('button.icon', { type: 'button', 'aria-label': `اطلع بـ ${l.title}`, disabled: i === 0, onclick: () => busy(up, () => move(-1)) }, icon('up'));
        const dn = h('button.icon', { type: 'button', 'aria-label': `انزل بـ ${l.title}`, disabled: i === list.length - 1, onclick: () => busy(dn, () => move(1)) }, icon('down'));
        const pv = h('button.btn.sm', { type: 'button', onclick: () => busy(pv, () => preview(l)) }, 'افتحه');
        return h('li.les', null, node(i + 1, { on: l.on, pct: l.on ? 1 : 0 }),
          h('div', null, h('b', null, nm(l.title)), h('small', null, [l.level, l.sub].filter(Boolean).join('، ')),
            h('span.tag', { cls: l.on ? 'green' : 'sun' }, !l.on ? 'مخفي' : l.all ? 'مفتوح لكل الطلبة' : gnames(l.groups) ? `مفتوح لـ ${gnames(l.groups)}` : 'مش مفتوح لحد'),
            l.on && h('small', null, opened ? `فتحه ${students(opened)}` : 'لسه محدش فتحه')),
          h('div.acts', null, pv, h('button.btn.sm', { type: 'button', onclick: () => editLesson(l) }, 'عدّل'), up, dn));
      }))];
}
function editLesson(L, item) {
  const src = L || item || {};
  const file = h('input', { type: 'file', accept: '.html,.htm,text/html', id: 'lf' });
  const title = field('اسم الدرس', { value: src.title || '', required: true, maxLength: 120 });
  const sub = field('وصف صغير', { value: src.sub || '', maxLength: 160 }, 'اختياري. بيظهر تحت الاسم.');
  const level = field('المستوى', { tag: 'select' });
  level.input.append(...LEVELS.map(x => h('option', { value: x, selected: x === (src.level || 'A1') }, x)));
  const who = audience(L);
  const go = h('button.btn.pri.wide', { type: 'submit' }, L ? 'احفظ' : 'انشر');
  file.addEventListener('change', async () => {
    const t = /<title>([^<]{2,120})<\/title>/i.exec(await file.files[0]?.text() || '');
    if (t && !title.input.value) title.input.value = new DOMParser().parseFromString(t[1], 'text/html').body.textContent.trim();
  });
  const canFile = !item && (!L || L.src === 'db');
  const form = h('form', { onsubmit(e) {
    e.preventDefault();
    busy(go, async () => {
      const r = reach(who);
      if (!r.all && !r.groups.length) { toast('اختار مين يشوف الدرس.', true); return; }
      const d = { title: title.input.value.trim(), sub: sub.input.value.trim(), level: level.input.value, ...r, on: L ? L.on : true, n: L?.n || S.lessons.length + 1 };
      const f = canFile && file.files[0];
      if (!L && !item && !f) { toast('اختار ملف الدرس.', true); return; }
      if (f) {
        const html = await f.text();
        if (!/<(html|body|div|script)/i.test(html)) { toast('الملف ده مش HTML. اختار ملف الدرس اللي آخره ‎.html', true); return; }
        await A.upload(L?.id || 'u' + Date.now().toString(36), html, d, L);
      } else if (item) await A.publishInbox(item, d);
      else await A.setLesson(L.id, d);
      box.close();
      await reload(L ? 'الدرس اتحفظ' : 'الدرس اتنشر');
    });
  } }, canFile && h('div.field', null, h('label', { htmlFor: 'lf' }, L ? 'استبدل الملف' : 'ملف الدرس (HTML)'), file, L && h('p.hint', null, 'سيبه فاضي لو هتعدل البيانات بس.')),
    title, sub, level, h('div.field', null, h('label', null, 'مين يشوفه'), who), go);
  if (L) {
    const tg = h('button.btn', { type: 'button', onclick: () => busy(tg, async () => { await A.setLesson(L.id, { on: !L.on }); box.close(); await reload(L.on ? 'الدرس اتخفى' : 'الدرس اتنشر'); }) }, L.on ? 'اخفيه عن الطلبة' : 'اظهره للطلبة');
    const rm = h('button.text', { type: 'button', onclick: async () => { if (await ask(`تمسح «${L.title}»؟`, 'الدرس هيختفي من عند كل الطلبة. تقدمهم فيه هيفضل محفوظ.', 'امسح', true)) busy(rm, async () => { await A.removeLesson(L); box.close(); await reload('الدرس اتمسح'); }); } }, 'امسح الدرس');
    form.append(h('div.row', null, tg, rm));
  }
  const box = sheet(L ? 'عدّل الدرس' : 'انشر درس', form);
}
async function preview(l) {
  const html = await B.html(l);
  const v = show(app, { title: l.title, html, note: 'معاينة', onClose: () => { v.close(); render(); } });
}

/* ---- settings ---- */
const invite = () => `دروس الهولندي بقت على المنصة.\nادخل من هنا واعمل حساب جديد: ${root}\nأول ما أوافق على حسابك الدروس هتفتحلك.`;
function viewSettings() {
  const name = field('مجموعة جديدة', { maxLength: 40, placeholder: 'A1 السبت' });
  const add = h('button.btn', { type: 'submit' }, 'ضيف');
  const saveGroups = async (g, msg) => { await A.saveGroups(g); S.groups = g; render(); toast(msg); };
  const now = field('الباسورد الحالي', { type: 'password', autocomplete: 'current-password', required: true, dir: 'ltr' });
  const next = field('الباسورد الجديد', { type: 'password', autocomplete: 'new-password', required: true, minLength: 8, dir: 'ltr' });
  const pw = h('button.btn', { type: 'submit' }, 'غيّر الباسورد');
  const state = h('div');
  const look = () => mount(state, !guard ? h('p', null, 'بفحص الحماية…')
    : guard.error ? h('div.warn', null, h('p', null, 'مقدرتش أفحص دلوقتي. اتأكد من النت وافحص تاني.'))
    : guard.version && guard.locked ? h('div.ok', null, icon('check'), h('p', null, 'القواعد شغالة. اللي مش مقبول عندك مبيقدرش يقرا الدروس ولا بيانات الطلبة.'))
    : h('div.warn', null, h('p', null, guard.locked ? 'القواعد اللي على Firebase مش آخر نسخة. ' : 'قاعدة البيانات مفتوحة لأي حد. ',
      'انسخ القواعد من ', h('a', { href: '../setup/' }, 'صفحة التجهيز'), '، خطوة 4، والصقها في Firebase.')));
  look();
  const again = h('button.btn', { type: 'button', onclick: () => busy(again, async () => { await checkGuard(); look(); }) }, 'افحص تاني');
  return [h('h1', null, 'الإعدادات'),
    h('section.panel', null, h('h2', null, 'لينك الطلبة'), h('p', null, ltr(root)),
      h('div.row', null, h('button.btn.pri', { type: 'button', onclick: () => copy(invite(), 'الرسالة اتنسخت') }, 'انسخ رسالة الدعوة'), h('button.btn', { type: 'button', onclick: () => copy(root, 'اللينك اتنسخ') }, 'انسخ اللينك'))),
    h('section.panel', null, h('h2', null, 'المجموعات'), S.groups.map(g => {
      const inG = S.users.filter(u => u.groups?.includes(g.id)).length;
      return h('div.swap', null, h('span', null, g.name, ' ', h('small', null, inG ? students(inG) : 'فاضية')),
        h('button.btn.quiet.sm', { type: 'button', onclick: () => {
          const f = field('اسم المجموعة', { value: g.name, required: true, maxLength: 40 }), ok = h('button.btn.pri', { type: 'submit' }, 'احفظ');
          const d = sheet('غيّر الاسم', h('form', { onsubmit(e) { e.preventDefault(); busy(ok, async () => { const v = f.input.value.trim(); if (!v) return; d.close(); await saveGroups(S.groups.map(x => x.id === g.id ? { ...x, name: v } : x), 'الاسم اتغير'); }); } }, f, ok));
          d.classList.add('small');
        } }, 'غيّر الاسم'),
        h('button.icon', { type: 'button', 'aria-label': `امسح ${g.name}`, onclick: async () => {
          if (await ask(`تمسح مجموعة ${g.name}؟`, inG ? 'الطلبة هيفضلوا موجودين، بس الدروس المفتوحة للمجموعة دي هتتقفل عندهم.' : 'المجموعة فاضية.', 'امسح', true)) saveGroups(S.groups.filter(x => x.id !== g.id), 'المجموعة اتمسحت').catch(e => toast(errText(e), true));
        } }, icon('x')));
    }), h('br'), h('form', { onsubmit(e) { e.preventDefault(); busy(add, async () => { const v = name.input.value.trim(); if (v) await saveGroups([...S.groups, { id: 'g' + Date.now().toString(36), name: v }], 'المجموعة اتضافت'); }); } }, name, add)),
    h('section.panel', null, h('h2', null, 'الحماية'), state, again),
    h('section.panel', null, h('h2', null, 'بيانات الطلبة'), h('p', null, 'ملف يفتح في Excel فيه كل الطلبة وتقدمهم.'), h('button.btn', { type: 'button', onclick: exportCsv }, 'نزّل الملف')),
    h('section.panel', null, h('h2', null, 'باسورد المدرس'), h('form', { onsubmit(e) { e.preventDefault(); busy(pw, async () => { await B.changePassword(now.input.value, next.input.value); e.target.reset(); toast('الباسورد اتغير'); }); } }, now, next, pw))];
}
function exportCsv() {
  /* a leading = + - @ would run as a formula in Excel */
  const cell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
  const L = sorted();
  const rows = [['الاسم', 'الموبايل', 'الإيميل', 'المجموعة', 'الحالة', 'آخر دخول', 'دقايق آخر 7 أيام', ...L.flatMap(l => [`${l.title}: دقايق`, `${l.title}: أحسن كويز`])],
    ...S.users.map(u => { const p = prog(u); return [u.name, u.phone, u.email, gnames(u.groups), { active: 'شغال', pending: 'مستني', blocked: 'موقوف' }[u.status],
      p.last ? iso(p.last) : '', spent(p, 7), ...L.flatMap(l => { const x = p.L?.[l.id], b = best(x?.q); return [x?.m || '', b ? `${b.s} من ${b.n}` : '']; })]; })];
  const a = h('a', { href: URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' })), download: `students-${iso(Date.now())}.csv` });
  document.body.append(a); a.click(); a.remove();
}

/* ---- getting in ---- */
const gate = (...x) => mount(app, header(), h('main.wrap', null, h('div.one', null, x)), footer());
function showLogin(msg) {
  const email = field('الإيميل', { type: 'email', autocomplete: 'username', required: true, dir: 'ltr' });
  const pass = field('الباسورد', { type: 'password', autocomplete: 'current-password', required: true, dir: 'ltr' });
  const go = h('button.btn.pri.wide', { type: 'submit' }, 'دخول');
  const forgot = h('button.text', { type: 'button', onclick: () => {
    if (!email.input.value) { toast('اكتب الإيميل الأول.', true); email.input.focus(); return; }
    busy(forgot, async () => { await B.sendReset(email.input.value.trim().toLowerCase()); toast('رابط الباسورد اتبعت على إيميلك.'); });
  } }, 'نسيت الباسورد؟');
  gate(h('h1', null, 'دخول المدرس'), msg && h('div.warn', null, h('p', null, msg)),
    h('form', { onsubmit(e) { e.preventDefault(); busy(go, () => B.signIn(email.input.value.trim().toLowerCase(), pass.input.value)); } }, email, pass, go, forgot));
}
function showClaim() {
  const email = field('إيميلك', { type: 'email', autocomplete: 'username', required: true, dir: 'ltr' });
  const pass = field('باسورد للداشبورد', { type: 'password', autocomplete: 'new-password', required: true, minLength: 8, dir: 'ltr' }, '8 حروف أو أكتر. متستخدمش باسورد إيميلك.');
  const code = field('كود التفعيل', { required: true, dir: 'ltr', autocomplete: 'off' }, 'الكود اللي كلود بعتهولك في المحادثة.');
  const go = h('button.btn.pri.wide', { type: 'submit' }, 'فعّل الداشبورد');
  gate(h('h1', null, 'فعّل الداشبورد'), h('p', null, 'الخطوة دي مرة واحدة بس، وبعدها الحساب ده هو حساب المدرس.'),
    h('form', { onsubmit(e) {
      e.preventDefault();
      busy(go, async () => {
        hold = true;
        try { await A.claim(email.input.value.trim().toLowerCase(), pass.input.value, code.input.value.trim()); }
        catch (x) { if (x.code === 'permission-denied') { toast('Firebase رفض التفعيل. اتأكد إن قواعد الحماية متنشورة، أو إن الداشبورد متفعلش قبل كده.', true); return; } throw x; }
        finally { hold = false; }
        await start();
      });
    } }, email, pass, code, go));
}
/* back from WhatsApp after a while: show what is new */
addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && S && Date.now() - loaded > 3e5 && !document.querySelector('dialog,.viewer,input:focus')) reload().catch(() => {});
});
async function checkGuard() { guard = await A.security().catch(() => ({ error: true, version: true, locked: true })); }
async function start() {
  gate(h('p.load', { role: 'status' }, 'بفتح الداشبورد…'));
  try {
    if (!await limit(A.is())) {
      gate(h('h1', null, 'ده مش حساب المدرس'), h('p', null, 'لو انت طالب، دروسك في الصفحة الرئيسية.'),
        h('div.row', null, h('a.btn.pri', { href: root }, 'افتح الدروس'), h('button.btn', { type: 'button', onclick: () => B.signOut() }, 'ادخل بحساب تاني')));
      return;
    }
    S = await limit(A.load()); loaded = Date.now();
    if (S.users.some(u => u.status === 'pending')) tab = 'requests';
    render();
    checkGuard().then(() => { if (S && !document.querySelector('dialog,.viewer')) render(); });
  } catch (e) {
    console.error(e);
    gate(h('h1', null, 'الداشبورد مفتحش'), h('p', null, errText(e)), h('button.btn.pri', { type: 'button', onclick: start }, 'جرّب تاني'));
  }
}

if (!B) gate(h('h1', null, 'الداشبورد لسه بيتجهز'), h('p', null, 'كمّل خطوات التجهيز الأول.'), h('div.row', null, h('a.btn.pri', { href: '../setup/' }, 'خطوات التجهيز'), h('a.btn', { href: '?demo' }, 'شوف داشبورد تجريبي')));
else B.onUser(async u => {
  if (hold) return;
  if (u) return start();
  S = null; guard = null;
  if (isDemo) { gate(h('h1', null, 'خرجت من التجربة'), h('a.btn.pri', { href: '?demo' }, 'افتحها تاني')); return; }
  gate(h('p.load', { role: 'status' }, 'ثانية واحدة…'));
  try { await limit(A.claimed()) ? showLogin() : showClaim(); }
  catch (e) {
    if (e.code === 'permission-denied') gate(h('h1', null, 'فاضل قواعد الحماية'), h('p', null, 'قاعدة البيانات موجودة، بس القواعد لسه متحطتش. انسخها من خطوة 4 والصقها في Firebase، وارجع هنا.'), h('a.btn.pri', { href: '../setup/' }, 'افتح خطوة 4'));
    else gate(h('h1', null, 'مقدرتش أوصل لـ Firebase'), h('p', null, errText(e)), h('div.row', null, h('button.btn.pri', { type: 'button', onclick: () => location.reload() }, 'جرّب تاني'), h('a.btn', { href: '../setup/' }, 'خطوات التجهيز')));
  }
});
