/* The office: students, instructors, groups, attendance, files, money. */
import {
  h, mount, button, doer, field, chips, pick, form, sheet, ask, tag, empty, kv, icon, toast, copy, link, nm, ltr, wa, showPhone, phoneOf, first,
  W, mins, money, bytes, iso, at, DAY, longDay, shortDay, monthName, ago, errText, limit, $,
} from './ui.js';
import {
  DAYS, LANG, tile, tiles, when, clock, lessonsOn, rate, strip, attendance, activity, lastDays, ranked, best, mistakes, badge, kindOf, folders, ext, zoom, passwordForm,
} from './shared.js';
import { rowsOf, tidy, csv, guess } from './sheet.js';

const LEVELS = ['A0', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const ROOT = location.origin + location.pathname;
const MAX = 50 * 1048576;

export async function office({ api, me, openFile, redraw }) {
  let S;
  const load = async () => { S = await limit(api.all(), 40000); for (const s of S.sessions) s.att ||= {}; };
  await load();
  const go = r => { if (location.hash.slice(1) === r) redraw(); else location.hash = r; };

  /* ---- looking things up ---- */
  const P = id => S.people.find(p => p.id === id), G = id => S.groups.find(g => g.id === id), F = id => S.files.find(f => f.id === id);
  const az = (a, b) => a.name.localeCompare(b.name, 'ar');
  const pupils = () => S.people.filter(p => p.kind === 'student').sort(az);
  const crew = () => S.people.filter(p => p.kind === 'instructor').sort(az);
  const canTeach = () => S.people.filter(p => p.kind !== 'student' && p.status === 'active').sort(az);
  const groupsOf = id => S.groups.filter(g => g.members.includes(id));
  const teaching = id => S.groups.filter(g => g.instructor_id === id && g.open);
  const sessionsOf = g => S.sessions.filter(s => s.group_id === g).sort((a, b) => b.day.localeCompare(a.day));
  /* marks and balances per person, worked out once for every page that is shown */
  let sums = null;
  const per = () => sums ??= (() => {
    const marks = new Map(), cash = new Map(), of = (m, id, make) => m.get(id) || m.set(id, make()).get(id);
    for (const s of [...S.sessions].sort((a, b) => a.day.localeCompare(b.day))) for (const id in s.att) of(marks, id, () => []).push(s);
    for (const l of S.ledger) if (l.type !== 'payout') of(cash, l.person_id, () => [0])[0] += l.type === 'due' ? +l.amount : -l.amount;
    return { marks, cash };
  })();
  const marksOf = id => per().marks.get(id) || [];
  const sum = (list, f) => list.reduce((a, x) => a + +f(x), 0);
  const entries = id => S.ledger.filter(l => l.person_id === id).sort((a, b) => b.day.localeCompare(a.day));
  const owes = id => Math.round((per().cash.get(id)?.[0] || 0) * 100) / 100;
  const pay = (id, month = '') => { const ss = S.sessions.filter(s => s.instructor_id === id && s.day.startsWith(month)); return { n: ss.length, minutes: sum(ss, s => s.minutes), total: sum(ss, s => s.minutes / 60 * s.rate), paid: sum(S.ledger.filter(l => l.person_id === id && l.type === 'payout' && l.day.startsWith(month)), l => l.amount) }; };
  const left = id => { const x = pay(id); return Math.round((x.total - x.paid) * 100) / 100; };
  const put = (list, row) => { const i = list.findIndex(x => x.id === row.id); i < 0 ? list.push(row) : list[i] = { ...list[i], ...row }; return list.find(x => x.id === row.id); };
  const drop = (list, f) => { for (let i = list.length; i--;) if (f(list[i])) list.splice(i, 1); };
  const audience = f => f.audience === 'staff' ? 'الانستراكتورز بس' : f.audience === 'all' ? 'كل الطلبة' : f.groups.map(G).filter(Boolean).map(g => g.name).join('، ') || 'مش مفتوح لحد';
  const back = (r, t) => h('a.back', { href: '#' + r }, icon('back'), t);
  const days14 = ids => { const set = new Set(ids); return lastDays(14).map(d => [d, sum(S.days.filter(x => x.day === d && set.has(x.person_id)), x => x.minutes)]); };
  const missed = () => S.groups.filter(g => g.open && g.members.length).flatMap(g => lessonsOn(g, [iso(Date.now() - 7 * DAY), iso(g.created_at)].sort()[1], iso(Date.now() - DAY)).filter(l => !S.sessions.some(s => s.group_id === g.id && s.day === l.day)).map(l => ({ g, ...l }))).sort((a, b) => b.day.localeCompare(a.day));

  /* ================================================================ home */
  function home() {
    const now = iso(), today = S.groups.filter(g => g.open).flatMap(g => lessonsOn(g, now, now).map(l => ({ g, ...l }))).sort((a, b) => a.t.localeCompare(b.t));
    const gaps = missed(), debt = pupils().filter(p => p.status !== 'left' && owes(p.id) > 0), unpaid = crew().filter(p => left(p.id) > 0), off = pupils().filter(p => p.status === 'active' && !p.login);
    const todo = [
      S.requests.length && [S.requests.length, 'سجلوا ومستنيين موافقتك', 'requests'],
      gaps.length && [gaps.length, 'حصص فاتت من غير حضور متسجل', 'gaps'],
      debt.length && [debt.length, `طلبة عليهم فلوس، المجموع ${money(sum(debt, p => owes(p.id)))}`, 'money'],
      unpaid.length && [unpaid.length, `انستراكتورز ليهم فلوس، المجموع ${money(sum(unpaid, p => left(p.id)))}`, 'money'],
      off.length && [off.length, 'طلبة لسه من غير حساب دخول', 'students/off'],
    ].filter(Boolean);
    const active = pupils().filter(p => p.status === 'active'), wrong = mistakes(S.study);
    if (S.people.length < 2 && !S.groups.length) return welcome();
    return [
      h('h1', null, longDay(now)),
      h('section', null, h('h2', null, today.length ? `${W.session(today.length)} النهارده` : 'مفيش حصص النهارده'),
        today.length > 0 && h('ul.list', null, today.map(({ g, t }) => {
          const done = S.sessions.some(s => s.group_id === g.id && s.day === now);
          return h('li.today', null, tile(g.level), h('span.grow', null, h('b', null, nm(g.name)), h('small', null, `${clock(t)}، ${P(g.instructor_id)?.name || 'من غير انستراكتور'}`)),
            done ? h('a.tag.good', { href: `#mark/${g.id}/${now}` }, 'الحضور اتسجل') : h('a.btn.pri.sm', { href: `#mark/${g.id}/${now}` }, 'سجّل الحضور'));
        }))),
      todo.length > 0 && h('section', null, h('h2', null, 'محتاج منك'), h('ul.list.todo', null, todo.map(([n, t, r]) => h('li', null, h('a.item', { href: '#' + r }, h('b.num', null, n), h('span.grow', null, t), icon('next')))))),
      h('section', null, h('h2', null, 'الأكاديمية'), h('p.facts', null, h('a', { href: '#students' }, W.student(active.length)), h('a', { href: '#instructors' }, W.teacher(crew().filter(p => p.status === 'active').length)), h('a', { href: '#groups' }, W.group(S.groups.filter(g => g.open).length)), h('a', { href: '#files' }, W.file(S.files.length)))),
      S.study.length > 0 && h('div.duo', null,
        h('section.panel', null, h('h2', null, 'مذاكرة الطلبة'), activity(days14(active.map(p => p.id)))),
        wrong.length > 0 && h('section.panel', null, h('h2', null, 'أكتر الأخطاء'), ranked(wrong))),
    ];
  }
  const welcome = () => [h('h1', null, `أهلًا يا ${first(me.name)}`), h('p', null, 'المنصة جاهزة وفاضية. ابدأ باللي عندك:'),
    h('div.start', null, [['import', 'استورد الطلبة من Excel', 'ملف أو نسخ ولصق من الشيت'], ['instructors', 'ضيف الانستراكتورز', 'اسم ورقم وسعر الساعة'], ['groups', 'اعمل المجموعات', 'مستوى ومواعيد وانستراكتور'], ['files', 'ارفع ملفاتك', 'دروس HTML و PDF وصوت']].map(([r, t, s], i) => h('a', { href: '#' + r }, tile(String(i + 1)), h('b', null, t), h('small', null, s))))];
  const gapsPage = () => [back('', 'الرئيسية'), h('h1', null, 'حصص من غير حضور'), h('p', null, 'لو الحصة اتلغت سيبها، هتختفي لوحدها بعد أسبوع.'),
    h('ul.list', null, missed().map(({ g, day, t }) => h('li', null, h('a.item', { href: `#mark/${g.id}/${day}` }, h('span.grow', null, h('b', null, nm(g.name)), h('small', null, `${longDay(day)} ${clock(t)}، ${P(g.instructor_id)?.name || ''}`)), icon('next')))))];

  /* ================================================================ people */
  let find = '';
  function students(sub) {
    const on = G(sub)?.id || (['off', 'none', 'stopped'].includes(sub) ? sub : '');
    const pass = p => on === '' ? p.status !== 'left' : on === 'off' ? p.status === 'active' && !p.login : on === 'none' ? p.status === 'active' && !groupsOf(p.id).some(g => g.open) : on === 'stopped' ? p.status !== 'active' : G(on).members.includes(p.id);
    const here = pupils().filter(pass), list = h('ul.list');
    const fill = () => {
      const q = find.trim().toLowerCase(), n = phoneOf(q), rows = here.filter(p => !q || p.name.toLowerCase().includes(q) || (n.length > 3 && p.phone?.includes(n)));
      mount(list, rows.length ? rows.map(p => {
        const r = rate(marksOf(p.id), p.id), o = owes(p.id);
        return h('li', null, h('a.item.person', { href: '#student/' + p.id }, h('span.grow', null, h('b', null, p.name), h('small', null, groupsOf(p.id).filter(g => g.open).map(g => g.name).join('، ') || 'من غير مجموعة')),
          h('span.lv', null, p.level), h('span.att', null, r.all ? `الحضور ${r.came} من ${r.all}` : ''), h('span.end', null, p.status !== 'active' ? tag(p.status === 'left' ? 'ساب الكورس' : 'موقوف', 'bad') : o > 0 ? tag(`باقي ${money(o)}`, 'wait') : !p.login ? tag('من غير حساب') : null)));
      }) : h('li', null, h('p.pad', null, q ? 'مفيش حد بالاسم أو الرقم ده.' : 'مفيش طلبة هنا.')));
    };
    fill();
    const opt = (id, t) => h('a.chip', { href: '#students' + (id && '/' + id), 'aria-current': id === on ? 'true' : null }, t);
    const search = field('دوّر', { type: 'search', value: find, placeholder: 'اسم أو رقم', oninput: e => { find = e.target.value; fill(); } });
    return [h('div.head', null, h('h1', null, 'الطلبة'), button('pri', [icon('plus'), 'ضيف طالب'], () => editPerson('student', null, G(on) ? [on] : [])), h('a.btn', { href: '#import' }, 'استورد من Excel')),
      !pupils().length ? empty('لسه مفيش طلبة. ضيفهم واحد واحد، أو استورد الشيت بتاعك مرة واحدة.') : [
        h('nav.filter', { 'aria-label': 'فلتر الطلبة' }, opt('', `الكل ${pupils().filter(p => p.status !== 'left').length}`), S.groups.filter(g => g.open).sort(az).map(g => opt(g.id, g.name)), opt('none', 'من غير مجموعة'), opt('off', 'من غير حساب'), opt('stopped', 'موقوفين')),
        search, list]];
  }
  function instructors() {
    const list = crew(), month = iso().slice(0, 7);
    return [h('div.head', null, h('h1', null, 'الانستراكتورز'), button('pri', [icon('plus'), 'ضيف انستراكتور'], () => editPerson('instructor'))),
      !list.length ? empty('لسه مفيش انستراكتورز. ضيف الاسم والرقم وسعر الساعة، وبعدها حط كل واحد على مجموعاته.') :
        h('ul.list', null, list.map(p => { const x = pay(p.id, month), o = left(p.id); return h('li', null, h('a.item.person', { href: '#instructor/' + p.id }, h('span.grow', null, h('b', null, p.name), h('small', null, p.level || teaching(p.id).map(g => g.name).join('، ') || 'لسه من غير مجموعات')),
          h('span.lv', null, W.group(teaching(p.id).length)), h('span.att', null, x.n ? `${W.session(x.n)} الشهر ده` : ''), h('span.end', null, p.status !== 'active' ? tag('موقوف', 'bad') : o > 0 ? tag(`مستحق ${money(o)}`, 'wait') : !p.login ? tag('من غير حساب') : null))); }))];
  }

  function editPerson(kind, p, preset = []) {
    const name = field('الاسم بالكامل', { value: p?.name ?? '', required: true, minLength: 2, maxLength: 80, autocomplete: 'off' });
    const phone = field('رقم الموبايل', { type: 'tel', inputMode: 'tel', dir: 'ltr', value: p?.phone ? (p.phone.startsWith('20') ? p.phone.slice(1) : '+' + p.phone) : '', maxLength: 22, autocomplete: 'off' }, 'الدخول على المنصة بيبقى بيه.');
    const level = kind === 'student' ? field('المستوى', { tag: 'select', options: [['', 'لسه متحددش'], ...LEVELS.map(x => [x, x])], value: LEVELS.includes(p?.level) ? p.level : '' }) : field('بيدرّس إيه', { value: p?.level ?? '', maxLength: 60, placeholder: 'هولندي A1-B1' });
    const price = kind !== 'student' && field('سعر الساعة بالجنيه', { type: 'number', min: 0, step: 'any', inputMode: 'decimal', value: p?.rate || '' }, 'الفلوس بتتحسب لوحدها من الحصص المتسجلة.');
    const email = field('الإيميل', { type: 'email', dir: 'ltr', value: p?.email ?? '', maxLength: 120, autocomplete: 'off' }), since = field(kind === 'student' ? 'بدأ من' : 'معانا من', { type: 'date', value: p?.since ?? iso() });
    const note = field('ملاحظات', { tag: 'textarea', rows: 3, value: p?.note ?? '', maxLength: 2000 }, 'محدش بيشوفها غير الإدارة.');
    const open = S.groups.filter(g => g.open).sort(az), had = p ? open.filter(g => g.members.includes(p.id)).map(g => g.id) : preset;
    const gs = kind === 'student' && open.length > 0 && chips('المجموعات', open, had);
    const d = sheet(p ? 'عدّل البيانات' : kind === 'student' ? 'طالب جديد' : 'انستراكتور جديد', form('احفظ', async () => {
      const n = phoneOf(phone.value);
      if (phone.value && !/^\d{8,15}$/.test(n)) throw { error: 'phone' };
      const same = n && S.people.find(x => x.phone === n && x.id !== p?.id);
      if (same) { toast(`الرقم ده متسجل باسم ${same.name}.`, true); return; }
      const row = await api.put('people', { ...(p ? { id: p.id } : { kind }), name: name.value, phone: n || null, level: level.value, email: email.value, since: since.value || iso(), note: note.value, ...(price ? { rate: +price.value || 0 } : {}) });
      const moved = p?.login && p.phone !== row.phone, x = put(S.people, row);
      if (moved && row.phone) await api.account('phone', { person: row.id });
      if (gs) await setGroups(x.id, had.filter(g => p && !gs.value.includes(g)), gs.value.filter(g => !p || !had.includes(g)));
      d.close(); toast('اتحفظ');
      if (p) redraw(); else go(`${kind}/${x.id}`);
    }, name, phone, level, price, gs, h('details', null, h('summary', null, 'بيانات زيادة'), h('div.stack', null, email, since, note))));
    if (p?.note) d.querySelector('details').open = true;
  }
  async function setGroups(id, gone, added) {
    for (const g of gone) { await api.del('members', { group_id: g, person_id: id }); G(g).members = G(g).members.filter(x => x !== id); }
    if (added.length) { await api.many('members', added.map(g => ({ group_id: g, person_id: id })), 'group_id,person_id'); added.forEach(g => G(g).members.includes(id) || G(g).members.push(id)); }
  }

  /* the link with which somebody picks his own password */
  async function sendLink(p) {
    const url = `${ROOT}#go-${await api.invite(p.id)}`;
    const text = `أهلًا يا ${first(p.name)}، ده لينك دخولك على منصة GN+‎:\n${url}\n\nافتحه واختار باسورد، وبعد كده الدخول برقم موبايلك. اللينك شخصي وشغال 14 يوم.`;
    sheet(`لينك ${first(p.name)}`, h('p', null, `اللينك ده لـ ${first(p.name)} بس. بيفتح صفحة اختيار الباسورد، وبيشتغل مرة واحدة.`), h('p.url', { dir: 'ltr' }, url),
      h('div.row', null, link(wa(p.phone, text), 'btn pri', 'ابعته على واتساب'), button('', 'انسخ الرسالة', () => copy(text, 'الرسالة اتنسخت')))).classList.add('small');
  }
  function account(p) {
    const stopped = p.status !== 'active', name = first(p.name);
    const set = (status, msg) => async () => { put(S.people, await api.put('people', { id: p.id, status })); toast(msg); redraw(); };
    return h('section.panel', null, h('h2', null, 'حساب الدخول'),
      h('p', null, stopped ? 'الحساب موقوف ومش بيفتح حاجة. البيانات كلها محفوظة.' : p.login ? 'الحساب شغال، والدخول برقم الموبايل.' : p.phone ? 'لسه مفيش حساب. ابعت لينك لاختيار الباسورد.' : 'ضيف رقم موبايل الأول عشان تقدر تبعت لينك الدخول.'),
      h('div.row', null,
        !stopped && p.phone && doer(p.login ? '' : 'pri', p.login ? 'لينك لباسورد جديد' : 'ابعت لينك الدخول', () => sendLink(p)),
        p.id !== me.id && (stopped ? doer('pri', 'رجّع الحساب', set('active', 'الحساب رجع')) : button('', 'وقّف الحساب', async e => { if (await ask(`توقف حساب ${name}؟`, 'المنصة هتتقفل على الحساب ده لحد ما ترجعه. البيانات هتفضل زي ما هي.', 'وقّف', true)) set('paused', 'الحساب اتوقف')().catch(x => toast(errText(x), true)); })),
        p.id !== me.id && button('text', `امسح ${p.kind === 'student' ? 'الطالب' : 'الانستراكتور'}`, async () => {
          if (!await ask(`تمسح ${p.name}؟`, 'الحساب والفلوس والتقدم هيتمسحوا، ومش هينفع يرجعوا. لو عايز تقفل الدخول بس، وقّف الحساب.', 'امسح نهائي', true)) return;
          try { if (p.login) await api.account('remove', { person: p.id }); await api.del('people', { id: p.id }); } catch (x) { toast(errText(x), true); return; }
          drop(S.people, x => x.id === p.id); drop(S.ledger, x => x.person_id === p.id); drop(S.study, x => x.person_id === p.id); S.groups.forEach(g => { g.members = g.members.filter(x => x !== p.id); if (g.instructor_id === p.id) g.instructor_id = null; });
          toast('اتمسح'); go(p.kind === 'student' ? 'students' : 'instructors');
        })));
  }
  const contact = p => h('div.row', null, p.phone && link(wa(p.phone, `أهلًا يا ${first(p.name)}، `), 'btn pri', 'واتساب'), p.phone && h('a.btn', { href: 'tel:+' + p.phone }, 'اتصال'), button('', [icon('edit'), 'عدّل'], () => editPerson(p.kind, p)));
  const facts = p => kv([p.phone && ['الموبايل', showPhone(p.phone)], p.email && ['الإيميل', ltr(p.email)], p.level && [p.kind === 'student' ? 'المستوى' : 'بيدرّس', p.level], p.kind !== 'student' && ['سعر الساعة', p.rate ? money(p.rate) : 'لسه'], [p.kind === 'student' ? 'بدأ' : 'معانا', longDay(p.since)], p.note && ['ملاحظات', h('span.pre', null, p.note)]]);

  function student(id) {
    const p = P(id); if (!p) return gone();
    const gs = groupsOf(id), marks = marksOf(id), r = rate(marks, id), o = owes(id), st = S.study.filter(s => s.person_id === id).sort((a, b) => b.last_at.localeCompare(a.last_at)), wrong = mistakes(st);
    return [back('students', 'الطلبة'), h('h1', null, p.name), p.status !== 'active' && h('p', null, tag('الحساب موقوف', 'bad')),
      h('p.under', null, gs.length ? gs.map((g, i) => [i ? '، ' : '', h('a', { href: '#group/' + g.id }, nm(g.name))]) : 'من غير مجموعة'), contact(p),
      h('div.duo', null,
        h('div', null, h('section.panel', null, h('h2', null, 'البيانات'), facts(p)),
          h('section.panel', null, h('h2', null, 'الحضور'), r.all ? [h('p', null, `الحضور ${r.came} من ${r.all}`), strip(marks.slice(-24).map(s => [s.day, s.att[id]]))] : h('p', null, 'لسه مفيش حصص متسجلة.'))),
        h('div', null, h('section.panel', null, h('h2', null, 'الفلوس'), h('p.big', null, o > 0 ? `باقي ${money(o)}` : o < 0 ? `مدفوع زيادة ${money(-o)}` : entries(id).length ? 'خالص' : 'لسه مفيش حساب'),
          h('div.row', null, button('pri', 'سجّل دفعة', () => addMoney(p, 'payment', o > 0 ? o : '')), button('', 'مبلغ مطلوب', () => addMoney(p, 'due'))), book(p)), account(p))),
      st.length > 0 && h('section.panel', null, h('h2', null, 'المذاكرة'), activity(days14([id])),
        st.filter(s => F(s.file_id)).map(s => { const b = best(s.quizzes); return h('div.sec', null, h('h3', null, nm(F(s.file_id).title)), h('p', null, `مذاكرة ${mins(s.minutes)}، اتفتح ${W.time(s.opens || 1)}، آخر مرة ${ago(s.last_at)}.`),
          (s.items || []).map(i => h('div.line', null, h('span.grow', null, i.label), h('b', null, i.of ? `${i.v} من ${i.of}` : i.v))), b && h('div.line', null, h('span.grow', null, `أحسن كويز من ${count3(s.quizzes.length)}`), h('b', null, `${b.s} من ${b.n}`))); }),
        wrong.length > 0 && h('div.sec', null, h('h3', null, 'أكتر الأخطاء'), ranked(wrong)))];
  }
  const count3 = n => n === 1 ? 'محاولة واحدة' : n === 2 ? 'محاولتين' : n <= 10 ? `${n} محاولات` : `${n} محاولة`;
  function instructor(id) {
    const p = P(id); if (!p) return gone();
    const month = iso().slice(0, 7), x = pay(id, month), o = left(id), list = S.sessions.filter(s => s.instructor_id === id).sort((a, b) => b.day.localeCompare(a.day));
    return [back('instructors', 'الانستراكتورز'), h('h1', null, p.name), p.status !== 'active' && h('p', null, tag('الحساب موقوف', 'bad')), contact(p),
      teaching(id).length > 0 && h('section', null, h('h2', null, 'المجموعات'), tiles(teaching(id), g => when(g.slots))),
      h('div.duo', null,
        h('div', null, h('section.panel', null, h('h2', null, 'الفلوس'), h('p.big', null, o > 0 ? `مستحق ${money(o)}` : o < 0 ? `مدفوع زيادة ${money(-o)}` : 'خالص'),
          h('p', null, x.n ? `الشهر ده: ${W.session(x.n)}، ${mins(x.minutes)}، ${money(x.total)}.` : 'الشهر ده لسه مفيش حصص متسجلة.'), !p.rate && h('p.note', null, 'اكتب سعر الساعة عشان الحساب يطلع صح.'), button('pri', 'سجّل دفع', () => addMoney(p, 'payout', o > 0 ? o : '')), book(p)), account(p)),
        h('div', null, h('section.panel', null, h('h2', null, 'البيانات'), facts(p)),
          list.length > 0 && h('section.panel', null, h('h2', null, 'آخر الحصص'), h('ul.plain', null, list.slice(0, 12).map(s => h('li.line', null, h('a.grow', { href: `#mark/${s.group_id}/${s.day}` }, G(s.group_id)?.name), h('span', null, shortDay(s.day)), h('span', null, mins(s.minutes)))))))),
    ];
  }
  const gone = () => [h('h1', null, 'مش موجود'), h('p', null, 'ممكن يكون اتمسح.'), h('a.btn.pri', { href: '#' }, 'الرئيسية')];

  /* ================================================================ money */
  const TYPE = { due: 'مطلوب', payment: 'مدفوع', payout: 'مدفوع' };
  const book = p => entries(p.id).length > 0 && h('ul.plain', null, entries(p.id).map(l => h('li.line', null, h('span.grow', null, TYPE[l.type], l.note && h('small', null, l.note)), h('span', null, shortDay(l.day)), h('b', null, money(l.amount)),
    h('button.icon', { type: 'button', 'aria-label': `امسح ${TYPE[l.type]} ${money(l.amount)}`, onclick: async () => {
      if (!await ask('تمسح السطر ده؟', `${TYPE[l.type]} ${money(l.amount)} يوم ${longDay(l.day)}.`, 'امسح', true)) return;
      try { await api.del('ledger', { id: l.id }); drop(S.ledger, x => x.id === l.id); toast('اتمسح'); redraw(); } catch (e) { toast(errText(e), true); }
    } }, icon('x')))));
  function addMoney(p, type, amount = '') {
    const a = field('المبلغ بالجنيه', { type: 'number', min: 0.01, step: 'any', inputMode: 'decimal', required: true, value: amount }), on = field('اليوم', { type: 'date', value: iso(), required: true }), note = field('ملاحظة', { maxLength: 200, placeholder: type === 'due' ? 'اشتراك ديسمبر' : 'كاش، فودافون كاش، تحويل' });
    const d = sheet(type === 'due' ? `مبلغ مطلوب من ${first(p.name)}` : type === 'payment' ? `دفعة من ${first(p.name)}` : `دفع لـ ${first(p.name)}`, form('احفظ', async () => {
      S.ledger.push(await api.put('ledger', { person_id: p.id, type, amount: +a.value, day: on.value, note: note.value })); d.close(); toast('اتسجل'); redraw();
    }, a, on, note));
    d.classList.add('small');
  }
  function moneyPage(sub) {
    const month = /^\d{4}-\d\d$/.test(sub) ? sub : iso().slice(0, 7), step = n => { const d = at(month + '-15'); d.setMonth(d.getMonth() + n); return iso(d).slice(0, 7); };
    const inMonth = t => sum(S.ledger.filter(l => l.type === t && l.day.startsWith(month)), l => l.amount), debt = pupils().map(p => [p, owes(p.id)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
    const staff = canTeach().concat(crew().filter(p => p.status !== 'active')).map(p => [p, pay(p.id, month), left(p.id)]).filter(x => x[1].n || x[2] > 0), cost = sum(staff, x => x[1].total);
    return [h('div.head', null, h('h1', null, 'الفلوس')), h('div.month', null, h('a.icon', { href: '#money/' + step(-1), 'aria-label': 'الشهر اللي قبله' }, icon('prev')), h('b', null, monthName(month + '-15')), month < iso().slice(0, 7) ? h('a.icon', { href: '#money/' + step(1), 'aria-label': 'الشهر اللي بعده' }, icon('next')) : h('span.icon')),
      h('dl.sums', null, [['اتحصّل من الطلبة', inMonth('payment')], ['شغل الانستراكتورز', cost], ['الفرق', inMonth('payment') - cost]].map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, money(v))))),
      h('div.duo', null,
        h('section', null, h('h2', null, debt.length ? `عليهم فلوس: ${money(sum(debt, x => x[1]))}` : 'مفيش حد عليه فلوس'), debt.length > 0 && h('ul.list', null, debt.map(([p, o]) => h('li.file', null, h('a.grow', { href: '#student/' + p.id }, h('b', null, p.name), h('small', null, money(o))), p.phone && link(wa(p.phone, `أهلًا يا ${first(p.name)}، تذكير بسيط: باقي ${money(o)} في GN+‎. ينفع يوصلوا إمتى؟`), 'btn sm', 'تذكير'), button('pri sm', 'سجّل دفعة', () => addMoney(p, 'payment', o)))))),
        h('section', null, h('h2', null, 'الانستراكتورز'), !staff.length ? h('p.empty', null, 'مفيش حصص متسجلة الشهر ده.') : h('ul.list', null, staff.map(([p, x, o]) => h('li.file', null, h('a.grow', { href: '#instructor/' + p.id }, h('b', null, p.name), h('small', null, `${x.n ? `${W.session(x.n)}، ${mins(x.minutes)}، ${money(x.total)}` : 'مفيش حصص الشهر ده'}${o > 0 ? `. مستحق ${money(o)}` : ''}`)), o > 0 && button('pri sm', 'سجّل دفع', () => addMoney(p, 'payout', o))))))),
    ];
  }

  /* ================================================================ groups */
  function groups() {
    const open = S.groups.filter(g => g.open).sort((a, b) => a.level.localeCompare(b.level) || az(a, b)), shut = S.groups.filter(g => !g.open).sort(az), sub = g => `${P(g.instructor_id)?.name || 'من غير انستراكتور'}، ${W.student(g.members.length)}`;
    return [h('div.head', null, h('h1', null, 'المجموعات'), button('pri', [icon('plus'), 'مجموعة جديدة'], () => editGroup())),
      !S.groups.length ? empty('لسه مفيش مجموعات. المجموعة بتجمع الطلبة مع الانستراكتور والمواعيد والملفات.') : tiles(open, sub),
      shut.length > 0 && h('details', null, h('summary', null, `مجموعات خلصت (${shut.length})`), tiles(shut, sub))];
  }
  function editGroup(g) {
    const name = field('اسم المجموعة', { value: g?.name ?? '', required: true, maxLength: 60, placeholder: 'هولندي مسائي' }), lang = field('اللغة', { tag: 'select', options: Object.entries(LANG), value: g?.lang ?? 'nl' }), level = field('المستوى', { tag: 'select', options: LEVELS.map(x => [x, x]), value: g?.level ?? 'A1' });
    const who = field('الانستراكتور', { tag: 'select', options: [['', 'لسه'], ...canTeach().map(p => [p.id, p.name])], value: g?.instructor_id ?? '' }), url = field('لينك Zoom', { type: 'url', dir: 'ltr', value: g?.link ?? '', placeholder: 'https://zoom.us/j/…' }), note = field('ملاحظة للانستراكتور', { value: g?.note ?? '', maxLength: 500 });
    const box = h('div.slots'), rows = [];
    const addSlot = s => {
      const r = { d: field('اليوم', { tag: 'select', options: [6, 0, 1, 2, 3, 4, 5].map(i => [i, DAYS[i]]), value: s?.d ?? 6 }), t: field('الساعة', { type: 'time', value: s?.t ?? '19:00', required: true }), m: field('دقيقة', { type: 'number', min: 10, max: 720, step: 5, value: s?.m ?? 120, inputMode: 'numeric' }) };
      r.el = h('div.slot', null, r.d, r.t, r.m, h('button.icon', { type: 'button', 'aria-label': 'شيل الميعاد', onclick: () => { rows.splice(rows.indexOf(r), 1); r.el.remove(); } }, icon('x'))); rows.push(r); box.append(r.el);
    };
    (g ? g.slots : [null]).forEach(addSlot);
    const d = sheet(g ? 'عدّل المجموعة' : 'مجموعة جديدة', form('احفظ', async () => {
      const row = await api.put('groups', { ...(g ? { id: g.id } : {}), name: name.value, lang: lang.value, level: level.value, instructor_id: who.value || null, link: url.value, note: note.value, slots: rows.map(r => ({ d: +r.d.value, t: r.t.value, m: +r.m.value || 120 })) });
      if (!g) row.members = []; put(S.groups, row); d.close(); toast('اتحفظت'); g ? redraw() : go('group/' + row.id);
    }, name, h('div.two', null, lang, level), who, h('div.field', null, h('span.lab', null, 'المواعيد كل أسبوع'), box, button('sm', 'ضيف ميعاد', () => addSlot(rows.length ? { d: +rows.at(-1).d.value, t: rows.at(-1).t.value, m: +rows.at(-1).m.value } : null))), url, note));
  }
  function groupPage(id) {
    const g = G(id); if (!g) return gone();
    const list = g.members.map(P).filter(Boolean).sort(az), ss = sessionsOf(id), fs = S.files.filter(f => f.groups.includes(id)), now = iso();
    return [back('groups', 'المجموعات'), h('div.hero', null, tile(g.level), h('div', null, h('h1', null, nm(g.name)), h('p.under', null, `${LANG[g.lang]}، ${when(g.slots)}`), h('p.under', null, g.instructor_id && P(g.instructor_id) ? h('a', { href: '#instructor/' + g.instructor_id }, P(g.instructor_id).name) : 'لسه من غير انستراكتور'))),
      h('div.row', null, h('a.btn.pri', { href: `#mark/${id}/${now}` }, 'سجّل الحضور'), zoom(g), button('', [icon('edit'), 'عدّل'], () => editGroup(g))),
      h('div.duo', null,
        h('section', null, h('div.head', null, h('h2', null, W.student(list.length)), button('sm', 'ضيف طلبة', () => addMembers(g))), !list.length ? h('p.empty', null, 'المجموعة لسه فاضية.') : h('ul.list', null, list.map(p => { const r = rate(ss, p.id); return h('li.file', null, h('a.grow', { href: '#student/' + p.id }, h('b', null, p.name), h('small', null, r.all ? `الحضور ${r.came} من ${r.all}` : 'لسه من غير حضور')), p.status !== 'active' && tag('موقوف', 'bad'),
          h('button.icon', { type: 'button', 'aria-label': `شيل ${p.name} من المجموعة`, onclick: async () => { if (await ask(`تشيل ${first(p.name)} من المجموعة؟`, 'البيانات كلها هتفضل عندك، بس ملفات المجموعة هتتقفل.', 'شيل', true)) { try { await setGroups(p.id, [id], []); redraw(); } catch (e) { toast(errText(e), true); } } } }, icon('x'))); })),
          list.length > 0 && button('text', 'مبلغ مطلوب من كل المجموعة', () => dueAll(g, list))),
        h('div', null, h('section', null, h('h2', null, 'الحصص'), !ss.length ? h('p.empty', null, 'لسه مفيش حصص متسجلة.') : h('ul.list', null, ss.slice(0, 30).map(s => { const v = Object.values(s.att); return h('li', null, h('a.item', { href: `#mark/${id}/${s.day}` }, h('span.grow', null, h('b', null, longDay(s.day)), h('small', null, s.topic || 'من غير عنوان')), h('span', null, `${v.filter(x => x !== 'a').length} من ${v.length}`), icon('next'))); }))),
          fs.length > 0 && h('section', null, h('h2', null, 'ملفات المجموعة'), h('ul.list', null, fs.map(f => h('li', null, h('a.item', { href: '#file/' + f.id }, badge(f), h('span.grow', null, h('b', null, nm(f.title)))))))))),
      h('div.row.last', null, doer('text', g.open ? 'المجموعة خلصت' : 'رجّعها شغالة', async () => { put(S.groups, await api.put('groups', { id, open: !g.open })); toast(g.open ? 'اتنقلت للمجموعات اللي خلصت' : 'رجعت'); redraw(); }),
        button('text', 'امسح المجموعة', async () => { if (!await ask(`تمسح ${g.name}؟`, 'هتتمسح هي وكل حصصها وحضورها. الطلبة هيفضلوا. لو الكورس خلص، دوس «المجموعة خلصت» بدل المسح.', 'امسح نهائي', true)) return; try { await api.del('groups', { id }); drop(S.groups, x => x.id === id); drop(S.sessions, x => x.group_id === id); S.files.forEach(f => { f.groups = f.groups.filter(x => x !== id); }); toast('اتمسحت'); go('groups'); } catch (e) { toast(errText(e), true); } }))];
  }
  function addMembers(g) {
    const free = pupils().filter(p => p.status === 'active' && !g.members.includes(p.id)), on = new Set(), list = h('ul.ticks');
    const fill = q => mount(list, free.filter(p => !q || p.name.toLowerCase().includes(q)).map(p => h('li', null, h('label', null, h('input', { type: 'checkbox', checked: on.has(p.id), onchange: e => e.target.checked ? on.add(p.id) : on.delete(p.id) }), h('span.grow', null, p.name), h('small', null, [p.level, groupsOf(p.id).map(x => x.name).join('، ')].filter(Boolean).join('، '))))));
    fill('');
    const d = sheet(`ضيف طلبة لـ ${g.name}`, !free.length ? h('p', null, 'كل الطلبة موجودين في المجموعة، أو لسه مضفتش طلبة.') : form('ضيفهم', async () => {
      if (!on.size) { toast('اختار طالب واحد على الأقل.', true); return; }
      await api.many('members', [...on].map(person_id => ({ group_id: g.id, person_id })), 'group_id,person_id'); g.members.push(...on); d.close(); toast(`اتضاف ${W.student(on.size)}`); redraw();
    }, field('دوّر', { type: 'search', oninput: e => fill(e.target.value.trim().toLowerCase()) }), list));
  }
  function dueAll(g, list) {
    const a = field('المبلغ على كل طالب', { type: 'number', min: 0.01, step: 'any', inputMode: 'decimal', required: true }), note = field('ملاحظة', { maxLength: 200, value: `اشتراك ${monthName(iso())}` }), who = list.filter(p => p.status === 'active');
    const d = sheet('مبلغ مطلوب من المجموعة', h('p', null, `هيتسجل على ${W.student(who.length)}.`), form('سجّله', async () => { S.ledger.push(...await api.many('ledger', who.map(p => ({ person_id: p.id, type: 'due', amount: +a.value, note: note.value, day: iso() })))); d.close(); toast('اتسجل'); redraw(); }, a, note)); d.classList.add('small');
  }
  function mark(id, day) {
    const g = G(id); if (!g) return gone();
    return [back('group/' + id, g.name), h('h1', null, 'الحضور'), attendance({ group: g, members: g.members.map(P).filter(p => p && p.status === 'active').sort(az), sessions: sessionsOf(id), day: day || iso(), back: () => go('group/' + id),
      async save(...a) { const s = await api.saveSession(id, ...a); put(S.sessions, s); } })];
  }

  /* ================================================================ requests */
  function requests() {
    const list = [...S.requests].sort((a, b) => b.created_at.localeCompare(a.created_at));
    return [back('', 'الرئيسية'), h('h1', null, 'طلبات التسجيل'), !list.length ? empty('مفيش طلبات مستنية. ابعت لينك التسجيل لطلبتك، وكل واحد يسجل هيظهر هنا.', h('a.btn', { href: '#settings' }, 'هات لينك التسجيل')) : h('ul.list', null, list.map(r => {
      const known = S.people.find(p => p.phone === r.phone), gs = r.kind === 'student' && S.groups.some(g => g.open) && field('المجموعة', { tag: 'select', options: [['', 'من غير مجموعة دلوقتي'], ...S.groups.filter(g => g.open).sort(az).map(g => [g.id, g.name])] });
      const gone = () => { drop(S.requests, x => x.id === r.id); };
      return h('li.req', null, h('h2', null, r.name, ' ', tag(r.kind === 'student' ? 'طالب' : 'انستراكتور')), kv([['الموبايل', showPhone(r.phone)], r.level && ['المستوى', r.level], r.note && ['كتب', r.note], ['سجل', ago(r.created_at)]]),
        known && h('p.note', null, known.kind === r.kind ? `الرقم ده عندك باسم ${known.name}، وهيتربط ببياناته.` : `الرقم ده عندك باسم ${known.name} كـ${known.kind === 'student' ? 'طالب' : known.kind === 'admin' ? 'إدارة' : 'انستراكتور'}. عدّل الرقم الأول لو ده حد تاني.`), gs,
        h('div.row', null, doer('pri', 'اقبل', async () => {
          const id = await api.approve(r.id, r.kind, gs?.value); gone(); const s = await api.all(); S = s; S.sessions.forEach(x => { x.att ||= {}; }); redraw();
          sheet('اتقبل', h('p', null, `حساب ${r.name} اتفتح.`), h('div.row', null, link(wa(r.phone, `أهلًا يا ${first(r.name)}، حسابك على منصة GN+‎ اتفعّل. ادخل من هنا: ${ROOT}`), 'btn pri', 'ابعت رسالة على واتساب'), button('', 'افتح الصفحة', () => { $('dialog').close(); go(`${r.kind}/${id}`); }))).classList.add('small');
        }, { disabled: !!known && known.kind !== r.kind }), button('', 'ارفض', async () => { if (await ask(`ترفض ${r.name}؟`, 'الطلب والحساب هيتمسحوا.', 'ارفض', true)) try { await api.account('remove', { request: r.id }); gone(); toast('اترفض'); redraw(); } catch (e) { toast(errText(e), true); } }), link(wa(r.phone, `أهلًا يا ${first(r.name)}، `), 'btn quiet', 'واتساب')));
    }))];
  }

  /* ================================================================ files */
  const whom = f => chips('مين يشوفه', [{ id: 'all', name: 'كل الطلبة' }, ...S.groups.filter(g => g.open || f?.groups.includes(g.id)).sort(az), { id: 'staff', name: 'الانستراكتورز بس' }], f ? (f.audience === 'groups' ? f.groups : [f.audience]) : ['all'], { solo: 'all', change: null });
  const reach = c => { const v = c.value; if (!v.length) { toast('اختار مين يشوفه.', true); return null; } return v.includes('all') ? { audience: 'all', groups: [] } : v.filter(x => x !== 'staff').length ? { audience: 'groups', groups: v.filter(x => x !== 'staff') } : { audience: 'staff', groups: [] }; };
  const shelfField = v => { const l = h('datalist', { id: 'folders' }, folders(S.files).map(x => h('option', { value: x }))), f = field('الفولدر', { value: v ?? '', maxLength: 60, list: 'folders', placeholder: 'كتاب A1' }, 'اختياري. اكتب اسم جديد أو اختار من الموجود.'); f.append(l); return f; };
  const saveGroups = async (id, gs) => { await api.del('file_groups', { file_id: id }); await api.many('file_groups', gs.map(group_id => ({ file_id: id, group_id })), 'file_id,group_id'); F(id).groups = gs; };
  let folder = null;
  function files() {
    const used = sum(S.files, f => f.size), names = folders(S.files); if (folder !== null && !names.includes(folder)) folder = null;
    const list = S.files.filter(f => folder === null || f.folder === folder).sort((a, b) => b.created_at.localeCompare(a.created_at));
    const input = h('input', { type: 'file', multiple: true, hidden: true, onchange: () => { if (input.files.length) upload([...input.files]); input.value = ''; } });
    const page = h('div.drop', { ondragover: e => { e.preventDefault(); page.classList.add('over'); }, ondragleave: e => { if (!page.contains(e.relatedTarget)) page.classList.remove('over'); }, ondrop: e => { e.preventDefault(); page.classList.remove('over'); if (e.dataTransfer.files.length) upload([...e.dataTransfer.files]); } },
      h('div.head', null, h('h1', null, 'الملفات'), button('pri', [icon('up'), 'ارفع ملفات'], () => input.click()), button('', 'ضيف لينك', () => editLink()), input),
      !S.files.length ? empty('ارفع أي ملف: درس HTML أو PDF أو Word أو صوت أو صور، لحد 50 ميجا للملف. الفيديو ارفعه على YouTube وضيفه كلينك.') : [
        names.length > 0 && h('div.filter', { role: 'group', 'aria-label': 'الفولدرات' }, [[null, 'كل الملفات'], ...names.map(n => [n, n])].map(([v, t]) => h('button.chip', { type: 'button', 'aria-pressed': String(folder === v), onclick: () => { folder = v; redraw(); } }, nm(t)))),
        h('ul.list', null, list.map(f => { const n = S.study.filter(s => s.file_id === f.id && s.opens).length; return h('li', null, h('a.item', { href: '#file/' + f.id }, badge(f), h('span.grow', null, h('b', null, nm(f.title)), h('small', null, [audience(f), n && `فتحه ${W.student(n)}`].filter(Boolean).join('، '))), !f.shown && tag('مخفي', 'wait'), icon('next'))); })),
        h('p.note', null, `المساحة: ${bytes(used)} من 1 جيجا.`)]);
    return page;
  }
  async function titleOf(file) {
    if (/html?$/.test(ext(file.name))) { const m = /<title[^>]*>([^<]{2,160})<\/title>/i.exec(await file.slice(0, 4000000).text()); if (m) { const t = new DOMParser().parseFromString(m[1], 'text/html').body.textContent.trim(); if (t) return t; } }
    return file.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim().slice(0, 160) || file.name;
  }
  async function upload(list) {
    const big = list.filter(f => f.size > MAX), ok = list.filter(f => f.size <= MAX && f.size);
    if (big.length) toast(errText({ code: 'too-big' }), true);
    if (!ok.length) return;
    const rows = await Promise.all(ok.map(async file => ({ file, title: field(ok.length > 1 ? 'اسم الملف' : 'الاسم اللي هيظهر للطلبة', { value: await titleOf(file), required: true, maxLength: 160 }), bar: h('i') })));
    const dir = shelfField(folder), who = whom(); let done = 0;
    const d = sheet(ok.length === 1 ? 'ارفع ملف' : `ارفع ${W.file(ok.length)}`, form('ارفع', async () => {
      const r = reach(who); if (!r) return;
      for (const x of rows) {
        if (x.ok) continue;
        x.el.classList.add('going');
        const e = ext(x.file.name), path = `${crypto.randomUUID()}${e ? '.' + e : ''}`, html = /^html?$/.test(e);
        const file = html ? new File([x.file], 'a.html', { type: 'text/html' }) : x.file;
        await api.upload(file, path, p => x.bar.style.setProperty('--v', p));
        let row; try { row = await api.put('files', { kind: html ? 'html' : 'file', title: x.title.value, folder: dir.value, path, name: x.file.name, mime: file.type, size: file.size, audience: r.audience }); }
        catch (err) { await api.unstore([path]).catch(() => {}); throw err; }
        S.files.push({ ...row, groups: [] }); if (r.groups.length) await saveGroups(row.id, r.groups);
        x.ok = true; done++; x.el.classList.add('ok');
      }
      d.close(); toast(done === 1 ? 'الملف اترفع' : `اترفع ${W.file(done)}`); redraw();
    }, rows.map(x => x.el = h('div.up', null, x.title, h('small', null, ltr(x.file.name), `، ${bytes(x.file.size)}`), h('div.bar', { 'aria-hidden': 'true' }, x.bar))), ok.some(f => /html?$/.test(ext(f.name))) && h('p.note', null, 'ملفات HTML بتشتغل جوه المنصة، فارفع بس اللي انت عامله أو واثق في مصدره.'), dir, who));
    d.addEventListener('close', () => { if (done) redraw(); });
  }
  function editLink() {
    const url = field('اللينك', { type: 'url', dir: 'ltr', required: true, placeholder: 'https://' }), title = field('الاسم', { required: true, maxLength: 160 }), dir = shelfField(folder), who = whom();
    const d = sheet('ضيف لينك', form('ضيفه', async () => { const r = reach(who); if (!r) return; if (!/^https?:\/\/\S+\.\S+/i.test(url.value)) { toast('اللينك لازم يبدأ بـ https://', true); return; } const row = await api.put('files', { kind: 'link', url: url.value, title: title.value, folder: dir.value, audience: r.audience }); S.files.push({ ...row, groups: [] }); if (r.groups.length) await saveGroups(row.id, r.groups); d.close(); toast('اتضاف'); redraw(); }, url, title, dir, who));
  }
  function editFile(f) {
    const title = field('الاسم', { value: f.title, required: true, maxLength: 160 }), dir = shelfField(f.folder), note = field('وصف صغير', { value: f.note, maxLength: 500 }), url = f.kind === 'link' && field('اللينك', { type: 'url', dir: 'ltr', value: f.url, required: true }), who = whom(f), swap = f.kind !== 'link' && field('استبدل الملف بنسخة جديدة', { type: 'file', accept: f.kind === 'html' ? '.html,.htm' : undefined }, 'سيبه فاضي لو هتعدل البيانات بس. تقدم الطلبة بيفضل محفوظ.');
    const d = sheet('عدّل الملف', form('احفظ', async () => {
      const r = reach(who); if (!r) return; const more = {}, n = swap && swap.input.files[0], old = f.path;
      if (n) { if (n.size > MAX) throw { code: 'too-big' }; const e = ext(n.name), html = /^html?$/.test(e); if ((f.kind === 'html') !== html) { toast('النوع مختلف. ارفعه كملف جديد.', true); return; } const path = `${crypto.randomUUID()}${e ? '.' + e : ''}`, file = html ? new File([n], 'a.html', { type: 'text/html' }) : n; await api.upload(file, path); Object.assign(more, { path, name: n.name, mime: file.type, size: file.size }); }
      put(S.files, await api.put('files', { id: f.id, title: title.value, folder: dir.value, note: note.value, audience: r.audience, ...(url ? { url: url.value } : {}), ...more })); await saveGroups(f.id, r.groups);
      if (n) await api.unstore([old]).catch(() => {});
      d.close(); toast('اتحفظ'); redraw();
    }, title, dir, note, url, who, swap));
  }
  function filePage(id) {
    const f = F(id); if (!f) return gone();
    const st = S.study.filter(s => s.file_id === id && P(s.person_id)).sort((a, b) => b.last_at.localeCompare(a.last_at)), wrong = mistakes(st);
    return [back('files', 'الملفات'), h('h1', null, nm(f.title)), h('p.under', null, [kindOf(f), f.folder, f.size && bytes(f.size), `بيشوفه: ${audience(f)}`].filter(Boolean).join('، ')), !f.shown && h('p', null, tag('مخفي عن الكل', 'wait')),
      h('div.row', null, doer('pri', 'افتحه', () => openFile(f)), button('', [icon('edit'), 'عدّل'], () => editFile(f)), doer('', f.shown ? 'اخفيه' : 'اظهره', async () => { put(S.files, await api.put('files', { id, shown: !f.shown })); toast(f.shown ? 'اتخفى' : 'ظهر'); redraw(); }),
        button('text', 'امسح', async () => { if (!await ask(`تمسح «${f.title}»؟`, 'الملف هيختفي من عند الكل ومعاه نتايج الطلبة فيه.', 'امسح نهائي', true)) return; try { await api.del('files', { id }); if (f.path) await api.unstore([f.path]).catch(() => {}); drop(S.files, x => x.id === id); drop(S.study, x => x.file_id === id); toast('اتمسح'); go('files'); } catch (e) { toast(errText(e), true); } })),
      h('div.duo', null, h('section', null, h('h2', null, st.length ? `فتحه ${W.student(st.length)}` : 'لسه محدش فتحه'), st.length > 0 && h('ul.list', null, st.map(s => { const b = best(s.quizzes); return h('li', null, h('a.item', { href: '#student/' + s.person_id }, h('span.grow', null, h('b', null, P(s.person_id).name), h('small', null, `${mins(s.minutes)}، ${ago(s.last_at)}`)), b && h('span', null, `${b.s} من ${b.n}`))); }))),
        wrong.length > 0 && h('section.panel', null, h('h2', null, 'أكتر الأخطاء'), ranked(wrong)))];
  }

  /* ================================================================ bringing a list in */
  function importer() {
    const kind = pick('بيانات مين؟', [['student', 'طلبة'], ['instructor', 'انستراكتورز']], 'student', () => raw && review()), out = h('div'); let raw = null;
    const file = h('input', { type: 'file', accept: '.xlsx,.csv,.tsv,.txt', hidden: true, onchange: async () => { const f = file.files[0]; file.value = ''; if (f) try { raw = await rowsOf(f); review(); } catch (e) { console.error(e); toast(e.code === 'old-excel' ? 'ده ملف Excel قديم (xls). احفظه xlsx وجرّب تاني.' : 'مقدرتش أقرا الملف. جرّب تنسخ الخلايا وتلصقها تحت.', true); } } });
    const paste = field('أو الصق الخلايا هنا', { tag: 'textarea', rows: 5, placeholder: 'سارة عادل\t01012345678\tA1' }, 'حدد الخلايا في Excel أو Google Sheets وانسخها والصقها زي ما هي.');
    paste.input.addEventListener('input', () => { const t = paste.input.value; if (t.trim()) { raw = tidy(csv(t)); review(); } });
    function review() {
      if (!raw?.length) { toast('الملف فاضي.', true); return; }
      const g = guess(raw), opts = [['', 'مش موجود'], ...g.titles.map((t, i) => [i, t])], keys = kind.value === 'student' ? [['name', 'الاسم'], ['phone', 'الموبايل'], ['level', 'المستوى'], ['group', 'المجموعة'], ['note', 'ملاحظات']] : [['name', 'الاسم'], ['phone', 'الموبايل'], ['level', 'بيدرّس إيه'], ['rate', 'سعر الساعة'], ['note', 'ملاحظات']];
      const sel = Object.fromEntries(keys.map(([k, t]) => [k, field(t, { tag: 'select', options: opts, value: g.map[k] ?? '', onchange: () => paint() })]));
      const into = kind.value === 'student' && S.groups.some(x => x.open) && field('حط الكل في مجموعة', { tag: 'select', options: [['', 'لأ'], ...S.groups.filter(x => x.open).sort(az).map(x => [x.id, x.name])] });
      const info = h('div'), shown = h('div.scroll'); let plan;
      function paint() {
        const col = k => sel[k].value === '' ? null : +sel[k].value, cell = (r, k) => col(k) === null ? '' : r[col(k)] || '', seen = new Set(); plan = { fresh: [], old: [], bad: 0, groups: new Map() };
        for (const r of g.body) {
          const name = cell(r, 'name').replace(/\s+/g, ' ').slice(0, 80), n = phoneOf(cell(r, 'phone')), phone = /^\d{8,15}$/.test(n) ? n : null;
          if (name.length < 2 || (phone && seen.has(phone))) { plan.bad++; continue; }
          if (phone) seen.add(phone);
          const lv = cell(r, 'level'), x = { kind: kind.value, name, phone, level: kind.value === 'student' ? (/[ABC][0-2]/i.exec(lv)?.[0] || '').toUpperCase() : lv.slice(0, 60), note: cell(r, 'note').slice(0, 2000), ...(kind.value === 'instructor' ? { rate: parseFloat(cell(r, 'rate').replace(/[^\d.]/g, '')) || 0 } : {}) };
          const known = S.people.find(p => (phone && p.phone === phone) || (!phone && p.kind === x.kind && p.name === name)), gn = kind.value === 'student' ? cell(r, 'group').trim().slice(0, 60) : '';
          (known ? plan.old : plan.fresh).push({ x, known, gn }); if (gn && !S.groups.some(v => v.name.toLowerCase() === gn.toLowerCase())) plan.groups.set(gn.toLowerCase(), { name: gn, level: x.level || 'A1' });
        }
        const nophone = plan.fresh.filter(f => !f.x.phone).length, who = kind.value === 'student' ? W.student : W.teacher;
        mount(info, h('p.big', null, plan.fresh.length ? `هيتضاف ${who(plan.fresh.length)}` : 'مفيش حد جديد يتضاف'), [plan.old.length && `موجودين عندك قبل كده: ${plan.old.length}. بياناتهم هتفضل زي ما هي.`, plan.bad && `صفوف هتتساب عشان الاسم فاضي أو الرقم متكرر: ${plan.bad}.`, nophone && `من غير رقم موبايل صحيح: ${nophone}. هيتضافوا من غير رقم.`, plan.groups.size && `هتتعمل مجموعات جديدة: ${[...plan.groups.values()].map(v => v.name).join('، ')}.`].filter(Boolean).map(t => h('p', null, t)));
        mount(shown, h('table', null, h('tr', null, keys.map(([, t]) => h('th', null, t))), g.body.slice(0, 6).map(r => h('tr', null, keys.map(([k]) => h('td', null, nm(cell(r, k))))))));
      }
      paint();
      mount(out, h('section.panel', null, h('h2', null, 'راجع الأعمدة'), h('div.cols3', null, Object.values(sel)), shown, info, into, doer('pri wide', 'ضيفهم', async () => {
        if (sel.name.value === '') { toast('اختار عمود الاسم.', true); return; }
        const all = [...plan.old.map(o => ({ ...o, id: o.known.id }))], made = [];
        for (const v of plan.groups.values()) { const row = await api.put('groups', { name: v.name, level: LEVELS.includes(v.level) ? v.level : 'A1', slots: [] }); S.groups.push({ ...row, members: [] }); }
        for (let i = 0; i < plan.fresh.length; i += 200) { const part = plan.fresh.slice(i, i + 200), rows = await api.many('people', part.map(f => f.x)); S.people.push(...rows); made.push(...rows); part.forEach(f => { const r = rows.find(y => f.x.phone ? y.phone === f.x.phone : y.name === f.x.name && !all.some(z => z.id === y.id)); if (r) all.push({ ...f, id: r.id }); }); }
        const pairs = all.flatMap(a => [a.gn && S.groups.find(v => v.name.toLowerCase() === a.gn.toLowerCase())?.id, into?.value].filter(Boolean).map(group_id => ({ group_id, person_id: a.id }))).filter((x, i, l) => l.findIndex(y => y.group_id === x.group_id && y.person_id === x.person_id) === i && P(x.person_id)?.kind === 'student');
        for (let i = 0; i < pairs.length; i += 400) await api.many('members', pairs.slice(i, i + 400), 'group_id,person_id');
        pairs.forEach(x => G(x.group_id).members.includes(x.person_id) || G(x.group_id).members.push(x.person_id));
        toast(made.length ? `اتضاف ${(kind.value === 'student' ? W.student : W.teacher)(made.length)}` : 'اتحدّثت المجموعات'); go(kind.value === 'student' ? 'students' : 'instructors');
      })));
      out.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
    return [back('students', 'الطلبة'), h('h1', null, 'استورد بيانات'), h('section.panel', null, kind, h('div.row', null, button('pri', [icon('up'), 'اختار ملف Excel أو CSV'], () => file.click()), file), paste), out];
  }

  /* ================================================================ settings */
  function settings() {
    const admins = S.people.filter(p => p.kind === 'admin').sort(az), msg = `أهلًا بيك في GN+‎.\nاعمل حسابك على المنصة من هنا: ${ROOT}#new\nأول ما نوافق هتلاقي ملفاتك ومواعيدك.`;
    return [h('h1', null, 'الإعدادات'),
      h('div.duo', null, h('div', null,
        h('section.panel', null, h('h2', null, 'لينكات التسجيل'), h('p', null, 'ابعت اللينك في جروب الواتساب. كل واحد يكتب بياناته ويختار باسورد، وانت توافق.'), h('div.row', null, button('pri', 'انسخ رسالة الطلبة', () => copy(msg, 'الرسالة اتنسخت')), button('', 'انسخ لينك الانستراكتورز', () => copy(`${ROOT}#new-instructor`, 'اللينك اتنسخ')))),
        h('section.panel', null, h('h2', null, 'الإدارة'), h('ul.plain', null, admins.map(p => h('li.line', null, h('span.grow', null, p.name, h('small', null, p.login ? 'الحساب شغال' : 'لسه من غير حساب')), p.id === me.id ? tag('انت') : doer('sm', 'لينك دخول', () => sendLink(p))))), button('', 'ضيف حد للإدارة', () => {
          const n = field('الاسم بالكامل', { required: true, minLength: 2 }), ph = field('رقم الموبايل', { type: 'tel', dir: 'ltr', required: true }), d = sheet('حد جديد في الإدارة', h('p', null, 'حساب الإدارة بيشوف ويعدل كل حاجة، ومعاها الفلوس.'), form('ضيفه', async () => { const v = phoneOf(ph.value); if (!/^\d{8,15}$/.test(v)) throw { error: 'phone' }; const x = put(S.people, await api.put('people', { kind: 'admin', name: n.value, phone: v })); d.close(); redraw(); await sendLink(x); }, n, ph)); d.classList.add('small');
        }))),
        h('div', null, h('section.panel', null, h('h2', null, 'نسخة من البيانات'), h('p', null, 'نزّلها كل فترة واحتفظ بيها عندك.'), h('div.row', null, button('', 'الطلبة والانستراكتورز (Excel)', exportPeople), button('', 'كل البيانات', () => save(JSON.stringify(S, null, 1), `gn-plus-${iso()}.json`, 'application/json')))),
          h('section.panel', null, h('h2', null, 'الباسورد بتاعك'), passwordForm(api))))];
  }
  function save(text, name, type) { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.append(a); a.click(); a.remove(); }
  function exportPeople() {
    const cell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };      // a leading = would run as a formula
    const rows = [['النوع', 'الاسم', 'الموبايل', 'الإيميل', 'المستوى', 'المجموعات', 'الحالة', 'بدأ', 'الحضور', 'باقي / مستحق', 'ملاحظات'], ...S.people.map(p => { const r = rate(marksOf(p.id), p.id); return [{ student: 'طالب', instructor: 'انستراكتور', admin: 'إدارة' }[p.kind], p.name, p.phone?.replace(/^20(1\d{9})$/, '0$1'), p.email, p.level, (p.kind === 'student' ? groupsOf(p.id) : teaching(p.id)).map(g => g.name).join('، '), { active: 'شغال', paused: 'موقوف', left: 'ساب' }[p.status], p.since, r.all ? `${r.came} من ${r.all}` : '', p.kind === 'student' ? owes(p.id) : left(p.id), p.note]; })];
    save('\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n'), `gn-plus-${iso()}.csv`, 'text/csv');
  }

  /* ================================================================ */
  const PAGES = { '': home, home, gaps: gapsPage, students, student, instructors, instructor, groups, group: groupPage, mark, requests, files, file: filePage, money: moneyPage, import: importer, settings };
  const UNDER = { student: 'students', import: 'students', instructor: 'instructors', group: 'groups', mark: 'groups', file: 'files', requests: '', gaps: '', home: '' };
  return {
    nav: () => [['', 'الرئيسية', S.requests.length], ['students', 'الطلبة'], ['instructors', 'الانستراكتورز'], ['groups', 'المجموعات'], ['files', 'الملفات'], ['money', 'الفلوس'], ['settings', 'الإعدادات']],
    page(route) { sums = null; const [p, ...a] = route.split('/'); return { tab: UNDER[p] ?? p, body: (Object.hasOwn(PAGES, p) ? PAGES[p] : gone)(...a) }; },
    reload: load, file: F,
  };
}
