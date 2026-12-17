/* What instructors and students see. All of it comes from home() in the database,
   which only ever returns their own groups and files. */
import { h, mount, field, kv, tag, icon, nm, first, W, mins, iso, DAY, longDay, monthName, ago, limit, empty, link } from './ui.js';
import { LANG, tile, tiles, when, clock, lessonsOn, nextLesson, dayWord, MARK, rate, strip, attendance, best, mistakes, ranked, shelf, zoom, passwordForm } from './shared.js';

export async function desk({ api, openFile, redraw }) {
  let H;
  const load = async () => { H = await limit(api.home(), 40000); };
  await load();
  const pupil = H.me.kind === 'student', G = id => H.groups.find(g => g.id === id), now = iso();
  const hello = () => h('h1', null, `أهلًا يا ${first(H.me.name)}`);
  const back = (r, t) => h('a.back', { href: '#' + r }, icon('back'), t);
  const gone = () => [h('h1', null, 'مش موجود'), h('p', null, 'ممكن يكون اتقفل أو اتمسح.'), h('a.btn.pri', { href: '#' }, 'الرئيسية')];
  const coming = () => H.groups.map(g => [g, nextLesson(g)]).filter(x => x[1]).sort((a, b) => (a[1].day + a[1].t).localeCompare(b[1].day + b[1].t));

  /* ---- files ---- */
  const fresh = f => !f.study && Date.now() - new Date(f.created_at) < 7 * DAY;
  const did = f => f.study ? [f.study.pct > 0 && (f.study.pct >= 1 ? 'خلصته' : `خلصت ${Math.round(f.study.pct * 100)}%`), f.study.minutes > 0 && `ذاكرت ${mins(f.study.minutes)}`, ago(f.study.last_at)].filter(Boolean).join('، ') : pupil && fresh(f) ? ['جديد', f.note].filter(Boolean).join('، ') : '';
  let find = '';
  function files() {
    const box = h('div'), fill = () => { const q = find.trim().toLowerCase(), l = H.files.filter(f => !q || (f.title + ' ' + f.folder).toLowerCase().includes(q)); mount(box, q && !l.length ? h('p.empty', null, 'مفيش ملف بالاسم ده.') : shelf(l, openFile, did)); };
    fill();
    return [h('h1', null, 'الملفات'), H.files.length > 8 && field('دوّر', { type: 'search', value: find, placeholder: 'اسم الملف أو الفولدر', oninput: e => { find = e.target.value; fill(); } }), box];
  }

  /* ---- student ---- */
  function studentHome() {
    const next = coming(), last = H.files.filter(f => f.kind === 'html' && f.study && !(f.study.pct >= 1)).sort((a, b) => b.study.last_at.localeCompare(a.study.last_at))[0], latest = H.files.filter(f => f !== last).slice(0, 5);
    const marks = H.groups.flatMap(g => g.sessions).sort((a, b) => a.day.localeCompare(b.day));
    return [hello(),
      !H.groups.length ? h('p', null, 'لسه متحطتش في مجموعة. أول ما الإدارة تضيفك هتلاقي مواعيدك هنا.') :
        next.length ? next.slice(0, 3).map(([g, l], i) => h('section.next', { cls: i ? 'more' : '' }, tile(g.level), h('div.grow', null, h('h2', null, `${dayWord(l.day)} ${clock(l.t)}`), h('p', null, nm(g.name), g.instructor && `، مع ${g.instructor}`)), g.link && link(g.link, i ? 'btn' : 'btn pri', 'ادخل الحصة')))
          : h('section.next', null, tile(H.groups[0].level), h('div.grow', null, h('h2', null, nm(H.groups[0].name)), h('p', null, 'المواعيد لسه متحددتش.')), zoom(H.groups[0])),
      last && h('section', null, h('h2', null, 'كمّل مذاكرة'), h('ul.list', null, h('li', null, h('button.item.go', { type: 'button', onclick: () => openFile(last) }, h('span.grow', null, h('b', null, nm(last.title)), h('small', null, did(last))), h('span.btn.pri.sm', null, 'كمّل'))))),
      h('section', null, h('div.head', null, h('h2', null, last ? 'باقي ملفاتك' : 'ملفاتك'), H.files.length > latest.length + (last ? 1 : 0) && h('a.btn.sm', { href: '#files' }, 'كل الملفات')), shelf(latest.map(f => ({ ...f, folder: '' })), openFile, did)),
      marks.length > 0 && h('section', null, h('div.head', null, h('h2', null, 'حضورك'), h('a.btn.sm', { href: '#attendance' }, 'التفاصيل')), h('p', null, `حضرت ${marks.filter(m => m.mark !== 'a').length} من ${marks.length}`), strip(marks.slice(-14).map(m => [m.day, m.mark])))];
  }
  const myAttendance = () => [h('h1', null, 'الحضور'), !H.groups.length ? empty('لسه متحطتش في مجموعة.') : H.groups.map(g => {
    const r = { all: g.sessions.length, came: g.sessions.filter(s => s.mark !== 'a').length };
    return h('section', null, h('div.hero', null, tile(g.level), h('div', null, h('h2', null, nm(g.name)), h('p.under', null, [LANG[g.lang], g.instructor, when(g.slots)].filter(Boolean).join('، ')), zoom(g) && h('p', null, zoom(g)))),
      !r.all ? h('p.empty', null, 'لسه مفيش حصص متسجلة.') : [h('p', null, `حضرت ${r.came} من ${r.all}`), h('ul.list', null, g.sessions.map(s => h('li.file', null, h('span.grow', null, h('b', null, longDay(s.day)), h('small', null, s.topic ? nm(s.topic) : mins(s.minutes))), tag(MARK[s.mark], { p: 'good', l: 'wait', a: 'bad' }[s.mark]))))]);
  })];

  /* ---- instructor ---- */
  const isDone = (g, day) => g.sessions.some(s => s.day === day);
  function teacherHome() {
    const today = H.groups.flatMap(g => lessonsOn(g, now, now).map(l => ({ g, ...l }))).sort((a, b) => a.t.localeCompare(b.t));
    const gaps = H.groups.filter(g => g.members.length && g.sessions.length).flatMap(g => lessonsOn(g, iso(Date.now() - 7 * DAY), iso(Date.now() - DAY)).filter(l => !isDone(g, l.day) && l.day > g.sessions.at(-1).day).map(l => ({ g, ...l }))).sort((a, b) => b.day.localeCompare(a.day));
    const month = H.taught.filter(s => s.day.startsWith(now.slice(0, 7))), next = !today.length && coming()[0];
    return [hello(),
      !H.groups.length ? empty('لسه مفيش مجموعات باسمك. أول ما الإدارة تديك مجموعة هتظهر هنا.') : [
        h('section', null, h('h2', null, today.length ? `${W.session(today.length)} النهارده` : 'مفيش حصص النهارده'),
          today.length > 0 ? h('ul.list', null, today.map(({ g, t }) => h('li.today', null, tile(g.level), h('span.grow', null, h('b', null, nm(g.name)), h('small', null, clock(t))), h('span.row', null, zoom(g),
            isDone(g, now) ? h('a.tag.good', { href: `#mark/${g.id}/${now}` }, 'الحضور اتسجل') : h('a.btn.pri', { href: `#mark/${g.id}/${now}` }, 'سجّل الحضور')))))
            : next && h('p', null, 'الجاية ', nm(next[0].name), `، ${dayWord(next[1].day)} ${clock(next[1].t)}.`)),
        gaps.length > 0 && h('section', null, h('h2', null, 'حصص ناقصها الحضور'), h('ul.list', null, gaps.map(({ g, day, t }) => h('li', null, h('a.item', { href: `#mark/${g.id}/${day}` }, h('span.grow', null, h('b', null, nm(g.name)), h('small', null, `${longDay(day)} ${clock(t)}`)), icon('next')))))),
        h('section', null, h('h2', null, 'مجموعاتك'), tiles(H.groups, g => W.student(g.members.length)))],
      month.length > 0 && h('p.note', null, `${monthName(now)}: ${W.session(month.length)}، ${mins(month.reduce((a, s) => a + s.minutes, 0))}.`)];
  }
  const groups = () => [h('h1', null, 'المجموعات'), H.groups.length ? tiles(H.groups, g => when(g.slots)) : empty('لسه مفيش مجموعات باسمك.')];
  function group(id) {
    const g = G(id); if (!g || pupil) return gone();
    const wrong = mistakes(H.study.filter(s => g.members.some(m => m.id === s.person_id))), fs = H.files.filter(f => f.groups.includes(id));
    return [back('groups', 'المجموعات'), h('div.hero', null, tile(g.level), h('div', null, h('h1', null, nm(g.name)), h('p.under', null, `${LANG[g.lang]}، ${when(g.slots)}`), g.note && h('p.under', null, nm(g.note)))),
      h('div.row', null, h('a.btn.pri', { href: `#mark/${id}/${now}` }, 'سجّل الحضور'), zoom(g)),
      h('div.duo', null,
        h('section', null, h('h2', null, W.student(g.members.length)), !g.members.length ? h('p.empty', null, 'المجموعة لسه فاضية. الإدارة هي اللي بتضيف الطلبة.') : h('ul.list', null, g.members.map(p => {
          const r = rate(g.sessions, p.id), st = H.study.filter(s => s.person_id === p.id), m = st.reduce((a, s) => a + s.minutes, 0), b = best(st.flatMap(s => s.quizzes || []));
          return h('li.file', null, h('span.grow', null, h('b', null, p.name), h('small', null, [r.all ? `الحضور ${r.came} من ${r.all}` : 'لسه من غير حضور', m ? `مذاكرة ${mins(m)}` : st.length ? 'بدأ مذاكرة' : 'لسه من غير مذاكرة'].join('، '))), b && h('span', null, `أحسن كويز ${b.s} من ${b.n}`));
        }))),
        h('div', null, h('section', null, h('h2', null, 'الحصص'), !g.sessions.length ? h('p.empty', null, 'لسه مفيش حصص متسجلة.') : h('ul.list', null, g.sessions.slice(0, 20).map(s => { const v = Object.values(s.att); return h('li', null, h('a.item', { href: `#mark/${id}/${s.day}` }, h('span.grow', null, h('b', null, longDay(s.day)), h('small', null, s.topic ? nm(s.topic) : 'من غير عنوان')), h('span', null, `${v.filter(x => x !== 'a').length} من ${v.length}`), icon('next'))); }))),
          wrong.length > 0 && h('section.panel', null, h('h2', null, 'أكتر الأخطاء'), ranked(wrong)))),
      fs.length > 0 && h('section', null, h('h2', null, 'ملفات المجموعة'), shelf(fs.map(f => ({ ...f, folder: '' })), openFile))];
  }
  function mark(id, day) {
    const g = G(id); if (!g || pupil) return gone();
    return [back('group/' + id, g.name), h('h1', null, 'الحضور'), attendance({ group: g, members: g.members, sessions: g.sessions, day: day || now, back: () => { location.hash = 'group/' + id; },
      async save(...a) {
        const s = await api.saveSession(id, ...a), old = g.sessions.findIndex(x => x.day === s.day), t = H.taught.find(x => x.day === s.day && x.group_id === id);
        if (old < 0) { g.sessions.push(s); g.sessions.sort((x, y) => y.day.localeCompare(x.day)); } else g.sessions[old] = s;
        if (t) t.minutes = s.minutes; else H.taught.unshift({ day: s.day, minutes: s.minutes, group_id: id });
      } })];
  }

  const account = () => [h('h1', null, 'حسابي'), h('div.duo', null,
    h('section.panel', null, h('h2', null, 'بياناتك'), kv([['الاسم', H.me.name], H.me.level && [pupil ? 'المستوى' : 'بتدرّس', H.me.level], H.groups.length > 0 && ['المجموعات', H.groups.map(g => g.name).join('، ')]]), h('p.note', null, 'لو فيه حاجة غلط، كلم الإدارة تعدلها.')),
    h('section.panel', null, h('h2', null, 'الباسورد'), passwordForm(api)))];

  const PAGES = pupil ? { '': studentHome, files, attendance: myAttendance, account } : { '': teacherHome, groups, group, mark, files, account };
  return {
    nav: () => pupil ? [['', 'الرئيسية'], ['files', 'الملفات'], ['attendance', 'الحضور'], ['account', 'حسابي']] : [['', 'الرئيسية'], ['groups', 'المجموعات'], ['files', 'الملفات'], ['account', 'حسابي']],
    page(route) { const [p, ...a] = route.split('/'); return { tab: p === 'group' || p === 'mark' ? 'groups' : p, body: (Object.hasOwn(PAGES, p) ? PAGES[p] : gone)(...a) }; },
    reload: load, file: id => H.files.find(f => f.id === id),
  };
}
