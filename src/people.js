/* What instructors and students see. All of it comes from home() in the database,
   which only ever returns their own groups, courses and files. */
import { h, mount, button, field, kv, tag, icon, nm, say, first, W, mins, money, iso, dayFrom, DAY, longDay, monthName, ago, limit, empty, link, wa, meter, avatar, busy } from './ui.js';
import { appNotice, appPanel } from './phone.js';
import { calendar } from './calendar.js';
import { bellPanel } from './remind.js';
import { fingerNotice, fingerPanel } from './finger.js';
import { LANG, tile, tiles, when, clock, lessonsOn, nextLesson, dayWord, MARK, rate, strip, attendance, best, mistakes, ranked, zoom, passwordForm, passNotice, sign, kindOf, units, isDone, byLevel, courseCard, inOrder, crest, newsList } from './shared.js';

/* glasses: the office is looking through this person's eyes, so there is nothing to press */
export async function desk({ api, me, openFile, out, redraw, glasses }) {
  let H;
  const load = async still => { const x = await limit(api.home(), 40000); if (still && !still()) return false; H = x; H.courses ||= []; H.news ||= []; H.events ||= []; H.show ||= { lessons: true, attendance: true, results: true }; H.courses.sort(byLevel); return true; };
  await load();
  const pupil = H.me.kind === 'student', G = id => H.groups.find(g => g.id === id), C = id => H.courses.find(c => c.id === id), now = iso();
  const back = (r, t) => h('a.back', { href: '#' + r }, icon('back'), t);
  const gone = () => [h('h1', null, 'مش موجود'), h('p', null, 'ممكن يكون اتقفل أو اتمسح.'), h('a.btn.pri', { href: '#' }, 'الرئيسية')];
  const coming = () => H.groups.map(g => [g, nextLesson(g)]).filter(x => x[1]).sort((a, b) => (a[1].day + a[1].t).localeCompare(b[1].day + b[1].t));
  const mine = H.me.academy, kind = !pupil ? 'انستراكتور' : !mine || mine.plain ? 'طالب' : `طالب ${mine.name}`;
  const hello = () => [h('div.hello', null, h('h1', null, `أهلًا يا ${first(H.me.name)}`), h('p.under', null, mine && !mine.plain && [nm(kind), '، '], longDay(now))), !glasses && [passNotice(api, 'account'), appNotice(api.demo) || fingerNotice(api, me)], newsList(H.news)];
  const go = r => { if (location.hash.slice(1) === r) redraw(); else location.hash = r; };

  /* ---- courses and files ---- */
  const loose = () => inOrder(H.files.filter(f => !C(f.course_id))), inside = c => H.files.filter(f => f.course_id === c.id);
  const fresh = f => !f.study && Date.now() - new Date(f.created_at) < 10 * DAY;
  const state = f => !pupil ? kindOf(f) : [kindOf(f), isDone(f) ? null : f.study?.pct > 0 ? `وصلت ${Math.round(f.study.pct * 100)}%` : f.study ? `فتحته ${ago(f.study.last_at)}` : null, best(f.study?.quizzes) && `أحسن نتيجة ${best(f.study.quizzes).s} من ${best(f.study.quizzes).n}`].filter(Boolean).join('، ');
  function row(f, where) {
    const done = isDone(f), tick = pupil && h('button.tick', { type: 'button', 'aria-pressed': String(done), 'aria-label': `خلصت ${f.title}`, title: done ? 'خلصته' : 'علّم إنك خلصته', onclick: () => busy(tick, async () => {
      const yes = tick.getAttribute('aria-pressed') !== 'true'; await api.markDone(f.id, yes);
      f.study = { minutes: 0, pct: null, last_at: new Date().toISOString(), quizzes: [], misses: {}, ...f.study, finished: yes }; if (!yes && f.study.pct >= 1) f.study.pct = .99;
      redraw();
    }) }, icon('check'));
    return h('li.part', { cls: done ? 'done' : '' }, h('button.item', { type: 'button', onclick: () => openFile(f) }, sign(f), h('span.grow', null, h('b', null, nm(f.title)), h('small', null, [where, state(f), f.note].filter(Boolean).map((x, i) => [i ? '، ' : '', nm(x)]))), f.staff && tag([icon('lock'), 'للانستراكتورز'], 'lock'), pupil && fresh(f) && tag('جديد', 'good')), tick);
  }
  const progress = c => { const fs = inside(c), n = fs.filter(isDone).length; return { n, of: fs.length, bar: pupil && fs.length > 0 && meter(n, fs.length, `خلصت ${n} من ${fs.length}`) }; };
  const card = c => { const p = progress(c); return courseCard(c, !p.of ? 'لسه مفيش ملفات' : pupil ? p.n === p.of ? 'خلصت الكورس' : `خلصت ${p.n} من ${p.of}` : W.file(p.of), p.bar, c.until && h('small', null, `مفتوح لحد ${longDay(c.until)}`)); };
  let find = '';
  function library() {
    if (H.courses.length === 1 && !loose().length) return course(H.courses[0].id, true);
    const box = h('div'), fill = () => {
      const q = find.trim().toLowerCase();
      if (q) { const l = H.files.filter(f => (f.title + ' ' + (C(f.course_id)?.title || '') + ' ' + (C(f.course_id)?.units.find(u => u.id === f.unit)?.t || '')).toLowerCase().includes(q)); mount(box, l.length ? h('ul.list', null, l.map(f => row(f, C(f.course_id)?.title))) : h('p.empty', null, 'مفيش ملف بالاسم ده.')); return; }
      mount(box, H.courses.length > 0 && h('ul.courses', null, H.courses.map(card)), loose().length > 0 && h('section', null, H.courses.length > 0 && h('h2', null, 'ملفات تانية'), h('ul.list', null, loose().map(f => row(f)))));
    };
    fill();
    return [h('h1', null, 'الكورسات'), !H.files.length && !H.courses.length ? empty(pupil ? 'لسه مفيش كورسات مفتوحة ليك. أول ما الإدارة تفتح كورس هيظهر هنا.' : 'لسه مفيش كورسات لمجموعاتك.') : [H.files.length > 8 && field('دوّر', { type: 'search', sign: 'search', value: find, placeholder: 'اسم الدرس أو الوحدة', oninput: e => { find = e.target.value; fill(); } }), box]];
  }
  const shut = {};
  function course(id, only) {
    const c = C(id); if (!c) return gone();
    const list = units(c, H.files).filter(u => u.files.length), p = progress(c), cur = list.find(u => u.files.some(f => !isDone(f))), next = cur?.files.find(f => !isDone(f));
    return [!only && back('library', 'الكورسات'), h('div.hero', null, tile(c.level), h('div.grow', null, h('h1', null, nm(c.title)), c.about && h('p.under', null, say(c.about)), c.until && h('p.under', null, `مفتوح لحد ${longDay(c.until)}`), pupil && p.of > 0 ? [h('p.under', null, p.n === p.of ? 'خلصت الكورس كله' : `خلصت ${p.n} من ${p.of}`), p.bar] : h('p.under', null, W.file(p.of)))),
      pupil && next && p.n > 0 && h('div.row', null, h('button.btn.pri', { type: 'button', onclick: () => openFile(next) }, 'كمّل: ', nm(next.title))),
      !list.length ? empty('الكورس لسه بيتجهز.') : list.map(u => {
        const n = u.files.filter(isDone).length, key = c.id + u.id, files = h('ul.list', null, u.files.map(f => row(f)));
        if (list.length === 1 && !u.t) return files;
        return h('details.unit', { open: shut[key] ?? (!pupil || list.length < 4 || u === cur || (!cur && u === list[0])), ontoggle: e => { shut[key] = e.target.open; } },
          h('summary', null, h('h2', null, nm(u.t || 'الملفات')), h('span.much', { cls: pupil && n === u.files.length ? 'full' : '' }, pupil ? n === u.files.length ? [icon('check'), 'خلصت'] : `${n} من ${u.files.length}` : W.file(u.files.length))), files);
      })];
  }

  /* ---- student ---- */
  function studentHome() {
    const next = coming(), last = H.files.filter(f => f.study && f.study.last_at && !isDone(f) && f.kind === 'html').sort((a, b) => b.study.last_at.localeCompare(a.study.last_at))[0], news = H.files.filter(f => fresh(f)).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 4);
    const marks = H.groups.flatMap(g => g.sessions).sort((a, b) => a.day.localeCompare(b.day));
    return [hello(),
      H.balance > 0 && h('div.notice', null, icon('wallet'), h('p.grow', null, `باقي ${money(+H.balance)} من حساب الكورس.`)),
      !H.show.lessons ? null : !H.groups.length ? h('p.empty', null, 'لسه متحطتش في مجموعة. أول ما الإدارة تضيفك هتلاقي مواعيدك هنا.') :
        next.length ? next.slice(0, 3).map(([g, l], i) => h('section.next', { cls: i ? 'more' : '' }, tile(g.level), h('div.grow', null, h('h2', null, `${dayWord(l.day)} ${clock(l.t)}`), h('p', null, nm(g.name), g.instructor && `، مع ${g.instructor}`), l.was && h('p', null, `بدل ${longDay(l.was.day)}`)), g.link && link(g.link, i ? 'btn' : 'btn pri', 'ادخل الحصة')))
          : h('section.next', null, tile(H.groups[0].level), h('div.grow', null, h('h2', null, nm(H.groups[0].name)), h('p', null, 'المواعيد لسه متحددتش.')), zoom(H.groups[0])),
      last && h('section', null, h('h2', null, 'كمّل من مكان ما وقفت'), h('button.resume', { type: 'button', onclick: () => openFile(last) }, sign(last), h('span.grow', null, h('b', null, nm(last.title)), h('small', null, [C(last.course_id)?.title, state(last)].filter(Boolean).map((x, i) => [i ? '، ' : '', nm(x)])), last.study.pct > 0 && meter(last.study.pct, 1, 'تقدمك في الدرس')), h('span.btn.pri', null, 'كمّل'))),
      H.courses.length > 0 && h('section', null, h('h2', null, 'كورساتك'), h('ul.courses', null, H.courses.slice(0, 6).map(card))),
      news.length > 0 && h('section', null, h('h2', null, 'نزل جديد'), h('ul.list', null, news.map(f => row(f, C(f.course_id)?.title)))),
      H.show.attendance && marks.length > 0 && h('section', null, h('div.head', null, h('h2', null, 'حضورك'), h('a.btn.sm', { href: '#progress' }, 'التفاصيل')), h('p', null, `حضرت ${marks.filter(m => m.mark !== 'a').length} من ${marks.length}`), strip(marks.slice(-14).map(m => [m.day, m.mark])))];
  }
  function progressPage() {
    const tried = H.files.filter(f => f.study?.quizzes?.length).sort((a, b) => b.study.last_at.localeCompare(a.study.last_at)), wrong = mistakes(H.files.map(f => f.study).filter(Boolean)), time = H.files.reduce((a, f) => a + (f.study?.minutes || 0), 0);
    return [h('h1', null, 'تقدمي'),
      H.courses.length > 0 && h('section', null, h('h2', null, 'الكورسات'), h('ul.courses', null, H.courses.map(card)), time > 0 && h('p.note', null, `ذاكرت على المنصة ${mins(time)}.`)),
      tried.length > 0 && h('div.duo', null, h('section', null, h('h2', null, 'نتايجك'), h('ul.list', null, tried.map(f => { const b = best(f.study.quizzes), z = f.study.quizzes.at(-1); return h('li', null, h('button.item', { type: 'button', onclick: () => openFile(f) }, sign(f), h('span.grow', null, h('b', null, nm(f.title)), h('small', null, `${W.quiz(f.study.quizzes.length)}، آخر نتيجة ${z.s} من ${z.n}`)), h('span.score', null, `${b.s}/${b.n}`))); }))), wrong.length > 0 && h('section.panel', null, h('h2', null, 'محتاج تراجع'), ranked(wrong))),
      H.show.attendance && h('section', null, h('h2', null, 'الحضور'), !H.groups.length ? empty('لسه متحطتش في مجموعة.') : H.groups.map(g => {
        const came = g.sessions.filter(s => s.mark !== 'a').length;
        return h('div.att-group', null, h('div.hero', null, tile(g.level), h('div', null, h('h3', null, nm(g.name)), h('p.under', null, [LANG[g.lang], g.instructor, when(g.slots)].filter(Boolean).join('، ')), zoom(g) && h('p', null, zoom(g)))),
          !g.sessions.length ? h('p.empty', null, 'لسه مفيش حصص متسجلة.') : [h('p', null, `حضرت ${came} من ${g.sessions.length}`), h('ul.list', null, g.sessions.map(s => h('li.file', null, h('span.grow', null, h('b', null, longDay(s.day)), h('small', null, s.topic ? nm(s.topic) : mins(s.minutes))), tag(MARK[s.mark], { p: 'good', l: 'wait', a: 'bad' }[s.mark]))))]);
      }))];
  }

  /* ---- instructor ---- */
  const held = (g, day) => g.sessions.some(s => s.day === day);
  function teacherHome() {
    const today = H.groups.flatMap(g => lessonsOn(g, now, now).map(l => ({ g, ...l }))).sort((a, b) => a.t.localeCompare(b.t));
    const gaps = H.groups.filter(g => g.members.length && g.sessions.length).flatMap(g => lessonsOn(g, dayFrom(-7), dayFrom(-1)).filter(l => !held(g, l.day) && l.day > g.sessions.at(-1).day).map(l => ({ g, ...l }))).sort((a, b) => b.day.localeCompare(a.day));
    const month = H.taught.filter(s => s.day.startsWith(now.slice(0, 7))), next = !today.length && coming()[0];
    return [hello(),
      !H.groups.length ? empty('لسه مفيش مجموعات باسمك. أول ما الإدارة تديك مجموعة هتظهر هنا.') : [
        h('section', null, h('h2', null, today.length ? `${W.session(today.length)} النهارده` : 'مفيش حصص النهارده'),
          today.length > 0 ? h('ul.list', null, today.map(({ g, t }) => h('li.today', null, tile(g.level), h('span.grow', null, h('b', null, nm(g.name)), h('small', null, clock(t))), h('span.row', null, zoom(g),
            held(g, now) ? h('a.tag.good', { href: `#mark/${g.id}/${now}` }, 'الحضور اتسجل') : h('a.btn.pri', { href: `#mark/${g.id}/${now}` }, 'سجّل الحضور')))))
            : next && h('p', null, 'الجاية ', nm(next[0].name), `، ${dayWord(next[1].day)} ${clock(next[1].t)}.`)),
        gaps.length > 0 && h('section', null, h('h2', null, 'حصص ناقصها الحضور'), h('ul.list', null, gaps.map(({ g, day, t }) => h('li', null, h('a.item', { href: `#mark/${g.id}/${day}` }, h('span.grow', null, h('b', null, nm(g.name)), h('small', null, `${longDay(day)} ${clock(t)}`)), icon('next')))))),
        h('section', null, h('h2', null, 'مجموعاتك'), tiles(H.groups, g => W.student(g.members.length)))],
      H.courses.length > 0 && h('section', null, h('h2', null, 'الكورسات'), h('ul.courses', null, H.courses.slice(0, 6).map(card))),
      month.length > 0 && h('p.note', null, `${monthName(now)}: ${W.session(month.length)}، ${mins(month.reduce((a, s) => a + s.minutes, 0))}${H.pay ? `، ${money(+H.pay.month)}` : ''}.`), H.pay && +H.pay.left > 0 && h('p.note', null, `مستحق ليك لحد دلوقتي ${money(+H.pay.left)}.`)];
  }
  const groups = () => [h('h1', null, 'المجموعات'), H.groups.length ? tiles(H.groups, g => [g.academy && !g.academy.plain && `${g.academy.name}، `, when(g.slots)]) : empty('لسه مفيش مجموعات باسمك.')];
  function group(id) {
    const g = G(id); if (!g || pupil) return gone();
    const wrong = mistakes(H.study.filter(s => g.members.some(m => m.id === s.person_id)));
    return [back('groups', 'المجموعات'), h('div.hero', null, tile(g.level), h('div', null, h('h1', null, nm(g.name)), h('p.under', null, `${LANG[g.lang]}، ${when(g.slots)}`), g.note && h('p.under', null, say(g.note)))),
      h('div.row', null, h('a.btn.pri', { href: `#mark/${id}/${now}` }, 'سجّل الحضور'), zoom(g)),
      h('div.duo', null,
        h('section', null, h('h2', null, W.student(g.members.length)), !g.members.length ? h('p.empty', null, 'المجموعة لسه فاضية. الإدارة هي اللي بتضيف الطلبة.') : h('ul.list', null, g.members.map(p => {
          const r = rate(g.sessions, p.id), st = H.study.filter(s => s.person_id === p.id), m = st.reduce((a, s) => a + s.minutes, 0), b = best(st.flatMap(s => s.quizzes || []));
          return h('li.file', null, avatar(p.name), h('span.grow', null, h('b', null, p.name), h('small', null, [r.all ? `الحضور ${r.came} من ${r.all}` : 'لسه من غير حضور', H.show.results && (m ? `مذاكرة ${mins(m)}` : st.length ? 'بدأ مذاكرة' : 'لسه من غير مذاكرة')].filter(Boolean).join('، '))), p.phone && link(wa(p.phone, `أهلًا يا ${first(p.name)}، `), 'icon', h('span.vh', null, `واتساب ${p.name}`), icon('chat')), b && h('span.score', { title: 'أحسن نتيجة' }, `${b.s}/${b.n}`));
        }))),
        h('div', null, h('section', null, h('h2', null, 'الحصص'), !g.sessions.length ? h('p.empty', null, 'لسه مفيش حصص متسجلة.') : h('ul.list', null, g.sessions.slice(0, 20).map(s => { const v = Object.values(s.att); return h('li', null, h('a.item', { href: `#mark/${id}/${s.day}` }, h('span.grow', null, h('b', null, longDay(s.day)), h('small', null, s.topic ? nm(s.topic) : 'من غير عنوان')), h('span', null, `${v.filter(x => x !== 'a').length} من ${v.length}`), icon('next'))); }))),
          wrong.length > 0 && h('section.panel', null, h('h2', null, 'أكتر الأخطاء'), ranked(wrong))))];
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
    h('section.panel', null, h('div.whois', null, avatar(H.me.name, 'big'), h('div', null, h('h2', null, H.me.name), h('p.under', null, nm(kind))), mine?.slug !== 'gn' && crest(mine)), kv([H.me.level && [pupil ? 'المستوى' : 'بتدرّس', H.me.level], H.groups.length > 0 && ['المجموعات', H.groups.map(g => g.name).join('، ')], H.balance != null && ['الحساب', +H.balance > 0 ? `باقي ${money(+H.balance)}` : 'خالص'], H.pay && ['مستحق ليك', money(+H.pay.left)]]), h('p.note', null, 'لو فيه حاجة غلط، كلم الإدارة تعدلها.'), !glasses && h('div.row', null, button('', [icon('out'), 'خروج'], out))),
    !glasses && h('div', null, bellPanel(api), fingerPanel(api, me), h('section.panel', null, h('h2', null, 'غيّر الباسورد'), passwordForm(api)), appPanel(api.demo)))];
  const cal = !pupil && calendar({ api, me, redraw, go, can: { mark: !glasses }, data: () => ({ events: H.events, groups: H.groups, academies: [...new Map(H.groups.filter(g => g.academy).map(g => [g.academy.id, g.academy])).values()] }) });

  const PAGES = pupil ? { '': studentHome, calendar: studentHome, library, files: library, course, progress: progressPage, attendance: progressPage, account } : { '': teacherHome, calendar: cal.page, groups, group, mark, library, files: library, course, account };
  const UNDER = { group: 'groups', mark: 'groups', course: 'library', files: 'library', attendance: 'progress', ...(pupil ? { calendar: '' } : {}) };      // the icon's own menu offers the calendar to everybody; a student's is on the first page
  return {
    me: 'account', academy: mine, push: () => H.push,
    nav: () => pupil ? [{ r: '', t: 'الرئيسية', i: 'home' }, { r: 'library', t: 'الكورسات', i: 'book' }, { r: 'progress', t: 'تقدمي', i: 'chart' }, { r: 'account', t: 'حسابي', i: 'user' }]
      : [{ r: '', t: 'الرئيسية', i: 'home' }, { r: 'calendar', t: 'التقويم', i: 'calendar' }, { r: 'groups', t: 'المجموعات', i: 'wall' }, { r: 'library', t: 'الكورسات', i: 'book' }, { r: 'account', t: 'حسابي', i: 'user' }],
    page(route) { const [p, ...a] = route.split('/'); return { tab: UNDER[p] ?? p, body: (Object.hasOwn(PAGES, p) ? PAGES[p] : gone)(...a) }; },
    reload: load, file: id => H.files.find(f => f.id === id), place: f => C(f.course_id) ? 'course/' + f.course_id : 'library',
  };
}
