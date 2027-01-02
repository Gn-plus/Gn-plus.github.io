/* The office's statistics (#stats): how the students use the platform and how their study goes, for everybody or one group.
   Everything comes from what the office has loaded already (api.all()): nothing new is asked of the database.
   study_days reach 15 days back, `spent` 30 and 90; quizzes, mistakes and finished lessons are kept per lesson. */
import { h, mount, button, icon, tag, nm, iso, dayFrom, longDay, shortDay, mins, ago, W, empty, toast } from './ui.js';
import { pupil as readPupil, STATE } from './insight.js';
import { lastDays } from './shared.js';

const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
export const kpi = (ic, big, unit, t, sub, tone) => h('div.kpi', { cls: tone || '' }, h('span.kpi-i', null, icon(ic)), h('b', null, big, unit && h('small', null, ' ' + unit)), h('span', null, t), sub && h('em', null, sub));
const hours = m => m < 60 ? [m, 'دقيقة'] : [Math.round(m / 6) / 10, 'ساعة'];
const avg = l => l.length ? l.reduce((a, x) => a + x, 0) / l.length : null;
const quizPct = q => q.n ? q.s / q.n : null;
const recent = (q, from) => !q.t || iso(q.t) >= from;

/* the numbers of the page, for a set of students (exported for the tests) */
export function figures(S, ids) {
  const set = new Set(ids), now = iso(), d7 = dayFrom(-7), d14 = dayFrom(-14), d30 = dayFrom(-30);
  const people = S.people.filter(p => set.has(p.id)), active = people.filter(p => p.status === 'active');
  const days = S.days.filter(d => set.has(d.person_id) && d.minutes > 0), study = S.study.filter(s => set.has(s.person_id));
  const week = days.filter(d => d.day > d7), before = days.filter(d => d.day <= d7 && d.day > d14);
  const seen7 = active.filter(p => p.seen_at && Date.now() - new Date(p.seen_at) < 7 * 864e5);
  const quizzes = study.flatMap(s => (s.quizzes || []).filter(q => recent(q, d30)).map(q => quizPct(q))).filter(x => x != null);
  const marks = S.sessions.filter(s => s.day > d30).flatMap(s => Object.entries(s.att || {}).filter(([id]) => set.has(id)).map(([, m]) => m));
  const daily = lastDays(14).map(d => { const l = days.filter(x => x.day === d); return { day: d, minutes: l.reduce((a, x) => a + x.minutes, 0), people: new Set(l.map(x => x.person_id)).size }; });
  /* the way in: signed up, came in once, came in this week, studied this week, finished a lesson */
  const funnel = [['سجلوا', active.length], ['دخلوا المنصة', active.filter(p => p.seen_at).length], ['دخلوا آخر 7 أيام', seen7.length],
    ['ذاكروا آخر 7 أيام', new Set(week.map(d => d.person_id)).size], ['خلصوا درس واحد على الأقل', new Set(study.filter(s => s.finished || s.pct >= 1).map(s => s.person_id)).size]];
  /* mistakes: how often, and by whom */
  const miss = new Map();
  for (const s of study) for (const [k, n] of Object.entries(s.misses || {})) { const m = miss.get(k) || { k, n: 0, who: new Map() }; m.n += n; m.who.set(s.person_id, (m.who.get(s.person_id) || 0) + n); miss.set(k, m); }
  const mistakes = [...miss.values()].sort((a, b) => b.n - a.n || b.who.size - a.who.size);
  /* lessons: who opened them, who finished, how the quizzes went */
  const by = new Map();
  for (const s of study) { const f = by.get(s.file_id) || { id: s.file_id, people: 0, opens: 0, done: 0, minutes: 0, q: [] }; f.people++; f.opens += s.opens || 0; f.minutes += s.minutes || 0; if (s.finished || s.pct >= 1) f.done++; for (const q of s.quizzes || []) { const p = quizPct(q); if (p != null) f.q.push(p); } by.set(s.file_id, f); }
  const lessons = [...by.values()].map(f => ({ ...f, score: avg(f.q) })).sort((a, b) => b.people - a.people || b.opens - a.opens);
  /* students: time in 30 days, results, attendance, last seen */
  const rows = people.map(p => {
    const st = study.filter(s => s.person_id === p.id), q = st.flatMap(s => (s.quizzes || []).map(quizPct)).filter(x => x != null), mk = S.sessions.filter(s => s.att?.[p.id]).map(s => s.att[p.id]);
    return { p, minutes: S.spent?.[p.id]?.['30'] || 0, done: st.filter(s => s.finished || s.pct >= 1).length, score: avg(q), came: mk.length ? mk.filter(m => m !== 'a').length / mk.length : null, seen: p.seen_at || null };
  });
  return {
    active: active.length, seen7: seen7.length, studied7: new Set(week.map(d => d.person_id)).size,
    week: week.reduce((a, d) => a + d.minutes, 0), before: before.reduce((a, d) => a + d.minutes, 0),
    score: avg(quizzes), quizzes: quizzes.length, attendance: marks.length ? marks.filter(m => m !== 'a').length / marks.length : null,
    daily, funnel, mistakes, lessons, rows, quiet: active.filter(p => !p.seen_at || Date.now() - new Date(p.seen_at) >= 7 * 864e5).length, today: now,
  };
}

/* one student's numbers, and where they stand among the others of their groups (exported for the tests) */
export function standing(S, id, peers) {
  const me = figures(S, [id]), days = S.days.filter(d => d.person_id === id && d.minutes > 0).map(d => d.day);
  let streak = 0; for (let i = days.includes(iso()) ? 0 : 1; days.includes(dayFrom(-i)); i++) streak++;
  const study = S.study.filter(s => s.person_id === id), r = me.rows[0] || {};
  const others = peers.filter(x => x !== id), all = figures(S, [id, ...others]).rows.filter(x => x.p.status === 'active' || x.p.id === id);
  const place = others.length ? [...all].sort((a, b) => b.minutes - a.minutes).findIndex(x => x.p.id === id) + 1 : 0;
  const scores = all.filter(x => x.p.id !== id && x.score != null).map(x => x.score);
  return { ...me, month: r.minutes || 0, done: r.done || 0, opened: study.length, came: r.came ?? null, seen: r.seen || null, streak,
    studied: new Set(days).size, place, of: all.length, peers: scores.length ? avg(scores) : null };
}

/* the numbers on a student's own page in the office */
export function profileStats(S, p, peers) {
  const f = standing(S, p.id, peers), trend = f.before ? Math.round((f.week - f.before) / f.before * 100) : null, marks = S.sessions.filter(s => s.att?.[p.id]);
  const vs = f.score != null && f.peers != null ? Math.round((f.score - f.peers) * 100) : null;
  return h('section.panel.me-stats', null, h('div.head', null, h('h2', null, 'إحصائيات الطالب'), h('small.under', null, `لحد ${longDay(f.today)}`)),
    h('div.kpis', null,
      kpi('clock', ...hours(f.week), 'مذاكرة آخر 7 أيام', trend == null ? (f.week ? 'أول أسبوع يذاكر فيه' : 'مذاكرش الأسبوع ده') : trend === 0 ? 'زي الأسبوع اللي قبله' : `${trend > 0 ? '+' : ''}${trend}% عن الأسبوع اللي قبله`, f.week === 0 ? 'warn' : trend > 0 ? 'good' : trend < 0 ? 'warn' : ''),
      kpi('calendar', ...hours(f.month), 'مذاكرة آخر 30 يوم', f.studied ? `ذاكر ${W.day(f.studied)} من آخر 15` : 'لسه مذاكرش'),
      kpi('medal', f.score == null ? '–' : Math.round(f.score * 100), f.score == null ? null : '%', 'متوسط الاختبارات', f.score == null ? 'لسه مفيش اختبارات' : vs == null ? `${f.quizzes} اختبار آخر 30 يوم` : vs === 0 ? 'زي متوسط مجموعته' : `${vs > 0 ? 'أعلى' : 'أقل'} من مجموعته بـ ${Math.abs(vs)}%`, f.score == null ? '' : f.score >= .7 ? 'good' : f.score < .5 ? 'warn' : ''),
      kpi('check', f.came == null ? '–' : Math.round(f.came * 100), f.came == null ? null : '%', 'الحضور', f.came == null ? 'لسه مفيش حضور متسجل' : `${marks.filter(s => s.att[p.id] !== 'a').length} من ${W.session(marks.length)}`, f.came == null ? '' : f.came >= .8 ? 'good' : f.came < .6 ? 'warn' : ''),
      kpi('book', f.done, null, 'دروس خلصها', f.opened ? `من ${W.lesson(f.opened)} فتحها` : 'لسه مفتحش دروس'),
      kpi('eye', f.streak || (f.seen ? ago(f.seen) : '–'), f.streak ? (f.streak === 1 ? 'يوم' : 'أيام') : null, f.streak ? 'مذاكرة ورا بعض' : 'آخر دخول', f.streak ? (f.seen ? `آخر دخول ${ago(f.seen)}` : null) : f.seen ? null : 'لسه مدخلش المنصة', !f.seen || Date.now() - new Date(f.seen) >= 7 * 864e5 ? 'warn' : '')),
    f.place > 0 && h('p.me-place', null, icon('chart'), h('span', null, 'الترتيب في المذاكرة وسط المجموعة آخر 30 يوم: ', h('b', null, `${f.place} من ${f.of}`), f.place === 1 ? '، الأول.' : f.place === f.of && f.of > 2 ? '، الأخير.' : '.')));
}

/* one line per student, for Excel */
export function sheetOf(f, name) {
  const q = s => /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  const lines = [['الكود', 'الطالب', 'المجموعة', 'المستوى', 'آخر دخول', 'دقايق مذاكرة آخر 30 يوم', 'دروس خلصها', 'متوسط الاختبارات %', 'الحضور %']]
    .concat(f.rows.map(r => [r.p.code || '', r.p.name, name(r.p), r.p.level || '', r.seen ? iso(r.seen) : 'لسه', r.minutes, r.done, r.score == null ? '' : Math.round(r.score * 100), r.came == null ? '' : Math.round(r.came * 100)].map(String)));
  return '\ufeff' + lines.map(l => l.map(q).join(',')).join('\r\n');
}

/* who is fine, who needs a look, who needs help: the instructor's reading, for the whole academy or one group */
function standPanel(S, ids, P) {
  const today = iso(), l = ids.map(id => P(id)).filter(p => p && p.status === 'active').map(p => {
    const marks = S.sessions.filter(s => s.att?.[p.id]).sort((a, b) => a.day.localeCompare(b.day)).map(s => s.att[p.id]);
    return { p, r: readPupil({ days: S.days.filter(d => d.person_id === p.id), study: S.study.filter(s => s.person_id === p.id), marks, today }) };
  });
  if (!l.length) return null;
  const n = k => l.filter(x => x.r.state === k).length, rank = { risk: 0, watch: 1, good: 2 }, need = l.filter(x => x.r.state !== 'good').sort((a, b) => rank[a.r.state] - rank[b.r.state]);
  return h('section.panel.stand', null, h('div.head', null, h('h2', null, 'حالة الطلبة'), h('span.much', null, 'نفس قراية الانستراكتور')),
    h('div.stand-bar', { role: 'img', 'aria-label': `${n('good')} ماشيين تمام، ${n('watch')} محتاجين متابعة، ${n('risk')} محتاجين مساعدة` }, ['good', 'watch', 'risk'].map(k => n(k) > 0 && h('i', { cls: k, vars: { v: n(k) / l.length } }))),
    h('div.stand-key', null, ['good', 'watch', 'risk'].map(k => h('span', null, h('i', { cls: k }), `${STATE[k][0]}: `, h('b', null, n(k))))),
    need.length > 0 && h('ul.st-quiet', null, need.slice(0, 6).map(({ p, r }) => h('li', null, h('a', { href: '#student/' + p.id }, nm(p.name)), h('small', null, r.warn[0] || r.tips[0] || ''), tag(STATE[r.state][0], STATE[r.state][1])))),
    need.length > 6 && h('p.under', null, `و${W.student(need.length - 6)} كمان، تلاقيهم في صفحة كل طالب.`));
}

export function stats({ S, P, F, pupils, groupsOf, back, redraw }) {
  let on = '';                                                          // '' = everybody, or a group's id
  function page() {
    const groups = S().groups.filter(g => g.open && g.members.length), g = groups.find(x => x.id === on), ids = g ? g.members : pupils().map(p => p.id);
    const f = figures(S(), ids), file = id => F(id), where = p => groupsOf(p.id).filter(x => x.open).map(x => x.name).join('، ');
    const chip = (id, t, n) => h('button.chip', { type: 'button', 'aria-pressed': String(on === id), onclick: () => { on = id; redraw(); } }, nm(t), h('small', null, n));
    const trend = f.before ? Math.round((f.week - f.before) / f.before * 100) : null;
    const top = Math.max(1, ...f.daily.map(d => d.minutes)), told = h('p.read', { 'aria-live': 'polite' }), rest = () => mount(told, 'آخر أسبوعين: ', h('b', null, mins(f.daily.reduce((a, d) => a + d.minutes, 0))), ` مذاكرة، و${W.student(f.daily.reduce((a, d) => Math.max(a, d.people), 0))} في أكتر يوم.`); rest();
    const say = d => mount(told, longDay(d.day), ': ', h('b', null, d.minutes ? mins(d.minutes) : 'مفيش مذاكرة'), d.people ? ` من ${W.student(d.people)}` : '');
    const save = () => { const a = h('a', { href: URL.createObjectURL(new Blob([sheetOf(f, where)], { type: 'text/csv;charset=utf-8' })), download: `GN-Plus-${g ? 'group' : 'students'}-${f.today}.csv` }); document.body.append(a); a.click(); a.remove(); toast('التقرير نزل. افتحه بـ Excel أو Google Sheets.'); };
    const lead = f.mistakes[0], best = [...f.rows].sort((a, b) => b.minutes - a.minutes).filter(r => r.minutes > 0).slice(0, 5);
    const weak = f.lessons.filter(l => l.q.length >= 2 && l.score != null && file(l.id)).sort((a, b) => a.score - b.score).slice(0, 4);
    if (!pupils().length) return [back('', 'الرئيسية'), h('h1', null, 'الإحصائيات'), empty('لسه مفيش طلبة. أول ما يسجلوا ويذاكروا هتظهر أرقامهم هنا.')];
    return [back('', 'الرئيسية'),
      h('div.head.st-head', null, h('div', null, h('h1', null, 'الإحصائيات'), h('p.under', null, `استخدام الطلبة ومذاكرتهم، لحد ${longDay(f.today)}`)), button('sm', [icon('save'), 'نزّل تقرير Excel'], save)),
      groups.length > 0 && h('div.filter', { role: 'group', 'aria-label': 'المجموعة' }, chip('', 'كل الطلبة', pupils().length), groups.map(x => chip(x.id, x.name, x.members.length))),
      h('div.kpis', null,
        kpi('people', f.active, null, 'طالب شغال', f.quiet ? `${f.quiet} مدخلوش من أسبوع` : 'كلهم دخلوا الأسبوع ده', f.quiet ? 'warn' : 'good'),
        kpi('eye', pct(f.seen7, f.active), '%', 'دخلوا آخر 7 أيام', `${f.seen7} من ${f.active}`),
        kpi('book', f.studied7, null, 'ذاكروا آخر 7 أيام', `${pct(f.studied7, f.active)}% من الشغالين`),
        kpi('clock', ...hours(f.week), 'مذاكرة آخر 7 أيام', trend == null ? 'مفيش أسبوع قبله للمقارنة' : trend === 0 ? 'زي الأسبوع اللي قبله' : `${trend > 0 ? '+' : ''}${trend}% عن الأسبوع اللي قبله`, trend > 0 ? 'good' : trend < 0 ? 'warn' : ''),
        kpi('medal', f.score == null ? '–' : Math.round(f.score * 100), f.score == null ? null : '%', 'متوسط الاختبارات', f.quizzes ? `${f.quizzes} اختبار آخر 30 يوم` : 'لسه مفيش اختبارات'),
        kpi('check', f.attendance == null ? '–' : Math.round(f.attendance * 100), f.attendance == null ? null : '%', 'الحضور آخر 30 يوم', f.attendance == null ? 'لسه مفيش حضور متسجل' : null)),
      standPanel(S(), ids, P),
      h('div.duo', null,
        h('section.panel', null, h('h2', null, 'المذاكرة كل يوم'), told,
          h('div.st-cols', { onmouseleave: rest }, f.daily.map(d => h('button', { type: 'button', 'aria-label': `${longDay(d.day)}: ${d.minutes ? mins(d.minutes) : 'مفيش'}`, onmouseenter: () => say(d), onfocus: () => say(d), onclick: () => say(d), onblur: rest }, d.people > 0 && h('small', null, d.people), h('i', { vars: { v: d.minutes / top } })))),
          h('div.axis', { 'aria-hidden': 'true' }, h('span', null, shortDay(f.daily[0].day)), h('span', null, 'النهارده')), h('p.under', null, 'الرقم فوق العمود: عدد الطلبة اللي ذاكروا اليوم ده.')),
        h('section.panel', null, h('h2', null, 'رحلة الطالب'), h('p.under', null, 'من التسجيل لحد ما يخلّص أول درس. أكبر فرق بين خطوتين هو اللي محتاج شغلك.'),
          h('ol.funnel', null, f.funnel.map(([t, n], i) => h('li', null, h('span', null, t), h('b', null, n, h('small', null, i ? ` ${pct(n, f.funnel[0][1])}%` : '')), h('i', { vars: { v: f.funnel[0][1] ? n / f.funnel[0][1] : 0 } })))))),
      h('section.panel.st-miss', null, h('div.head', null, h('h2', null, 'الغلطات المتكررة'), f.mistakes.length > 0 && h('span.much', null, f.mistakes.length > 10 ? `${f.mistakes.length} موضوع` : `${f.mistakes.length} مواضيع`)),
        !f.mistakes.length ? h('p.empty', null, 'لسه مفيش غلطات متسجلة من الدروس. الدروس التفاعلية بتبعت الغلطات لوحدها.') : [
          lead && h('p.tip', null, icon('alert'), h('span', null, 'أكتر حاجة بيغلطوا فيها: ', h('b', null, nm(lead.k)), ` (${lead.n} مرة من ${W.student(lead.who.size)}). ممكن تبدأ بيها الحصة الجاية.`)),
          h('ol.st-bars', null, f.mistakes.slice(0, 10).map(m => h('li', null, h('details', null, h('summary', null, h('span.grow', null, nm(m.k)), h('b', null, m.n), h('small', null, W.student(m.who.size)), h('i', { vars: { v: m.n / f.mistakes[0].n } })),
            h('ul.who', null, [...m.who.entries()].sort((a, b) => b[1] - a[1]).map(([id, n]) => P(id) && h('li', null, h('a', { href: '#student/' + id }, nm(P(id).name)), h('small', null, `${n} مرة`)))))))) ]),
      h('div.duo', null,
        h('section.panel', null, h('h2', null, 'الدروس الأكتر استخدامًا'), !f.lessons.length ? h('p.empty', null, 'لسه محدش فتح دروس.') :
          h('table.st-table', null, h('tr', null, h('th', null, 'الدرس'), h('th', null, 'طلبة'), h('th', null, 'خلصوه'), h('th', null, 'الاختبارات')),
            f.lessons.filter(l => file(l.id)).slice(0, 8).map(l => h('tr', null, h('td', null, h('a', { href: '#file/' + l.id }, nm(file(l.id).title))), h('td', null, l.people), h('td', null, `${pct(l.done, l.people)}%`), h('td', { cls: l.score == null ? '' : l.score >= .7 ? 'good' : l.score >= .5 ? 'wait' : 'bad' }, l.score == null ? '–' : `${Math.round(l.score * 100)}%`))))),
        h('section.panel', null, h('h2', null, 'دروس محتاجة شرح تاني'), !weak.length ? h('p.empty', null, 'لسه مفيش نتايج كفاية. لازم اختبارين على الأقل في الدرس.') :
          [h('p.under', null, 'أقل متوسط في الاختبارات:'), h('ul.list', null, weak.map(l => h('li', null, h('a.item', { href: '#file/' + l.id }, h('span.grow', null, h('b', null, nm(file(l.id).title)), h('small', null, `${l.q.length} اختبار من ${W.student(l.people)}`)), h('span.tag', { cls: l.score >= .5 ? 'wait' : 'bad' }, `${Math.round(l.score * 100)}%`)))))])),
      h('div.duo', null,
        h('section.panel', null, h('h2', null, 'الأكتر مذاكرة آخر 30 يوم'), !best.length ? h('p.empty', null, 'لسه محدش ذاكر على المنصة الشهر ده.') :
          h('ol.st-top', null, best.map((r, i) => h('li', null, h('span.st-n', null, i + 1), h('a.grow', { href: '#student/' + r.p.id }, nm(r.p.name)), h('b', null, mins(r.minutes)))))),
        h('section.panel', null, h('h2', null, 'محتاجين متابعة'), h('p', null, f.quiet ? `${W.student(f.quiet)} مدخلوش المنصة من أسبوع أو أكتر.` : 'كل الطلبة الشغالين دخلوا آخر أسبوع.'),
          h('ul.st-quiet', null, f.rows.filter(r => r.p.status === 'active' && (!r.seen || Date.now() - new Date(r.seen) >= 7 * 864e5)).slice(0, 6).map(r => h('li', null, h('a', { href: '#student/' + r.p.id }, nm(r.p.name)), h('small', null, r.seen ? `آخر دخول ${ago(r.seen)}` : 'لسه مدخلش')))),
          h('a.btn.sm', { href: '#follow' }, 'صفحة المتابعة'))),
      groups.length > 1 && !g && h('section.panel', null, h('h2', null, 'المجموعات'), h('table.st-table', null, h('tr', null, h('th', null, 'المجموعة'), h('th', null, 'طلبة'), h('th', null, 'حضور'), h('th', null, 'مذاكرة للطالب'), h('th', null, 'الاختبارات')),
        groups.map(x => { const y = figures(S(), x.members), each = y.rows.length ? Math.round(y.rows.reduce((a, r) => a + r.minutes, 0) / y.rows.length) : 0; return h('tr', null, h('td', null, h('a', { href: '#group/' + x.id }, nm(x.name))), h('td', null, x.members.length), h('td', null, y.attendance == null ? '–' : `${Math.round(y.attendance * 100)}%`), h('td', null, each ? mins(each) : '–'), h('td', null, y.score == null ? '–' : `${Math.round(y.score * 100)}%`)); }))),
      h('p.note', null, 'الأرقام من نشاط الطلبة على المنصة: الدخول، ودقايق المذاكرة، والدروس التفاعلية اللي بتبعت النتايج والغلطات، والحضور المتسجل.')];
  }
  return { page };
}

/* what the numbers say about one student, and what to do: the same reading the instructor gets */
export function profileTips(S, p) {
  const marks = S.sessions.filter(s => s.att?.[p.id]).sort((a, b) => a.day.localeCompare(b.day)).map(s => s.att[p.id]);
  const r = readPupil({ days: S.days.filter(d => d.person_id === p.id), study: S.study.filter(s => s.person_id === p.id), marks, today: iso() });
  if (!r.tips.length && !r.warn.length) return null;
  return h('section.panel.me-tips', null, h('div.head', null, h('h2', null, 'نصايح'), tag(STATE[r.state][0], STATE[r.state][1])),
    r.warn.length > 0 && h('p.under', null, r.warn.join('، ')),
    h('ul.tips', null, r.tips.map(t => h('li', null, icon('follow'), h('span', null, t)))));
}
