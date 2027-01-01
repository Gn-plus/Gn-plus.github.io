/* The office: home, students, instructors, groups, attendance, money, and the switches of the platform.
   The library lives in library.js, logins and kinds of accounts in accounts.js, appointments in calendar.js; they share X. */
import {
  h, mount, button, doer, field, chips, pick, form, sheet, ask, actions, toggle, tag, empty, kv, icon, toast, link, nm, say, ltr, wa, showPhone, phoneOf, first,
  W, mins, money, iso, dayFrom, at, DAY, longDay, shortDay, monthName, ago, errText, limit, no, avatar, meter,
} from './ui.js';
import { DAYS, LANG, tile, tiles, when, clock, lessonsOn, rate, strip, attendance, activity, lastDays, ranked, best, mistakes, zoom, passwordForm, passNotice, sign, byLevel, langOf, crest, oneOf, belongs, weekHouses, kindOf } from './shared.js';
import { spread, shift } from './agenda.js';
import { rowsOf, tidy, csv, guess } from './sheet.js';
import { library } from './library.js';
import { accounts } from './accounts.js';
import { calendar } from './calendar.js';
import { fingerNotice, fingerPanel } from './finger.js';
import { bellPanel } from './remind.js';
import { appNotice, appPanel } from './phone.js';
import { devicePanel } from './device.js';
import { painting, hello } from './street.js';
import { signs, byNeed, followRow } from './follow.js';
import { certify, reportOn } from './paper.js';
import { lookPanel } from './people.js';
import { newNotice } from './fresh.js';
import { stats, profileStats, profileTips } from './stats.js';
import { codeTag } from './shared.js';

const LEVELS = ['A0', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'], SIGN = 'Meneer Mahmoud Alaswany';

/* what a switch says as long as nobody touched it; app.flag() in the database has the same list */
const ON = ['join_student', 'join_instructor', 's_lessons', 's_attendance', 's_results', 'i_results'];

export async function office({ api, me, openFile, redraw, lookAs }) {
  let S;
  const load = async still => { const x = await limit(api.all(), 40000); if (still && !still()) return false; S = x; S.courses ||= []; for (const s of S.sessions) s.att ||= {}; return true; };
  await load();
  const go = r => { if (location.hash.slice(1) === r) redraw(); else location.hash = r; };

  /* ---- looking things up ---- */
  const P = id => S.people.find(p => p.id === id), G = id => S.groups.find(g => g.id === id), F = id => S.files.find(f => f.id === id), A = id => S.academies.find(a => a.id === id);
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
  const back = (r, t) => h('a.back', { href: '#' + r }, icon('back'), t);
  const days14 = ids => { const set = new Set(ids); return lastDays(14).map(d => [d, sum(S.days.filter(x => x.day === d && set.has(x.person_id)), x => x.minutes)]); };
  const missed = () => S.groups.filter(g => g.open && g.members.length).flatMap(g => lessonsOn(g, [dayFrom(-7), iso(g.created_at)].sort()[1], dayFrom(-1)).filter(l => !S.sessions.some(s => s.group_id === g.id && s.day === l.day)).map(l => ({ g, ...l }))).sort((a, b) => b.day.localeCompare(a.day));

  const gone = () => [h('h1', null, 'مش موجود'), h('p', null, 'ممكن يكون اتمسح.'), h('a.btn.pri', { href: '#' }, 'الرئيسية')];
  /* what a student can open, and how far along */
  const single = (c, id) => c.people.find(x => x.id === id), runs = x => !!x && (!x.until || x.until >= iso());
  const coursesOf = id => S.courses.filter(c => c.shown && c.audience !== 'staff' && (c.audience === 'all' || c.academies.includes(P(id).academy_id) || c.groups.some(g => G(g)?.members.includes(id)) || runs(single(c, id)))).sort(byLevel);
  const progressIn = (c, id) => { const fs = S.files.filter(f => f.course_id === c.id && f.shown && f.audience !== 'staff'), st = new Map(S.study.filter(s => s.person_id === id).map(s => [s.file_id, s])); return [fs.filter(f => { const s = st.get(f.id); return s && (s.finished || s.pct >= 1); }).length, fs.length]; };

  /* the kinds of accounts there are to choose from: the two of the house, and the other academies if the office switched them on. What is chosen already stays */
  const kinds = (...keep) => S.academies.filter(a => a.plain || a.slug === 'gn' || a.open || flag('academies') || keep.includes(a.id));

  const X = { api, me, redraw, go, openFile, back, gone, put, drop, sum, az, P, G, A, reload: () => load(), editPerson: (...a) => editPerson(...a), editGroup: (...a) => editGroup(...a), kinds, flag: k => flag(k), get S() { return S; } };
  const lib = library(X), acc = accounts(X), st = stats({ S: () => S, P, F, pupils, groupsOf, back, redraw });
  const cal = calendar({ api, me, redraw, go, can: { mark: true, move: true }, data: () => ({ events: S.events, groups: S.groups, academies: S.academies }),
    saveGroup: async (g, moves) => put(S.groups, await api.put('groups', { id: g.id, moves })),
    /* a lesson moved or fell out: the group should hear it */
    tell(g, text, until) {
      const msg = `${g.name}: ${text}`, d = sheet('بلّغ المجموعة', h('p.letter', null, msg), h('div.row', null, doer('pri', [icon('horn'), 'نزّله إعلان للمجموعة'], async () => { await post({ text: msg, audience: 'groups', groups: [g.id], academies: [], until }); d.close(); toast('الإعلان نزل للمجموعة'); }), link(`https://wa.me/?text=${encodeURIComponent(msg)}`, 'btn', icon('chat'), 'ابعته على واتساب'))); d.classList.add('small');
    } });

  /* ================================================================ home */
  /* the five students who studied most in the last 7 days: a reason to say well done */
  function stars() {
    const from = dayFrom(-7), by = new Map(), days = new Map(), on = new Set(pupils().filter(p => p.status === 'active').map(p => p.id));
    for (const d of S.days) if (d.day > from && d.minutes > 0 && on.has(d.person_id)) { by.set(d.person_id, (by.get(d.person_id) || 0) + d.minutes); days.set(d.person_id, (days.get(d.person_id) || 0) + 1); }
    const top = [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, m]) => ({ p: P(id), m, d: days.get(id) })).filter(x => x.p);
    if (top.length < 2) return null;
    return h('section.panel.stars', null, h('div.head', null, h('h2', null, 'نجوم الأسبوع'), h('small.under', null, 'أكتر الطلبة مذاكرة آخر 7 أيام')),
      h('ol.star-list', null, top.map((x, i) => h('li', { cls: 'r' + (i + 1) }, h('span.rank', { 'aria-label': `المركز ${i + 1}` }, i < 3 ? icon('medal') : i + 1),
        h('a.grow', { href: '#student/' + x.p.id }, h('b', null, nm(x.p.name)), h('small', null, [mins(x.m), `${W.day(x.d)} من 7`, x.p.code && `كود ${x.p.code}`].filter(Boolean).join('، '))),
        x.p.phone && link(wa(x.p.phone, `برافو يا ${first(x.p.name)}! اسمك في نجوم الأسبوع على GN+، من أكتر الطلبة مذاكرة آخر 7 أيام. استمرار جميل.`), 'btn sm', icon('chat'), 'تهنئة')))));
  }
  function home() {
    const now = iso(), today = cal.today(), clockNow = new Date().toTimeString().slice(0, 5);
    const gaps = missed(), debt = pupils().filter(p => p.status !== 'left' && owes(p.id) > 0), unpaid = crew().filter(p => left(p.id) > 0), off = acc.batch(acc.lack()), active = pupils().filter(p => p.status === 'active'), wrong = mistakes(S.study);
    const todo = [
      S.requests.length && [S.requests.length, 'سجلوا ومستنيين موافقتك', 'accounts'],
      acc.stuck().length && [acc.stuck().length, 'نسيوا الباسورد ومستنيين لينك', 'accounts'],
      gaps.length && [gaps.length, 'حصص فاتت من غير حضور متسجل', 'gaps'],
      off.length && [off.length, 'لسه من غير حساب دخول', 'accounts'],
      debt.length && [debt.length, `طلبة عليهم فلوس، المجموع ${money(sum(debt, p => owes(p.id)))}`, 'money'],
      unpaid.length && [unpaid.length, `انستراكتورز ليهم فلوس، المجموع ${money(sum(unpaid, p => left(p.id)))}`, 'money'],
    ].filter(Boolean);
    const lesson = o => {
      const g = o.g, done = g && S.sessions.some(s => s.group_id === g.id && s.day === now), a = A(o.academy_id);
      return h('li.today', { cls: o.t < clockNow && !g ? 'past' : '' }, g ? tile(g.level) : crest(a) || h('span.sign', null, icon('calendar')), h('button.grow', { type: 'button', onclick: () => cal.show(o) }, h('b', null, nm(o.title)), h('small', null, [clock(o.t), g ? P(g.instructor_id)?.name || 'من غير انستراكتور' : cal.place(o)].filter(Boolean).join('، '))),
        g ? done ? h('a.tag.good', { href: `#mark/${g.id}/${now}` }, 'الحضور اتسجل') : h('a.btn.pri.sm', { href: `#mark/${g.id}/${now}` }, 'سجّل الحضور') : o.link && link(o.link, 'btn sm', 'ادخل'));
    };
    const call = needs(), week = studied(0), before = studied(7), att = S.sessions.filter(s => s.day > dayFrom(-30)).flatMap(s => Object.values(s.att)), came = att.filter(x => x !== 'a').length, in7 = active.filter(p => p.seen_at && Date.now() - new Date(p.seen_at) < 7 * DAY).length;
    const num = (r, big, unit, t, more) => h(r === null ? 'div' : 'a', r === null ? null : { href: '#' + r }, h('b', null, big, unit && h('small', null, ' ' + unit)), h('span', null, t), more), trend = (a, b) => b > 0 && Math.abs(a - b) / b >= .05 ? h('em', { cls: a > b ? 'up' : 'down' }, icon(a > b ? 'higher' : 'lower'), `${Math.round(Math.abs(a - b) / b * 100)}% عن الأسبوع اللي قبله`) : null;
    return { hero: painting({ ...cal.street(), say: [h('h1', null, `أهلًا يا ${first(me.name)}`), h('p.under', null, longDay(now)), hello()] }), body: [
      passNotice(api, 'settings'), newNotice(api, 'admin') || appNotice(api.demo) || fingerNotice(api, me),
      h('div.quick', null, lib.picker('', 'ارفع ملفات'), button('', [icon('people'), 'ضيف طالب'], () => editPerson('student')), button('', [icon('calendar'), 'ميعاد جديد'], () => cal.edit({ day: now })), button('', [icon('horn'), 'نزّل إعلان'], () => writeNews()), button('', [icon('wall'), 'مجموعة جديدة'], () => editGroup()), h('a.btn', { href: '#accounts' }, icon('key'), 'الحسابات')),
      setup(),
      (S.people.length > 1 || S.groups.length > 0 || S.files.length > 0) && h('div.numbers', null, num('students', active.length, null, 'طالب شغال'), num('follow', in7, `من ${active.length}`, 'دخلوا آخر 7 أيام'), num('students', week < 60 ? week : Math.round(week / 6) / 10, week < 60 ? 'دقيقة' : 'ساعة', 'مذاكرة آخر 7 أيام', trend(week, before)), att.length > 0 ? num('groups', Math.round(came / att.length * 100) + '%', null, 'حضور آخر 30 يوم') : num('library', S.files.length, null, 'ملفات في المكتبة')),
      h('div.duo', null,
        h('div', null, (S.groups.length > 0 || S.events.length > 0) && h('section', null, h('div.head', null, h('h2', null, today.length ? `${W.session(today.length)} النهارده` : 'مفيش حصص النهارده'), h('a.btn.sm', { href: '#calendar' }, 'التقويم')), today.length > 0 && h('ul.list', null, today.map(lesson)))),
        h('div', null, todo.length > 0 && h('section', null, h('h2', null, 'محتاج منك'), h('ul.list.todo', null, todo.map(([n, t, r]) => h('li', null, h('a.item', { href: '#' + r }, h('b.num', null, n), h('span.grow', null, t), icon('next')))))),
          call.length > 0 && h('section', null, h('div.head', null, h('h2', null, 'محتاجين متابعة'), h('a.btn.sm', { href: '#follow' }, call.length > 3 ? `الكل (${call.length})` : 'التفاصيل')), h('ul.list', null, call.slice(0, 3).map(x => followRow(x, '#student/' + x.p.id)))))),
      stars(),
      S.study.length > 0 && h('div.duo', null,
        h('section.panel', null, h('div.head', null, h('h2', null, 'مذاكرة الطلبة'), h('a.btn.sm', { href: '#stats' }, 'كل الإحصائيات')), activity(days14(pupils().map(p => p.id)))),
        wrong.length > 0 && h('section.panel', null, h('div.head', null, h('h2', null, 'أكتر الأخطاء'), h('a.btn.sm', { href: '#stats' }, 'التفاصيل')), ranked(wrong))),
    ] };
  }
  /* minutes of study of seven days, so many days ago */
  const studied = ago => sum(S.days.filter(d => d.day <= dayFrom(-ago) && d.day > dayFrom(-ago - 7)), d => d.minutes);

  /* ---- who needs a word ---- */
  const TOLD = 'gn:told', told = () => { try { return JSON.parse(localStorage.getItem(TOLD)) || {}; } catch { return {}; } };      // whom the office spoke to, and when: a week of rest for them on this device
  const needs = every => byNeed(pupils().filter(p => p.status === 'active' && (every || !(told()[p.id] > dayFrom(-7)))).map(p => { const study = S.study.filter(s => s.person_id === p.id); return { p, study, where: groupsOf(p.id).filter(g => g.open).map(g => g.name).join('، '), signs: signs({ marks: marksOf(p.id).map(s => s.att[p.id]), login: p.login, seen: p.seen_at || null, since: p.created_at, study }) }; }));
  let sort = '';
  function followPage() {
    const all = needs(), list = all.filter(x => !sort || x.signs.some(s => s.k === sort)), n = k => all.filter(x => x.signs.some(s => s.k === k)).length, rest = needs(true).length - all.length;
    const chip = (k, t, m) => (m > 0 || !k) && h('button.chip', { type: 'button', 'aria-pressed': String(sort === k), onclick: () => { sort = k; redraw(); } }, t, h('small', null, m)), save = m => { try { localStorage.setItem(TOLD, JSON.stringify(m)); } catch {} redraw(); };
    return [back('', 'الرئيسية'), h('h1', null, 'محتاجين متابعة'), h('p', null, 'كلمة على واتساب بترجّع ناس كتير. الرسالة جاهزة، وتقدر تعدّلها قبل ما تبعتها.'),
      all.length > 0 && h('div.filter', { role: 'group', 'aria-label': 'فلتر' }, chip('', 'الكل', all.length), chip('away', 'غياب', n('away')), chip('low', 'النتايج', n('low')), chip('quiet', 'من غير دخول', n('quiet'))),
      list.length ? h('ul.list', null, list.map(x => followRow(x, '#student/' + x.p.id, h('button.icon', { type: 'button', 'aria-label': `اتكلمت مع ${x.p.name}`, title: 'اتكلمنا، اخفيه أسبوع', onclick: () => { save({ ...told(), [x.p.id]: iso() }); toast('اتخفى لمدة أسبوع'); } }, icon('check'))))) : empty(all.length ? 'مفيش حد هنا.' : 'كله تمام. مفيش حد محتاج متابعة دلوقتي.'),
      rest > 0 && button('text', `رجّع اللي اتكلمت معاهم (${rest})`, () => save({}))];
  }
  /* the first days: what is left before everybody can come in */
  const HIDE = 'gn:setup'; let hidden = false; try { hidden = !!localStorage.getItem(HIDE); } catch {}
  function setup() {
    const steps = [[S.files.length, 'ارفع شغلك', 'فولدر كامل أو ملف ملف، وبيترتب في كورسات ووحدات', 'library'], [crew().length, 'ضيف الانستراكتورز', 'اسم ورقم وسعر الساعة', 'instructors'], [S.groups.length, 'اعمل المجموعات', 'مواعيد وانستراكتور والكورسات المفتوحة ليها', 'groups'], [S.events.length, 'حط مواعيدك في التقويم', 'واحد واحد، أو من جوجل كالندر مرة واحدة', 'calendar'],
      [pupils().length, 'ضيف الطلبة', 'واحد واحد أو شيت Excel كامل', 'import'], [S.people.some(p => p.login && p.id !== me.id), 'ابعت لينكات التسجيل', 'كل نوع حساب له لينك بشعاره', 'accounts']];
    const n = steps.filter(s => s[0]).length; if (hidden || n === steps.length) return null;
    return h('section.panel.setup', null, h('div.head', null, h('h2', null, n ? 'كمّل تجهيز المنصة' : `جهّز المنصة في ${steps.length} خطوات`), h('span.much', null, `${n} من ${steps.length}`)), meter(n, steps.length, 'تجهيز المنصة'),
      h('ol', null, steps.map(([ok, t, sub, r], i) => h('li', { cls: ok ? 'done' : '' }, h('a', { href: '#' + r }, h('span.step', { 'aria-hidden': 'true' }, ok ? icon('check') : i + 1), h('span.grow', null, h('b', null, t), h('small', null, ok ? 'تمام' : sub)), icon('next'))))),
      n > 2 && button('text', 'اخفي الخطوات', () => { hidden = true; try { localStorage.setItem(HIDE, '1'); } catch {} redraw(); }));
  }
  const gapsPage = () => [back('', 'الرئيسية'), h('h1', null, 'حصص من غير حضور'), h('p', null, 'لو الحصة اتلغت سيبها، هتختفي لوحدها بعد أسبوع.'),
    h('ul.list', null, missed().map(({ g, day, t }) => h('li', null, h('a.item', { href: `#mark/${g.id}/${day}` }, h('span.grow', null, h('b', null, nm(g.name)), h('small', null, `${longDay(day)} ${clock(t)}، ${P(g.instructor_id)?.name || ''}`)), icon('next')))))];

  /* ================================================================ people */
  let find = '', ticked = null;                                          // ticked: the ids while the list is being worked on
  const SHOW = { none: p => p.status === 'active' && !groupsOf(p.id).some(g => g.open), off: p => p.status === 'active' && !p.login, debt: p => p.status !== 'left' && owes(p.id) > 0, quiet: p => p.status === 'active' && p.login && !(Date.now() - new Date(p.seen_at || 0) < 14 * DAY), stopped: p => p.status !== 'active' };
  function students(type, sub = '') {
    const a = S.academies.find(x => x.slug === type), on = G(sub) ? sub : SHOW[sub] ? sub : '', all = pupils(), sort = all.filter(p => !a || p.academy_id === a.id);
    const here = sort.filter(G(on) ? p => G(on).members.includes(p.id) : SHOW[on] || (p => p.status !== 'left')), list = h('ul.list'), to = (t, s) => 'students' + (t || s ? '/' + (t || 'all') : '') + (s ? '/' + s : '');
    if (ticked) for (const id of [...ticked]) if (!here.some(p => p.id === id)) ticked.delete(id);
    const tick = (id, yes) => { yes ? ticked.add(id) : ticked.delete(id); paint(); }, bar = h('div.stick.bulk');
    const paint = () => { const n = ticked.size, l = [...ticked].map(P); mount(bar, h('p', null, n ? `متحدد ${W.student(n)}` : 'علّم على الطلبة'), n > 0 && h('div.row', null, button('pri sm', 'غيّر النوع', () => setKind(l)), S.groups.some(g => g.open) && button('sm', 'ضيف لمجموعة', () => intoGroup(l)), button('sm', [icon('more'), 'أكتر'], () => actions(`متحدد ${W.student(n)}`, [S.courses.some(c => c.audience === 'groups') && ['book', 'افتح كورس', () => openCourse(l)], acc.batch(l).length > 0 && ['key', `ابعت لينكات الدخول (${acc.batch(l).length})`, () => acc.sendAll(acc.batch(l))], l.some(p => p.status !== 'active') && ['check', 'رجّع الحسابات', () => setStatus(l, 'active')], l.some(p => p.status === 'active') && ['lock', 'وقّف الحسابات', () => setStatus(l, 'paused'), 'bad']])))); };
    const fill = () => {
      const q = find.trim().toLowerCase(), n = phoneOf(q), rows = here.filter(p => !q || p.name.toLowerCase().includes(q) || (n.length > 3 && p.phone?.includes(n)) || (p.code && /^\d{1,4}$/.test(n) && p.code.startsWith(n)));
      mount(list, rows.length ? rows.map(p => {
        const r = rate(marksOf(p.id), p.id), o = owes(p.id), kind = A(p.academy_id), face = [avatar(p.name), h('span.grow', null, h('b', null, p.name, p.code && h('span.code', { 'aria-label': 'كود ' + p.code }, '#' + p.code)), h('small', null, [!a && !kind.plain && kind.name, groupsOf(p.id).filter(g => g.open).map(g => g.name).join('، ') || 'من غير مجموعة'].filter(Boolean).map((x, i) => [i ? '، ' : '', nm(x)])))];
        if (ticked) return h('li', null, h('label.item', null, h('input', { type: 'checkbox', checked: ticked.has(p.id), onchange: e => tick(p.id, e.target.checked) }), face));
        return h('li', null, h('a.item.person', { href: '#student/' + p.id }, face,
          h('span.lv', null, p.level), h('span.att', null, r.all ? `الحضور ${r.came} من ${r.all}` : ''), h('span.end', null, p.status !== 'active' ? tag(p.status === 'left' ? 'ساب الكورس' : 'موقوف', 'bad') : o > 0 ? tag(`باقي ${money(o)}`, 'wait') : !p.login ? tag('من غير حساب') : null)));
      }) : h('li', null, h('p.pad', null, q ? 'مفيش حد بالاسم أو الرقم أو الكود ده.' : 'مفيش طلبة هنا.')));
    };
    fill(); if (ticked) paint();
    const chip = (slug, t, n) => h('a.chip', { href: '#' + to(slug, on), 'aria-current': (a?.slug || '') === slug ? 'true' : null }, t, h('small', null, n));
    const search = field('دوّر', { type: 'search', sign: 'search', value: find, placeholder: 'اسم أو موبايل أو كود', oninput: e => { find = e.target.value; fill(); } });
    const show = field('اعرض', { tag: 'select', options: [['', 'الكل'], ...S.groups.filter(g => g.open).sort(az).map(g => [g.id, g.name]), ['none', 'من غير مجموعة'], ['off', 'من غير حساب دخول'], ['quiet', 'مدخلوش من أسبوعين'], ['debt', 'عليهم فلوس'], ['stopped', 'موقوفين أو سابوا']], value: on, onchange: e => go(to(a?.slug, e.target.value)) });
    return [h('div.head', null, h('h1', null, 'الطلبة'), button('pri', [icon('plus'), 'ضيف طالب'], () => editPerson('student', null, G(on) ? [on] : [], a?.id)), !all.length && h('a.btn', { href: '#import' }, icon('sheet'), 'استورد من Excel')),
      !all.length ? empty('لسه مفيش طلبة. ابعت لينك التسجيل من «الحسابات»، أو ضيفهم هنا، أو استورد الشيت بتاعك مرة واحدة.') : [
        h('nav.filter', { 'aria-label': 'نوع الحساب' }, chip('', 'الكل', all.filter(p => p.status !== 'left').length), S.academies.map(x => [x, all.filter(p => p.academy_id === x.id && p.status !== 'left').length]).filter(([x, n]) => n || x === a).map(([x, n]) => chip(x.slug, x.plain ? 'عاديين' : nm(x.name), n))),
        h('div.two.seek', null, search, show), h('div.row.tools', null, (ticked || here.length > 1) && button('sm', ticked ? 'خلصت' : 'حدد كذا طالب', () => { ticked = ticked ? null : new Set(); redraw(); }), ticked && button('sm', ticked.size === here.length ? 'شيل التحديد' : 'حدد الكل', () => { ticked = new Set(ticked.size === here.length ? [] : here.map(p => p.id)); redraw(); }), !ticked && h('a.btn.sm', { href: '#import' }, icon('sheet'), 'استورد من Excel')), list, ticked && bar]];
  }
  /* ---- one thing for many students at once ---- */
  const done = text => { ticked?.clear(); toast(text); redraw(); };
  async function setStatus(l, status) { for (const x of await api.patch('people', l.map(p => p.id), { status })) put(S.people, x); done(status === 'active' ? 'الحسابات رجعت' : 'الحسابات اتوقفت'); }
  function setKind(l) {
    const to = acc.which(l[0].academy_id), d = sheet('غيّر نوع الحساب', h('p', null, `${l.length === 1 ? l[0].name : W.student(l.length)}: الشعار والكورسات المفتوحة للنوع هتتغير على طول.`), form('احفظ', async () => { for (const x of await api.patch('people', l.map(p => p.id), { academy_id: to.value })) put(S.people, x); d.close(); done('النوع اتغير'); }, to)); d.classList.add('small');
  }
  function intoGroup(l) {
    const g = field('المجموعة', { tag: 'select', options: S.groups.filter(x => x.open).sort(az).map(x => [x.id, x.name]) }), d = sheet('ضيف لمجموعة', form('ضيف', async () => { await api.many('members', l.map(p => ({ group_id: g.value, person_id: p.id })), 'group_id,person_id'); const m = G(g.value).members; l.forEach(p => m.includes(p.id) || m.push(p.id)); d.close(); done(`اتضافوا لـ ${G(g.value).name}`); }, g)); d.classList.add('small');
  }
  /* a course for somebody in particular, whatever the group or the kind of account says */
  function openCourse(l, c) {
    const shelf = S.courses.filter(x => x.audience === 'groups').sort(byLevel); if (!shelf.length) { toast('مفيش كورسات مقفولة تتفتح.', true); return; }
    const which = field('الكورس', { tag: 'select', options: shelf.map(x => [x.id, x.title]), value: c?.id ?? shelf.find(x => !l.some(p => single(x, p.id)))?.id ?? shelf[0].id }), until = field('لحد يوم', { type: 'date', min: iso(), value: c && single(c, l[0].id)?.until || '' }, 'سيبه فاضي لو مفتوح على طول.');
    const d = sheet(l.length === 1 ? `افتح كورس لـ ${first(l[0].name)}` : `افتح كورس لـ ${W.student(l.length)}`, form('افتحه', async () => {
      const x = S.courses.find(y => y.id === which.value), ids = l.map(p => p.id);
      if (ids.some(id => single(x, id))) await api.del('course_people', { course_id: x.id, person_id: ids });
      await api.many('course_people', ids.map(person_id => ({ course_id: x.id, person_id, until: until.value || null })), 'course_id,person_id');
      x.people = [...x.people.filter(y => !ids.includes(y.id)), ...ids.map(id => ({ id, until: until.value || null }))]; d.close(); done('الكورس اتفتح');
    }, which, until)); d.classList.add('small');
  }
  async function closeCourse(p, c) { await api.del('course_people', { course_id: c.id, person_id: [p.id] }); c.people = c.people.filter(x => x.id !== p.id); done('الكورس اتقفل'); }

  function instructors() {
    const list = crew(), month = iso().slice(0, 7);
    return [h('div.head', null, h('h1', null, 'الانستراكتورز'), button('pri', [icon('plus'), 'ضيف انستراكتور'], () => editPerson('instructor'))),
      !list.length ? empty('لسه مفيش انستراكتورز. ضيف الاسم والرقم وسعر الساعة، وبعدها حط كل واحد على مجموعاته.') :
        h('ul.list', null, list.map(p => { const x = pay(p.id, month), o = left(p.id); return h('li', null, h('a.item.person', { href: '#instructor/' + p.id }, avatar(p.name), h('span.grow', null, h('b', null, p.name), h('small', null, p.level || teaching(p.id).map(g => g.name).join('، ') || 'لسه من غير مجموعات')),
          h('span.lv', null, W.group(teaching(p.id).length)), h('span.att', null, x.n ? `${W.session(x.n)} الشهر ده` : ''), h('span.end', null, p.status !== 'active' ? tag('موقوف', 'bad') : o > 0 ? tag(`مستحق ${money(o)}`, 'wait') : !p.login ? tag('من غير حساب') : null))); }))];
  }

  function editPerson(kind, p, preset = [], academy) {
    const name = field('الاسم بالكامل', { value: p?.name ?? '', required: true, minLength: 2, maxLength: 80, autocomplete: 'off' });
    const phone = field('رقم الموبايل', { type: 'tel', inputMode: 'tel', dir: 'ltr', value: p?.phone ? (p.phone.startsWith('20') ? p.phone.slice(1) : '+' + p.phone) : '', maxLength: 22, autocomplete: 'off' }, 'الدخول على المنصة بيبقى بيه.');
    const level = kind === 'student' ? field('المستوى', { tag: 'select', options: [['', 'لسه متحددش'], ...LEVELS.map(x => [x, x])], value: LEVELS.includes(p?.level) ? p.level : '' }) : field('بيدرّس إيه', { value: p?.level ?? '', maxLength: 60, placeholder: 'هولندي A1-B1' });
    const type = kind === 'student' && acc.which(p?.academy_id ?? academy);
    const price = kind !== 'student' && field('سعر الساعة بالجنيه', { type: 'number', min: 0, step: 'any', inputMode: 'decimal', value: p?.rate || '' }, 'الفلوس بتتحسب لوحدها من الحصص المتسجلة.');
    const email = field('الإيميل', { type: 'email', dir: 'ltr', value: p?.email ?? '', maxLength: 120, autocomplete: 'off' }), since = field(kind === 'student' ? 'بدأ من' : 'معانا من', { type: 'date', value: p?.since ?? iso() });
    const note = field('ملاحظات', { tag: 'textarea', rows: 3, value: p?.note ?? '', maxLength: 2000 }, 'محدش بيشوفها غير الإدارة.');
    const open = S.groups.filter(g => g.open).sort(az), had = p ? open.filter(g => g.members.includes(p.id)).map(g => g.id) : preset;
    const gs = kind === 'student' && open.length > 0 && chips('المجموعات', open, had);
    const d = sheet(p ? 'عدّل البيانات' : kind === 'student' ? 'طالب جديد' : 'انستراكتور جديد', form('احفظ', async () => {
      const n = phoneOf(phone.value);
      if (phone.value && !/^\d{8,15}$/.test(n)) throw { error: 'phone' };
      const same = n && S.people.find(x => x.phone === n && x.id !== p?.id);
      if (same) no(`الرقم ده متسجل باسم ${same.name}.`);
      const row = await api.put('people', { ...(p ? { id: p.id } : { kind }), name: name.value, phone: n || null, level: level.value, email: email.value, since: since.value || iso(), note: note.value, ...(price ? { rate: +price.value || 0 } : {}), ...(type ? { academy_id: type.value } : {}) });
      const moved = p?.login && p.phone !== row.phone, x = put(S.people, row);
      if (moved && row.phone) await api.account('phone', { person: row.id });
      if (gs) await setGroups(x.id, had.filter(g => p && !gs.value.includes(g)), gs.value.filter(g => !p || !had.includes(g)));
      d.close(); toast('اتحفظ');
      if (p) redraw(); else go(`${kind}/${x.id}`);
    }, name, phone, type, level, price, gs, h('details', null, h('summary', null, 'بيانات زيادة'), h('div.stack', null, email, since, note))));
    if (p?.note) d.querySelector('details').open = true;
  }
  async function setGroups(id, gone, added) {
    for (const g of gone) { await api.del('members', { group_id: g, person_id: id }); G(g).members = G(g).members.filter(x => x !== id); }
    if (added.length) { await api.many('members', added.map(g => ({ group_id: g, person_id: id })), 'group_id,person_id'); added.forEach(g => G(g).members.includes(id) || G(g).members.push(id)); }
  }

  function account(p) {
    const stopped = p.status !== 'active', name = first(p.name);
    const set = (status, msg) => async () => { put(S.people, await api.put('people', { id: p.id, status })); toast(msg); redraw(); };
    return h('section.panel', null, h('h2', null, 'حساب الدخول'),
      h('p', null, stopped ? 'الحساب موقوف ومش بيفتح حاجة. البيانات كلها محفوظة.' : p.login ? `الحساب شغال، والدخول برقم الموبايل${p.fingers ? ' أو بالبصمة' : ''}. ${p.seen_at ? `آخر دخول ${ago(p.seen_at)}.` : 'لسه مدخلش.'}` : p.phone ? 'لسه مفيش حساب. ابعت لينك لاختيار الباسورد، أو اكتبه انت.' : 'ضيف رقم موبايل الأول عشان تقدر تبعت لينك الدخول.'),
      h('div.row', null,
        !stopped && p.phone && doer(p.login ? '' : 'pri', p.login ? 'لينك لباسورد جديد' : 'ابعت لينك الدخول', () => acc.sendLink(p)),
        !stopped && p.phone && p.id !== me.id && button('', 'اكتب باسورد', () => acc.setPassword(p)),
        p.id !== me.id && (stopped ? doer('pri', 'رجّع الحساب', set('active', 'الحساب رجع')) : button('', 'وقّف الحساب', async e => { if (await ask(`توقف حساب ${name}؟`, 'المنصة هتتقفل على الحساب ده لحد ما ترجعه. البيانات هتفضل زي ما هي.', 'وقّف', true)) set('paused', 'الحساب اتوقف')().catch(x => toast(errText(x), true)); })),
        p.id !== me.id && button('text', `امسح ${p.kind === 'student' ? 'الطالب' : 'الانستراكتور'}`, async () => {
          if (!await ask(`تمسح ${p.name}؟`, 'الحساب والفلوس والتقدم هيتمسحوا، ومش هينفع يرجعوا. لو عايز تقفل الدخول بس، وقّف الحساب.', 'امسح نهائي', true)) return;
          try { if (p.login) await api.account('remove', { person: p.id }); await api.del('people', { id: p.id }); } catch (x) { toast(errText(x), true); return; }
          drop(S.people, x => x.id === p.id); drop(S.ledger, x => x.person_id === p.id); drop(S.study, x => x.person_id === p.id); S.groups.forEach(g => { g.members = g.members.filter(x => x !== p.id); if (g.instructor_id === p.id) g.instructor_id = null; });
          toast('اتمسح'); go(p.kind === 'student' ? 'students' : 'instructors');
        })));
  }
  const contact = p => h('div.row', null, p.phone && link(wa(p.phone, `أهلًا يا ${first(p.name)}، `), 'btn pri', icon('chat'), 'واتساب'), p.phone && h('a.btn', { href: 'tel:+' + p.phone }, icon('phone'), 'اتصال'), button('', [icon('edit'), 'عدّل'], () => editPerson(p.kind, p)), p.kind === 'student' && [button('', [icon('report'), 'تقرير'], () => reporting(p)), button('', [icon('medal'), 'شهادة'], () => certify(p, { ...schoolOf(p), by: S.settings.office_name || SIGN }))], p.status === 'active' && doer('', [icon('eye'), p.kind === 'student' ? 'شوف المنصة زي الطالب' : 'شوف المنصة زي الانستراكتور'], () => lookAs(p)));
  /* what somebody learns: from the group, or else from what is written down about the person */
  const schoolOf = p => { const g = groupsOf(p.id).find(x => x.open) || groupsOf(p.id)[0]; return { lang: g?.lang || 'nl', level: g?.level || p.level || 'A1' }; };
  function reporting(p) {
    reportOn(p, { where: groupsOf(p.id).filter(g => g.open).map(g => g.name).join('، ') || nm(oneOf(A(p.academy_id))).textContent, by: S.settings.office_name || SIGN, data(n) {
      const from = dayFrom(1 - n), marks = marksOf(p.id).filter(s => s.day >= from), r = rate(marks, p.id), st = S.study.filter(s => s.person_id === p.id), done = st.filter(s => s.finished || s.pct >= 1), quiz = best(st.flatMap(s => s.quizzes || []).filter(q => !q.t || iso(q.t) >= from)), daily = S.days.filter(d => d.person_id === p.id), time = n <= 14 ? sum(daily.filter(d => d.day >= from), d => d.minutes) : S.spent?.[p.id]?.[n] || 0;
      const days = Array.from({ length: 7 }, (_, i) => { const d = dayFrom(i - 6), m = sum(daily.filter(x => x.day === d), x => x.minutes), was = marks.some(s => s.day === d && s.att[p.id] !== 'a'); return { t: weekHouses[at(d).getDay()], lit: was ? 1 : m ? Math.min(1, .3 + m / 30) : 0, now: i === 6 }; });
      return { days, hard: mistakes(st).map(x => x[0]), facts: [r.all && [`${r.came} من ${r.all}`, 'حصص حضور'], [time ? mins(time) : 'لسه', 'مذاكرة على المنصة'], [String(done.length), 'دروس خلصت لحد دلوقتي'], quiz && [`${quiz.s} من ${quiz.n}`, 'أحسن نتيجة'], !quiz && !r.all && [String(st.length), 'دروس اتفتحت لحد دلوقتي']].filter(Boolean) };
    } });
  }
  const facts = p => kv([p.kind === 'student' && ['النوع', nm(oneOf(A(p.academy_id)))], p.phone && ['الموبايل', showPhone(p.phone)], p.email && ['الإيميل', ltr(p.email)], p.level && [p.kind === 'student' ? 'المستوى' : 'بيدرّس', p.level], p.kind !== 'student' && ['سعر الساعة', p.rate ? money(p.rate) : 'لسه'], [p.kind === 'student' ? 'بدأ' : 'معانا', longDay(p.since)], p.note && ['ملاحظات', h('span.pre', null, p.note)]]);

  function student(id) {
    const p = P(id); if (!p) return gone();
    const gs = groupsOf(id), marks = marksOf(id), r = rate(marks, id), o = owes(id), st = S.study.filter(s => s.person_id === id).sort((a, b) => b.last_at.localeCompare(a.last_at)), wrong = mistakes(st), cs = coursesOf(id);
    return [back('students', 'الطلبة'), h('div.hero', null, avatar(p.name, 'big'), h('div.grow', null, h('h1', null, p.name), codeTag(p), h('p.under', null, gs.length ? gs.map((g, i) => [i ? '، ' : '', h('a', { href: '#group/' + g.id }, nm(g.name))]) : 'من غير مجموعة'), p.status !== 'active' && tag('الحساب موقوف', 'bad')), crest(A(p.academy_id))), contact(p),
      profileStats(S, p, [...new Set(gs.filter(g => g.open).flatMap(g => g.members))]), profileTips(S, p),
      h('div.duo', null,
        h('div', null, h('section.panel', null, h('h2', null, 'البيانات'), facts(p)),
          h('section.panel', null, h('h2', null, 'الحضور'), r.all ? [h('p', null, `الحضور ${r.came} من ${r.all}`), strip(marks.slice(-24).map(s => [s.day, s.att[id]]))] : h('p', null, 'لسه مفيش حصص متسجلة.')),
          h('section.panel', null, h('div.head', null, h('h2', null, 'الكورسات'), S.courses.some(c => c.audience === 'groups') && button('sm', [icon('plus'), 'افتح كورس'], () => openCourse([p]))),
            cs.length ? cs.map(c => { const [n, of] = progressIn(c, id), own = single(c, id); return h('div.prog', null, h('a', { href: '#course/' + c.id }, nm(c.title)), h('span', null, of ? `${n} من ${of}` : 'لسه فاضي'), of > 0 && meter(n, of, `خلص ${n} من ${of}`), own && h('div.own', null, h('small', null, own.until ? `مفتوح للحساب ده لحد ${longDay(own.until)}` : 'مفتوح للحساب ده لوحده'), button('text sm', 'غيّر المدة', () => openCourse([p], c)), doer('text sm', 'اقفله', () => closeCourse(p, c)))); }) : h('p', null, 'لسه مفيش كورس مفتوح للحساب ده.'),
            S.courses.filter(c => single(c, id) && !runs(single(c, id))).map(c => h('div.own', null, h('small', null, nm(c.title), `: المدة خلصت ${longDay(single(c, id).until)}`), button('text sm', 'مد المدة', () => openCourse([p], c)), doer('text sm', 'شيله', () => closeCourse(p, c)))))),
        h('div', null, h('section.panel', null, h('h2', null, 'الفلوس'), h('p.big', null, o > 0 ? `باقي ${money(o)}` : o < 0 ? `مدفوع زيادة ${money(-o)}` : entries(id).length ? 'خالص' : 'لسه مفيش حساب'),
          h('div.row', null, button('pri', 'سجّل دفعة', () => addMoney(p, 'payment', o > 0 ? o : '')), button('', 'مبلغ مطلوب', () => addMoney(p, 'due'))), book(p)), account(p))),
      st.length > 0 && h('section.panel', null, h('h2', null, 'المذاكرة'), activity(days14([id])),
        st.filter(s => F(s.file_id)).map(s => { const b = best(s.quizzes); return h('div.sec', null, h('h3', null, nm(F(s.file_id).title)), h('p', null, [(s.finished || s.pct >= 1) && 'مكتمل', s.minutes > 0 && `مذاكرة ${mins(s.minutes)}`, `اتفتح ${W.time(s.opens || 1)}`, `آخر مرة ${ago(s.last_at)}`].filter(Boolean).join('، '), '.'),
          (s.items || []).map(i => h('div.line', null, h('span.grow', null, i.label), h('b', null, i.of ? `${i.v} من ${i.of}` : i.v))), b && h('div.line', null, h('span.grow', null, `أحسن كويز من ${W.quiz(s.quizzes.length)}`), h('b', null, `${b.s} من ${b.n}`))); }),
        wrong.length > 0 && h('div.sec', null, h('h3', null, 'أكتر الأخطاء'), ranked(wrong)))];
  }
  function instructor(id) {
    const p = P(id); if (!p) return gone();
    const month = iso().slice(0, 7), x = pay(id, month), o = left(id), list = S.sessions.filter(s => s.instructor_id === id).sort((a, b) => b.day.localeCompare(a.day));
    return [back('instructors', 'الانستراكتورز'), h('div.hero', null, avatar(p.name, 'big'), h('div.grow', null, h('h1', null, p.name), h('p.under', null, p.level || 'انستراكتور'), p.status !== 'active' && tag('الحساب موقوف', 'bad'))), contact(p),
      teaching(id).length > 0 && h('section', null, h('h2', null, 'المجموعات'), tiles(teaching(id), g => when(g.slots))),
      h('div.duo', null,
        h('div', null, h('section.panel', null, h('h2', null, 'الفلوس'), h('p.big', null, o > 0 ? `مستحق ${money(o)}` : o < 0 ? `مدفوع زيادة ${money(-o)}` : 'خالص'),
          h('p', null, x.n ? `الشهر ده: ${W.session(x.n)}، ${mins(x.minutes)}، ${money(x.total)}.` : 'الشهر ده لسه مفيش حصص متسجلة.'), !p.rate && h('p.note', null, 'اكتب سعر الساعة عشان الحساب يطلع صح.'), button('pri', 'سجّل دفع', () => addMoney(p, 'payout', o > 0 ? o : '')), book(p)), account(p)),
        h('div', null, h('section.panel', null, h('h2', null, 'البيانات'), facts(p)),
          list.length > 0 && h('section.panel', null, h('h2', null, 'آخر الحصص'), h('ul.plain', null, list.slice(0, 12).map(s => h('li.line', null, h('a.grow', { href: `#mark/${s.group_id}/${s.day}` }, G(s.group_id)?.name), h('span', null, shortDay(s.day)), h('span', null, mins(s.minutes)))))))),
    ];
  }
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
    const open = S.groups.filter(g => g.open).sort((a, b) => a.level.localeCompare(b.level) || az(a, b)), shut = S.groups.filter(g => !g.open).sort(az), sub = g => [A(g.academy_id)?.slug !== 'gn' && [belongs(A(g.academy_id)), '، '], `${P(g.instructor_id)?.name || 'من غير انستراكتور'}، ${W.student(g.members.length)}`];
    return [h('div.head', null, h('h1', null, 'المجموعات'), button('pri', [icon('plus'), 'مجموعة جديدة'], () => editGroup())),
      !S.groups.length ? empty('لسه مفيش مجموعات. المجموعة بتجمع الطلبة مع الانستراكتور والمواعيد والملفات.') : tiles(open, sub),
      shut.length > 0 && h('details', null, h('summary', null, `مجموعات خلصت (${shut.length})`), tiles(shut, sub))];
  }
  function editGroup(g, like) {
    const name = field('اسم المجموعة', { value: g?.name ?? '', required: true, maxLength: 60, placeholder: 'هولندي مسائي' }), lang = field('اللغة', { tag: 'select', options: Object.entries(LANG), value: g?.lang ?? like?.lang ?? 'nl' }), level = field('المستوى', { tag: 'select', options: LEVELS.map(x => [x, x]), value: g?.level ?? like?.level ?? 'A1' });
    const of = field('تبع', { tag: 'select', options: kinds(g?.academy_id).map(a => [a.id, a.plain ? flag('academies') ? 'خاص، مش تبع أكاديمية' : 'خاص' : belongs(a)]), value: g?.academy_id ?? S.academies.find(a => a.slug === 'gn')?.id ?? S.academies[0].id });
    const who = field('الانستراكتور', { tag: 'select', options: [['', 'لسه'], ...canTeach().map(p => [p.id, p.name])], value: g?.instructor_id ?? '' }), url = field('لينك Zoom', { type: 'url', dir: 'ltr', value: g?.link ?? '', placeholder: 'https://zoom.us/j/…' }), note = field('ملاحظة للانستراكتور', { value: g?.note ?? '', maxLength: 500 });
    const box = h('div.slots'), rows = [], shelf = S.courses.filter(c => c.audience === 'groups').sort(byLevel), had = g ? shelf.filter(c => c.groups.includes(g.id)).map(c => c.id) : [];
    const fit = () => shelf.filter(c => c.lang === lang.value && c.level === level.value).map(c => c.id), cs = shelf.length > 0 && chips('الكورسات المفتوحة للمجموعة', shelf.map(c => ({ id: c.id, name: c.title })), g ? had : fit()); let chosen = !!g;
    if (cs) { cs.addEventListener('click', () => { chosen = true; }); for (const f of [lang, level]) f.input.addEventListener('change', () => { if (!chosen) cs.value = fit(); }); }
    const addSlot = s => {
      const r = { d: field('اليوم', { tag: 'select', options: [6, 0, 1, 2, 3, 4, 5].map(i => [i, DAYS[i]]), value: s?.d ?? 6 }), t: field('الساعة', { type: 'time', value: s?.t ?? '19:00', required: true }), m: field('دقيقة', { type: 'number', min: 10, max: 720, step: 5, value: s?.m ?? 120, inputMode: 'numeric' }) };
      r.el = h('div.slot', null, r.d, r.t, r.m, h('button.icon', { type: 'button', 'aria-label': 'شيل الميعاد', onclick: () => { rows.splice(rows.indexOf(r), 1); r.el.remove(); } }, icon('x'))); rows.push(r); box.append(r.el);
    };
    (g ? g.slots : [null]).forEach(addSlot);
    const d = sheet(g ? 'عدّل المجموعة' : 'مجموعة جديدة', form('احفظ', async () => {
      const row = await api.put('groups', { ...(g ? { id: g.id } : {}), name: name.value, academy_id: of.value, lang: lang.value, level: level.value, instructor_id: who.value || null, link: url.value, note: note.value, slots: rows.map(r => ({ d: +r.d.value, t: r.t.value, m: +r.m.value || 120 })) });
      if (!g) row.members = []; put(S.groups, row);
      if (cs) for (const c of shelf.map(x => S.courses.find(y => y.id === x.id)).filter(Boolean)) { const on = cs.value.includes(c.id); if (on === had.includes(c.id)) continue; if (on) { await api.many('course_groups', [{ course_id: c.id, group_id: row.id }], 'course_id,group_id'); c.groups.push(row.id); } else { await api.del('course_groups', { course_id: c.id, group_id: row.id }); c.groups = c.groups.filter(x => x !== row.id); } }
      d.close(); toast('اتحفظت'); g ? redraw() : go('group/' + row.id);
    }, name, h('div.two', null, lang, level), h('div.two', null, of, who), h('div.field', null, h('span.lab', null, 'المواعيد كل أسبوع'), box, button('sm', 'ضيف ميعاد', () => addSlot(rows.length ? { d: +rows.at(-1).d.value, t: rows.at(-1).t.value, m: +rows.at(-1).m.value } : null))), cs, url, note));
  }
  function groupPage(id) {
    const g = G(id); if (!g) return gone();
    const list = g.members.map(P).filter(Boolean).sort(az), ss = sessionsOf(id), fs = S.files.filter(f => !f.course_id && f.groups.includes(id)), cs = S.courses.filter(c => c.shown && (c.audience === 'all' || (c.audience === 'groups' && c.groups.includes(id)))).sort(byLevel), off = acc.batch(list), now = iso(), soon = g.open ? spread({ groups: [g] }, now, shift(now, 21)).filter(o => o.day >= now).slice(0, 4) : [];
    return [back('groups', 'المجموعات'), h('div.hero', null, tile(g.level), h('div', null, h('h1', null, nm(g.name)), h('p.under', null, `${LANG[g.lang]}، ${when(g.slots)}`), h('p.under', null, g.instructor_id && P(g.instructor_id) ? h('a', { href: '#instructor/' + g.instructor_id }, P(g.instructor_id).name) : 'لسه من غير انستراكتور')), A(g.academy_id)?.slug !== 'gn' && crest(A(g.academy_id))),
      h('div.row', null, h('a.btn.pri', { href: `#mark/${id}/${now}` }, 'سجّل الحضور'), zoom(g), button('', [icon('edit'), 'عدّل'], () => editGroup(g)), off.length > 0 && button('', [icon('key'), `ابعت لينك الدخول لـ ${off.length}`], () => acc.sendAll(off))),
      h('div.duo', null,
        h('section', null, h('div.head', null, h('h2', null, W.student(list.length)), button('sm', 'ضيف طلبة', () => addMembers(g))), !list.length ? h('p.empty', null, 'المجموعة لسه فاضية.') : h('ul.list', null, list.map(p => { const r = rate(ss, p.id); return h('li.file', null, avatar(p.name), h('a.grow', { href: '#student/' + p.id }, h('b', null, p.name), h('small', null, r.all ? `الحضور ${r.came} من ${r.all}` : 'لسه من غير حضور')), p.status !== 'active' ? tag('موقوف', 'bad') : !p.login && tag('من غير حساب'),
          h('button.icon', { type: 'button', 'aria-label': `شيل ${p.name} من المجموعة`, onclick: async () => { if (await ask(`تشيل ${first(p.name)} من المجموعة؟`, 'البيانات كلها هتفضل عندك، بس كورسات المجموعة هتتقفل.', 'شيل', true)) { try { await setGroups(p.id, [id], []); redraw(); } catch (e) { toast(errText(e), true); } } } }, icon('x'))); })),
          list.length > 0 && button('text', 'مبلغ مطلوب من كل المجموعة', () => dueAll(g, list))),
        h('div', null, soon.length > 0 && h('section', null, h('h2', null, 'الحصص الجاية'), h('ul.list', null, soon.map(o => h('li', null, h('button.item', { type: 'button', onclick: () => cal.show(o) }, h('span.grow', null, h('b', null, `${longDay(o.day)} ${clock(o.t)}`), h('small', null, o.was ? `بدل ${longDay(o.was.day)} ${clock(o.was.t)}` : mins(o.m))), h('span.much', null, 'انقل أو الغي')))))),
          h('section', null, h('h2', null, 'اللي فات'), !ss.length ? h('p.empty', null, 'لسه مفيش حصص متسجلة.') : h('ul.list', null, ss.slice(0, 30).map(s => { const v = Object.values(s.att); return h('li', null, h('a.item', { href: `#mark/${id}/${s.day}` }, h('span.grow', null, h('b', null, longDay(s.day)), h('small', null, s.topic || 'من غير عنوان')), h('span', null, `${v.filter(x => x !== 'a').length} من ${v.length}`), icon('next'))); }))),
          h('section', null, h('h2', null, 'الكورسات المفتوحة'), !cs.length && !fs.length ? h('p.empty', null, 'لسه مفيش كورس مفتوح للمجموعة. افتحلها كورس من «عدّل».') : h('ul.list', null, cs.map(c => h('li', null, h('a.item', { href: '#course/' + c.id }, tile(c.level), h('span.grow', null, h('b', null, nm(c.title)), h('small', null, W.file(S.files.filter(f => f.course_id === c.id).length))), icon('next')))), fs.map(f => h('li', null, h('a.item', { href: '#file/' + f.id }, sign(f), h('b.grow', null, nm(f.title)), icon('next')))))))),
      h('div.row.last', null, doer('text', g.open ? 'المجموعة خلصت' : 'رجّعها شغالة', async () => { put(S.groups, await api.put('groups', { id, open: !g.open })); toast(g.open ? 'اتنقلت للمجموعات اللي خلصت' : 'رجعت'); redraw(); }),
        button('text', 'امسح المجموعة', async () => { if (!await ask(`تمسح ${g.name}؟`, 'هتتمسح هي وكل حصصها وحضورها. الطلبة هيفضلوا. لو الكورس خلص، دوس «المجموعة خلصت» بدل المسح.', 'امسح نهائي', true)) return; try { await api.del('groups', { id }); drop(S.groups, x => x.id === id); drop(S.sessions, x => x.group_id === id); [...S.files, ...S.courses].forEach(f => { f.groups = f.groups.filter(x => x !== id); }); toast('اتمسحت'); go('groups'); } catch (e) { toast(errText(e), true); } }))];
  }
  function addMembers(g) {
    const free = pupils().filter(p => p.status === 'active' && !g.members.includes(p.id)).sort((a, b) => (b.academy_id === g.academy_id) - (a.academy_id === g.academy_id)), on = new Set(), list = h('ul.ticks');
    const fill = q => mount(list, free.filter(p => !q || p.name.toLowerCase().includes(q)).map(p => h('li', null, h('label', null, h('input', { type: 'checkbox', checked: on.has(p.id), onchange: e => e.target.checked ? on.add(p.id) : on.delete(p.id) }), h('span.grow', null, p.name), h('small', null, [p.level, p.academy_id !== g.academy_id && belongs(A(p.academy_id)), groupsOf(p.id).map(x => x.name).join('، ')].filter(Boolean).map((x, i) => [i ? '، ' : '', nm(x)]))))));
    fill('');
    const d = sheet(`ضيف طلبة لـ ${g.name}`, !free.length ? h('p', null, 'كل الطلبة موجودين في المجموعة، أو لسه مضفتش طلبة.') : form('ضيفهم', async () => {
      if (!on.size) no('اختار طالب واحد على الأقل.');
      await api.many('members', [...on].map(person_id => ({ group_id: g.id, person_id })), 'group_id,person_id'); g.members.push(...on); d.close(); toast(`اتضاف ${W.student(on.size)}`); redraw();
    }, field('دوّر', { type: 'search', sign: 'search', oninput: e => fill(e.target.value.trim().toLowerCase()) }), list));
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

  /* ================================================================ bringing a list in */
  function importer() {
    const kind = pick('بيانات مين؟', [['student', 'طلبة'], ['instructor', 'انستراكتورز']], 'student', () => raw && review()), out = h('div'); let raw = null;
    const file = h('input', { type: 'file', accept: '.xlsx,.csv,.tsv,.txt', hidden: true, onchange: async () => { const f = file.files[0]; file.value = ''; if (f) try { raw = await rowsOf(f); review(); } catch (e) { console.error(e); toast(e.code === 'old-excel' ? 'ده ملف Excel قديم (xls). احفظه xlsx وجرّب تاني.' : 'مقدرتش أقرا الملف. جرّب تنسخ الخلايا وتلصقها تحت.', true); } } });
    const paste = field('أو الصق الخلايا هنا', { tag: 'textarea', rows: 5, placeholder: 'سارة عادل\t01012345678\tA1' }, 'حدد الخلايا في Excel أو Google Sheets وانسخها والصقها زي ما هي.');
    paste.input.addEventListener('input', () => { const t = paste.input.value; if (t.trim()) { raw = tidy(csv(t)); review(); } });
    function review() {
      if (!raw?.length) { toast('الملف فاضي.', true); return; }
      const g = guess(raw), opts = [['', 'مش موجود'], ...g.titles.map((t, i) => [i, t])], keys = kind.value === 'student' ? [['name', 'الاسم'], ['phone', 'الموبايل'], ['level', 'المستوى'], ...(flag('academies') ? [['type', 'الأكاديمية']] : []), ['group', 'المجموعة'], ['note', 'ملاحظات']] : [['name', 'الاسم'], ['phone', 'الموبايل'], ['level', 'بيدرّس إيه'], ['rate', 'سعر الساعة'], ['note', 'ملاحظات']];
      const sel = Object.fromEntries(keys.map(([k, t]) => [k, field(t, { tag: 'select', options: opts, value: g.map[k] ?? '', onchange: () => paint() })]));
      const type = kind.value === 'student' && acc.which(null, 'نوع الحسابات'); if (type) type.input.addEventListener('change', () => paint());
      const typeOf = v => { const t = v.trim().toLowerCase(); return t && S.academies.find(a => [a.slug, a.name.toLowerCase(), ...a.codes.split(' ')].includes(t))?.id || type.value; };
      const into = kind.value === 'student' && S.groups.some(x => x.open) && field('حط الكل في مجموعة', { tag: 'select', options: [['', 'لأ'], ...S.groups.filter(x => x.open).sort(az).map(x => [x.id, x.name])] });
      const info = h('div'), shown = h('div.scroll'); let plan;
      function paint() {
        const col = k => (sel[k]?.value ?? '') === '' ? null : +sel[k].value, cell = (r, k) => col(k) === null ? '' : r[col(k)] || '', seen = new Set(); plan = { fresh: [], old: [], bad: 0, groups: new Map() };
        for (const r of g.body) {
          const name = cell(r, 'name').replace(/\s+/g, ' ').slice(0, 80), n = phoneOf(cell(r, 'phone')), phone = /^\d{8,15}$/.test(n) ? n : null;
          if (name.length < 2 || (phone && seen.has(phone))) { plan.bad++; continue; }
          if (phone) seen.add(phone);
          const lv = cell(r, 'level'), x = { kind: kind.value, name, phone, level: kind.value === 'student' ? (/[ABC][0-2]/i.exec(lv)?.[0] || '').toUpperCase() : lv.slice(0, 60), note: cell(r, 'note').slice(0, 2000), ...(kind.value === 'instructor' ? { rate: parseFloat(cell(r, 'rate').replace(/[^\d.]/g, '')) || 0 } : { academy_id: typeOf(cell(r, 'type')) }) };
          const known = S.people.find(p => (phone && p.phone === phone) || (!phone && p.kind === x.kind && p.name === name)), gn = kind.value === 'student' ? cell(r, 'group').trim().slice(0, 60) : '';
          (known ? plan.old : plan.fresh).push({ x, known, gn }); if (gn && !S.groups.some(v => v.name.toLowerCase() === gn.toLowerCase())) plan.groups.set(gn.toLowerCase(), { name: gn, level: x.level || 'A1' });
        }
        const nophone = plan.fresh.filter(f => !f.x.phone).length, who = kind.value === 'student' ? W.student : W.teacher;
        mount(info, h('p.big', null, plan.fresh.length ? `هيتضاف ${who(plan.fresh.length)}` : 'مفيش حد جديد يتضاف'), [plan.old.length && `موجودين عندك قبل كده: ${plan.old.length}. بياناتهم هتفضل زي ما هي.`, plan.bad && `صفوف هتتساب عشان الاسم فاضي أو الرقم متكرر: ${plan.bad}.`, nophone && `من غير رقم موبايل صحيح: ${nophone}. هيتضافوا من غير رقم.`, plan.groups.size && `هتتعمل مجموعات جديدة: ${[...plan.groups.values()].map(v => v.name).join('، ')}.`].filter(Boolean).map(t => h('p', null, t)));
        mount(shown, h('table', null, h('tr', null, keys.map(([, t]) => h('th', null, t))), g.body.slice(0, 6).map(r => h('tr', null, keys.map(([k]) => h('td', null, nm(cell(r, k))))))));
      }
      paint();
      mount(out, h('section.panel', null, h('h2', null, 'راجع الأعمدة'), h('div.cols3', null, Object.values(sel)), shown, info, h('div.two', null, type, into), doer('pri wide', 'ضيفهم', async () => {
        if (sel.name.value === '') { toast('اختار عمود الاسم.', true); return; }
        const all = [...plan.old.map(o => ({ ...o, id: o.known.id }))], made = [];
        for (const v of plan.groups.values()) { const row = await api.put('groups', { name: v.name, lang: langOf(v.name), level: LEVELS.includes(v.level) ? v.level : 'A1', slots: [], ...(type ? { academy_id: type.value } : {}) }); S.groups.push({ ...row, members: [] }); }
        for (let i = 0; i < plan.fresh.length; i += 200) { const part = plan.fresh.slice(i, i + 200), rows = await api.many('people', part.map(f => f.x)); S.people.push(...rows); made.push(...rows); part.forEach(f => { const r = rows.find(y => f.x.phone ? y.phone === f.x.phone : y.name === f.x.name && !all.some(z => z.id === y.id)); if (r) all.push({ ...f, id: r.id }); }); }
        const pairs = all.flatMap(a => [a.gn && S.groups.find(v => v.name.toLowerCase() === a.gn.toLowerCase())?.id, into?.value].filter(Boolean).map(group_id => ({ group_id, person_id: a.id }))).filter((x, i, l) => l.findIndex(y => y.group_id === x.group_id && y.person_id === x.person_id) === i && P(x.person_id)?.kind === 'student');
        for (let i = 0; i < pairs.length; i += 400) await api.many('members', pairs.slice(i, i + 400), 'group_id,person_id');
        pairs.forEach(x => G(x.group_id).members.includes(x.person_id) || G(x.group_id).members.push(x.person_id));
        toast(made.length ? `اتضاف ${(kind.value === 'student' ? W.student : W.teacher)(made.length)}` : 'اتحدّثت المجموعات'); go(kind.value === 'student' ? 'students' : 'instructors');
      })));
      out.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
    return [back('students', 'الطلبة'), h('h1', null, 'استورد بيانات'), h('section.panel', null, kind, h('div.row', null, button('pri', [icon('sheet'), 'اختار ملف Excel أو CSV'], () => file.click()), file), paste), out];
  }

  /* ================================================================ words from the office */
  async function post(row) { S.news.unshift(await api.put('news', row)); }
  function writeNews() {
    const text = field('الإعلان', { tag: 'textarea', rows: 4, required: true, maxLength: 1000, placeholder: 'بكرا أجازة، والحصة الجاية يوم السبت' }), who = lib.whom(null, 'يظهر لمين'), until = field('لحد يوم', { type: 'date', min: iso(), value: shift(iso(), 7) }, 'بعدها بيختفي لوحده.');
    const d = sheet('إعلان جديد', h('p', null, 'بيظهر أول ما يفتحوا المنصة، وبيوصل إشعار للي مفعّل التذكير.'), form('نزّله', async () => { await post({ text: text.value, ...lib.reach(who), until: until.value || null }); d.close(); toast('الإعلان نزل'); redraw(); }, text, who, until));
  }
  const newsRow = n => h('li.file', null, h('div.grow', null, h('p.pre', null, say(n.text)), h('small', null, lib.openTo(n), `، نزل ${ago(n.created_at)}`, n.until && `، لحد ${longDay(n.until)}`)), link(`https://wa.me/?text=${encodeURIComponent(n.text)}`, 'icon', h('span.vh', null, 'ابعته على واتساب'), icon('chat')),
    h('button.icon', { type: 'button', 'aria-label': 'امسح الإعلان', onclick: async () => { if (!await ask('تمسح الإعلان؟', 'هيختفي من عند الكل.', 'امسح', true)) return; try { await api.del('news', { id: n.id }); drop(S.news, x => x.id === n.id); toast('اتمسح'); redraw(); } catch (e) { toast(errText(e), true); } } }, icon('trash')));

  /* ================================================================ the control room */
  const flag = k => typeof S.settings[k] === 'boolean' ? S.settings[k] : ON.includes(k);
  const keep = async more => { const data = { ...S.settings, ...more }; for (const k in data) if (data[k] === '') delete data[k]; S.settings = (await api.put('settings', { id: true, data })).data; };
  function settings() {
    const admins = S.people.filter(p => p.kind === 'admin').sort(az), now = iso(), live = S.news.filter(n => !n.until || n.until >= now), over = S.news.filter(n => n.until && n.until < now), sw = (k, t, sub) => toggle(t, sub, flag(k), v => keep({ [k]: v }));
    const by = field('اسم الإدارة', { maxLength: 60, value: S.settings.office_name ?? '', placeholder: me.name }), tel = field('رقم واتساب الإدارة', { type: 'tel', dir: 'ltr', maxLength: 22, value: S.settings.office_phone ? S.settings.office_phone.replace(/^20(1\d{9})$/, '0$1') : '' }, 'اللي نسي الباسورد بيكلمه.'), hello = field('كلمة ترحيب في صفحة الدخول', { tag: 'textarea', rows: 2, maxLength: 200, value: S.settings.hello ?? '', placeholder: 'اختياري' });
    return [h('h1', null, 'التحكم'),
      h('section', null, h('div.head', null, h('h2', null, 'الإعلانات'), button('pri sm', [icon('horn'), 'إعلان جديد'], () => writeNews())), live.length ? h('ul.list', null, live.map(newsRow)) : h('p.empty', null, 'مفيش إعلانات شغالة. الإعلان بيظهر للي تختارهم أول ما يفتحوا المنصة.'), over.length > 0 && h('details', null, h('summary', null, `إعلانات خلصت (${over.length})`), h('ul.list', null, over.map(newsRow)))),
      h('div.duo', null, h('div', null,
        h('section.panel', null, h('h2', null, 'الطالب بيشوف إيه'), sw('s_lessons', 'المواعيد ولينك الحصة', 'ومعاها تذكير قبل الحصة بنص ساعة'), sw('s_attendance', 'الحضور والغياب'), sw('s_results', 'نتايج الكويز والأخطاء'), sw('s_balance', 'باقي الحساب', 'المبلغ الباقي بيظهر في أول صفحة')),
        h('section.panel', null, h('h2', null, 'الانستراكتور بيشوف إيه'), sw('i_results', 'مذاكرة الطلبة ونتايجهم'), sw('i_phones', 'أرقام الطلبة', 'ومعاها زرار واتساب'), sw('i_pay', 'الحساب', 'شغل الشهر والمستحق')),
        h('section.panel', null, h('h2', null, 'التسجيل'), sw('join_student', 'الطلبة يسجلوا بنفسهم', 'وكل طلب بيستنى موافقتك'), sw('join_instructor', 'الانستراكتورز يسجلوا بنفسهم'), sw('academies', 'طلاب الأكاديميات', 'لو مقفول، الأكاديميات بتختفي من التسجيل ومن اختياراتك، ولينكاتها بتتقفل. التقويم بتاعك بيفضل زي ما هو'), sw('auto', 'اقبل اللي رقمه عندي لوحده', 'من غير ما يستنى موافقتك. خلي بالك: أي حد عارف الرقم يقدر يسجل بيه قبل صاحبه'), h('p', null, h('a', { href: '#accounts' }, 'أنواع الحسابات ولينكات التسجيل')))),
        h('div', null,
        h('section.panel', null, h('h2', null, 'صفحة الدخول'), form('احفظ', async () => { const n = phoneOf(tel.value); if (tel.value && !/^\d{8,15}$/.test(n)) throw { error: 'phone' }; await keep({ office_name: by.value, office_phone: n, hello: hello.value }); toast('اتحفظ'); }, by, tel, hello), button('text', [icon('eye'), 'شوف صفحة التسجيل'], () => go('door'))),
        h('section.panel', null, h('h2', null, 'الإدارة'), h('p', null, 'اللي يقدروا يشوفوا ويعدلوا كل حاجة. التقويم بتاع كل واحد بيفضل ليه لوحده.'), h('ul.plain', null, admins.map(p => h('li.line', null, h('span.grow', null, p.name, h('small', null, p.login ? 'الحساب شغال' : 'لسه من غير حساب')), p.id === me.id ? tag('انت') : doer('sm', 'لينك دخول', () => acc.sendLink(p))))), button('', [icon('plus'), 'ضيف حد للإدارة'], () => {
          const n = field('الاسم بالكامل', { required: true, minLength: 2 }), ph = field('رقم الموبايل', { type: 'tel', dir: 'ltr', required: true }), d = sheet('حد جديد في الإدارة', h('p', null, 'حساب الإدارة بيشوف ويعدل كل حاجة، ومعاها الفلوس.'), form('ضيفه', async () => { const v = phoneOf(ph.value); if (!/^\d{8,15}$/.test(v)) throw { error: 'phone' }; const x = put(S.people, await api.put('people', { kind: 'admin', name: n.value, phone: v })); d.close(); redraw(); await acc.sendLink(x); }, n, ph)); d.classList.add('small');
        })),
        devicePanel(api), bellPanel(api, 'قبل مواعيدك اللي في التقويم.'), fingerPanel(api, me, 'شغّلها على الموبايل والكمبيوتر، لأن حساب الإدارة مفيش حد يبعتله لينك جديد.'),
        h('section.panel', null, h('h2', null, 'الباسورد بتاعك'), passwordForm(api)),
        lookPanel(), h('section.panel', null, h('h2', null, 'نسخة من البيانات'), h('p', null, 'نزّلها كل فترة واحتفظ بيها عندك.'), h('div.row', null, button('', [icon('sheet'), 'الطلبة والانستراكتورز (Excel)'], exportPeople), button('', 'كل البيانات', () => save(JSON.stringify(S, null, 1), `gn-plus-${iso()}.json`, 'application/json')))), appPanel(api.demo)))];
  }
  function save(text, name, type) { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.append(a); a.click(); a.remove(); }
  function exportPeople() {
    const cell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };      // a leading = would run as a formula
    const rows = [['النوع', 'الأكاديمية', 'الاسم', 'الموبايل', 'الإيميل', 'المستوى', 'المجموعات', 'الحالة', 'بدأ', 'آخر دخول', 'الحضور', 'باقي / مستحق', 'ملاحظات'], ...S.people.map(p => { const r = rate(marksOf(p.id), p.id); return [{ student: 'طالب', instructor: 'انستراكتور', admin: 'إدارة' }[p.kind], p.kind === 'student' ? A(p.academy_id).plain ? 'عادي' : A(p.academy_id).name : '', p.name, p.phone?.replace(/^20(1\d{9})$/, '0$1'), p.email, p.level, (p.kind === 'student' ? groupsOf(p.id) : teaching(p.id)).map(g => g.name).join('، '), { active: 'شغال', paused: 'موقوف', left: 'ساب' }[p.status], p.since, p.seen_at?.slice(0, 10), r.all ? `${r.came} من ${r.all}` : '', p.kind === 'student' ? owes(p.id) : left(p.id), p.note]; })];
    save('\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n'), `gn-plus-${iso()}.csv`, 'text/csv');
  }

  /* ================================================================ */
  const PAGES = { '': home, home, calendar: cal.page, gaps: gapsPage, follow: followPage, stats: () => st.page(), students, student, instructors, instructor, groups, group: groupPage, mark, accounts: acc.page, requests: acc.page, library: lib.page, files: lib.page, course: lib.course, file: lib.file, money: moneyPage, import: importer, settings };
  const UNDER = { student: 'students', import: 'students', instructor: 'instructors', group: 'groups', mark: 'groups', files: 'library', course: 'library', file: 'library', requests: 'accounts', gaps: '', home: '' };
  const nav = () => [{ r: '', t: 'الرئيسية', i: 'home' }, { r: 'calendar', t: 'التقويم', i: 'calendar' }, { r: 'students', t: 'الطلبة', i: 'people' }, { r: 'library', t: 'المكتبة', i: 'book' },
      { r: 'groups', t: 'المجموعات', i: 'wall', side: true }, { r: 'follow', t: 'المتابعة', i: 'follow', side: true }, { r: 'stats', t: 'الإحصائيات', i: 'chart', side: true }, { r: 'instructors', t: 'الانستراكتورز', i: 'teacher', side: true }, { r: 'accounts', t: 'الحسابات', i: 'key', n: S.requests.length + acc.stuck().length, side: true }, { r: 'money', t: 'الفلوس', i: 'wallet', side: true }, { r: 'settings', t: 'التحكم', i: 'gear', side: true }];
  /* everything the box above can find; what is done often comes first */
  const index = () => [...nav().map(x => ({ t: x.t, i: x.i, to: x.r, top: true })), ['people', 'ضيف طالب', () => editPerson('student')], ['wall', 'مجموعة جديدة', () => editGroup()], ['calendar', 'ميعاد جديد', () => cal.edit({ day: iso() })], ['horn', 'نزّل إعلان', () => writeNews()]].map(x => Array.isArray(x) ? { t: x[1], i: x[0], run: x[2], top: true } : x)
    .concat(S.people.filter(p => p.kind !== 'admin').map(p => ({ t: p.name, s: p.kind === 'student' ? groupsOf(p.id).map(g => g.name).join('، ') || 'طالب من غير مجموعة' : 'انستراكتور', k: `${p.phone || ''} ${(p.phone || '').replace(/^20/, '0')} ${p.level} ${p.code || ''}`, face: avatar(p.name), to: `${p.kind}/${p.id}` })),
      S.groups.map(g => ({ t: g.name, s: `مجموعة، ${when(g.slots)}`, k: `${g.level} ${P(g.instructor_id)?.name || ''}`, face: tile(g.level), to: 'group/' + g.id })), S.courses.map(c => ({ t: c.title, s: 'كورس', k: `${LANG[c.lang]} ${c.level}`, face: tile(c.level), to: 'course/' + c.id })), S.files.map(f => ({ t: f.title, s: [S.courses.find(c => c.id === f.course_id)?.title, kindOf(f)].filter(Boolean).join('، '), k: f.name, face: sign(f), to: 'file/' + f.id })));
  return {
    me: 'settings', nav, index,
    page(route) { sums = null; const [p, ...a] = route.split('/'), r = (Object.hasOwn(PAGES, p) ? PAGES[p] : gone)(...a); return { tab: UNDER[p] ?? p, ...(r.hero ? r : { body: r }) }; },
    reload: load, file: F, place: lib.place, push: () => S.push,
  };
}
