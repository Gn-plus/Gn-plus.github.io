/* What instructors and students see. All of it comes from home() in the database,
   which only ever returns their own groups, courses and files. */
import { h, draw, sheet, mount, button, field, kv, tag, icon, nm, say, first, W, mins, money, iso, dayFrom, DAY, longDay, shortDay, monthName, ago, limit, empty, link, wa, avatar, busy, pick, toast, count, copy } from './ui.js';
import { appNotice, appPanel } from './phone.js';
import { calendar } from './calendar.js';
import { bellPanel } from './remind.js';
import { fingerNotice, fingerPanel } from './finger.js';
import { codeTag, DAYS, LANG, tile, tiles, when, clock, lessonsOn, nextLesson, dayWord, MARK, rate, strip, attendance, best, mistakes, ranked, zoom, passwordForm, passNotice, sign, kindOf, units, locked, isDone, byLevel, courseCard, inOrder, crest, newsList, untilText, weekHouses } from './shared.js';
import { cover } from './covers.js';
import { painting, hello, houses } from './street.js';
import { weekOf, shift, dow, num } from './agenda.js';
import { trainer, has, wordCard } from './words.js';
import { canHear } from './spreek.js';
import { calendarLine, calendarPanel } from './ical.js';
import { shelved, arrange } from './shelf.js';
import { signs, byNeed, followRow } from './follow.js';
import { chosen, choose } from './theme.js';
import { cheer } from './cheer.js';
import { newNotice } from './fresh.js';
import { pupil as readPupil, group as readGroup, journey, mine as toMe, nudge, csv as readCsv, STATE } from './insight.js';
import { medals, fresh as freshMedals, seen as seenMedals, goal, setGoal, GOALS } from './badges.js';

/* how the platform looks on this phone */
export const lookPanel = () => h('section.panel', null, h('h2', null, 'شكل المنصة'), h('p', null, 'النهاري فاتح، والليلي أهدى للعين في الضلمة. «تلقائي» بيمشي مع موبايلك.'), h('div.row', null, (() => { const p = pick('', [['auto', 'تلقائي'], ['day', 'نهاري'], ['night', 'ليلي']], chosen(), choose); p.setAttribute('aria-label', 'شكل المنصة'); return p; })()));

/* glasses: the office is looking through this person's eyes, so there is nothing to press */
export async function desk({ api, me, openFile, out, redraw, glasses }) {
  let H;
  const load = async still => { const x = await limit(api.home(), 40000); if (still && !still()) return false; H = x; H.courses ||= []; H.news ||= []; H.events ||= []; H.days ||= []; H.show ||= { lessons: true, attendance: true, results: true }; H.courses.sort(byLevel); if (H.me.kind === 'student' && H.me.code == null) H.me.code = await api.myCode().catch(() => null); return true; };
  await load();
  const pupil = H.me.kind === 'student', G = id => H.groups.find(g => g.id === id), C = id => H.courses.find(c => c.id === id), now = iso();
  const back = (r, t) => h('a.back', { href: '#' + r }, icon('back'), t);
  const gone = () => [h('h1', null, 'مش موجود'), h('p', null, 'ممكن يكون اتقفل أو اتمسح.'), h('a.btn.pri', { href: '#' }, 'الرئيسية')];
  const coming = () => H.groups.map(g => [g, nextLesson(g)]).filter(x => x[1]).sort((a, b) => (a[1].day + a[1].t).localeCompare(b[1].day + b[1].t));
  const mine = H.me.academy, kind = !pupil ? 'انستراكتور' : !mine || mine.plain ? 'طالب' : `طالب ${mine.name}`;
  const langs = () => [...new Set([...H.groups.map(g => g.lang), ...H.courses.map(c => c.lang)])].filter(l => l === 'nl' || l === 'de').sort().reverse();                                    // Dutch first: it is what most come for
  const notices = () => [!glasses && [passNotice(api, 'account'), newNotice(api, H.me.kind) || appNotice(api.demo) || fingerNotice(api, me)], newsList(H.news)];
  const go = r => { if (location.hash.slice(1) === r) redraw(); else location.hash = r; };

  /* ---- courses and files ---- */
  const loose = () => inOrder(H.files.filter(f => !C(f.course_id))), inside = c => H.files.filter(f => f.course_id === c.id);
  const fresh = f => !f.study && Date.now() - new Date(f.created_at) < 10 * DAY;
  const state = f => !pupil ? kindOf(f) : [kindOf(f), isDone(f) ? null : f.study?.pct > 0 ? `وصلت ${Math.round(f.study.pct * 100)}%` : f.study ? `فتحته ${ago(f.study.last_at)}` : null, best(f.study?.quizzes) && `أحسن نتيجة ${best(f.study.quizzes).s} من ${best(f.study.quizzes).n}`].filter(Boolean).join('، ');
  function row(f, where) {
    const done = isDone(f), tick = pupil && h('button.tick', { type: 'button', 'aria-pressed': String(done), 'aria-label': `خلصت ${f.title}`, title: done ? 'خلصته' : 'علّم إنك خلصته', onclick: () => busy(tick, async () => {
      const yes = tick.getAttribute('aria-pressed') !== 'true'; await api.markDone(f.id, yes);
      f.study = { minutes: 0, pct: null, last_at: new Date().toISOString(), quizzes: [], misses: {}, ...f.study, finished: yes }; if (!yes && f.study.pct >= 1) f.study.pct = .99;
      if (yes) { const c = C(f.course_id), all = c && inside(c), over = all?.length > 1 && all.every(isDone); cheer(tick, over ? 44 : 14); if (over) toast(`خلصت «${c.title}» كله. برافو!`); }
      redraw();
    }) }, icon('check'));
    return h('li.part', { cls: done ? 'done' : '' }, h('button.item', { type: 'button', onclick: () => openFile(f) }, sign(f), h('span.grow', null, h('b', null, nm(f.title)), h('small', null, [where, state(f), f.note].filter(Boolean).map((x, i) => [i ? '، ' : '', nm(x)]))), f.staff && tag([icon('lock'), 'للانستراكتورز'], 'lock'), pupil && fresh(f) && tag('جديد', 'good')), tick);
  }
  /* how far a file is, for the light in its house */
  const far = f => isDone(f) ? 1 : f.study?.pct > 0 ? Math.max(.15, +f.study.pct) : f.study ? .15 : 0;
  const progress = c => { const fs = inside(c), n = fs.filter(isDone).length; return { n, of: fs.length, bar: pupil && fs.length > 0 && houses(fs.reduce((a, f) => a + far(f), 0), fs.length, `خلصت ${n} من ${fs.length}`) }; };
  const card = c => {
    const p = progress(c), el = courseCard(c, !p.of ? 'لسه مفيش ملفات' : pupil ? p.n === p.of ? 'خلصت الكورس' : `خلصت ${p.n} من ${p.of}` : W.file(p.of), p.bar, c.until && h('small', null, `مفتوح لحد ${longDay(c.until)}`));
    const cov = el.querySelector('.cov');                                                     // on the cover: how far, like the big course platforms
    if (pupil && cov && p.n > 0) cov.append(h('span.cov-tag', { cls: p.n === p.of ? 'done' : '', 'aria-hidden': 'true' }, p.n === p.of ? [icon('check'), 'خلصته'] : `${Math.round(p.n / p.of * 100)}%`));
    return el;
  };
  let find = '';
  function library() {
    if (H.courses.length === 1 && !loose().length) return course(H.courses[0].id, true);
    const box = h('div'), fill = () => {
      const q = find.trim().toLowerCase();
      if (q) { const l = H.files.filter(f => (f.title + ' ' + (C(f.course_id)?.title || '') + ' ' + (C(f.course_id)?.units.find(u => u.id === f.unit)?.t || '')).toLowerCase().includes(q)); mount(box, l.length ? h('ul.list', null, l.map(f => row(f, C(f.course_id)?.title))) : h('p.empty', null, 'مفيش ملف بالاسم ده.')); return; }
      mount(box, H.courses.length > 0 && (glasses ? h('ul.courses', null, H.courses.map(card)) : shelved(H.me.id, H.courses, card, redraw)), loose().length > 0 && h('section', null, H.courses.length > 0 && h('h2', null, 'ملفات تانية'), h('ul.list', null, loose().map(f => row(f)))));
    };
    fill();
    return [h('h1', null, 'الكورسات'), !H.files.length && !H.courses.length ? empty(pupil ? 'لسه مفيش كورسات مفتوحة ليك. أول ما الإدارة تفتح كورس هيظهر هنا.' : 'لسه مفيش كورسات لمجموعاتك.') : [H.files.length > 8 && field('دوّر', { type: 'search', sign: 'search', value: find, placeholder: 'اسم الدرس أو الوحدة', oninput: e => { find = e.target.value; fill(); } }), box]];
  }
  const shut = {};
  function course(id, only) {
    const c = C(id); if (!c) return gone();
    const every = units(c, H.files), later = pupil ? every.filter(locked) : [], list = every.filter(u => u.files.length && !later.includes(u)), p = progress(c), cur = list.find(u => u.files.some(f => !isDone(f))), next = cur?.files.find(f => !isDone(f));
    return [!only && back('library', 'الكورسات'), h('div.hero', { cls: document.documentElement.dataset.look ? 'chero' : '' }, document.documentElement.dataset.look ? h('span.cov', null, cover(c, { tag: false })) : tile(c.level), h('div.grow', null, h('h1', null, nm(c.title)), c.about && h('p.under', null, say(c.about)), c.until && h('p.under', null, `مفتوح لحد ${longDay(c.until)}`), pupil && p.of > 0 ? [h('p.under', null, p.n === p.of ? 'خلصت الكورس كله' : `خلصت ${p.n} من ${p.of}`), p.bar] : h('p.under', null, W.file(p.of)))),
      pupil && next && h('div.row', null, h('button.btn.pri', { type: 'button', onclick: () => openFile(next) }, p.n || next.study ? 'كمّل: ' : 'ابدأ: ', nm(next.title))),
      !list.length && !later.length ? empty('الكورس لسه بيتجهز.') : list.map(u => {
        const n = u.files.filter(isDone).length, key = c.id + u.id, files = h('ul.list', null, u.files.map(f => row(f)));
        if (list.length === 1 && !u.t) return h('section', null, files);
        return h('details.unit', { open: shut[key] ?? (!pupil || list.length < 4 || u === cur || (!cur && u === list[0])), ontoggle: e => { shut[key] = e.target.open; } },
          h('summary', null, h('h2', null, nm(u.t || 'الملفات')), h('span.much', { cls: pupil && n === u.files.length ? 'full' : '' }, pupil ? n === u.files.length ? [icon('check'), 'خلصت'] : `${n} من ${u.files.length}` : W.file(u.files.length))), files);
      }), later.length > 0 && h('section', null, h('h2', null, 'جاي بعد كده'), h('ul.list', null, later.map(u => h('li', null, h('div.item', null, icon('lock'), h('span.grow', null, h('b', null, nm(u.t)), h('small', null, `هتفتح ${longDay(u.on)}`)))))))];
  }

  /* ---- student: a day counts when there was study, or a lesson that was attended ---- */
  function lit() {
    const m = new Map(), at = d => m.get(d) || m.set(d, { min: 0, came: 0 }).get(d);
    for (const d of H.days) if (d.minutes > 0) at(d.day).min += d.minutes;
    if (H.show.attendance) for (const g of H.groups) for (const s of g.sessions) if (s.mark !== 'a') at(s.day).came++;
    return m;
  }
  const light = x => !x ? 0 : x.came ? 1 : Math.min(1, .3 + x.min / 30);                        // some twenty minutes light a whole house
  const inRow = m => { let n = 0; for (let d = m.has(now) ? 0 : 1; m.has(dayFrom(-d)); d++) n++; return n; };
  const saying = x => [x.min > 0 && `مذاكرة ${mins(x.min)}`, x.came > 0 && 'حضور الحصة'].filter(Boolean).join('، ');
  function street() {
    const m = lit(), first7 = shift(now, -6), n = inRow(m), today = m.has(now);
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = shift(first7, i), x = m.get(d), l = d === now && H.show.lessons && H.groups.flatMap(g => lessonsOn(g, d, d)).sort((a, b) => a.t.localeCompare(b.t))[0];
      return { t: weekHouses[dow(d)], name: longDay(d), lit: light(x), now: d === now, sub: x?.min ? `${x.min} د` : x ? 'حصة' : l ? clock(l.t) : '', tell: [x && saying(x), l && !x?.came && `حصة ${clock(l.t)}`].filter(Boolean).join('، ') || (d === now ? 'البيت لسه مطفي، أي درس ينوّره' : 'مفيش مذاكرة') };
    }), on = days.filter(d => d.lit).length, all = Array.from({ length: 7 }, (_, i) => m.get(shift(first7, i))?.min || 0).reduce((a, b) => a + b, 0);
    return painting({ days, label: 'آخر 7 أيام', line: on ? ['آخر 7 أيام: ', h('b', null, `${W.day(on)} مذاكرة`), all > 0 && `، ${mins(all)}`, '.'] : 'كل يوم بتذاكر فيه، بيت بينوّر.',
      say: [h('h1', null, `أهلًا يا ${first(H.me.name)}`), h('p.under', null, mine && !mine.plain && [h('span', null, nm(kind), '،'), ' '], h('span', null, longDay(now))), hello(langs().length ? langs() : ['nl']),
        n > 1 ? h('p.lof', null, h('span.vlam', null, n), today ? 'أيام ورا بعض. كمّل كده!' : 'أيام ورا بعض. ذاكر النهارده عشان يكملوا.') : null] });
  }
  const ticket = ([g, l], i) => { const u = untilText(l); return h('section.next', { cls: `${i ? 'more' : ''} ${u.live ? 'live' : ''}` }, h('div.stub', null, h('span', null, l.day === now || l.day === dayFrom(1) ? dayWord(l.day) : DAYS[dow(l.day)]), h('b', null, clock(l.t)), !i && u.t && h('em', null, u.t)),
    h('div.what', null, h('div.grow', null, h('h2', null, nm(g.name)), h('p', null, [g.instructor && `مع ${g.instructor}`, l.day > dayFrom(1) && shortDay(l.day), l.was && `بدل ${longDay(l.was.day)}`].filter(Boolean).join('، '))), g.link && link(g.link, i ? 'btn' : 'btn pri', icon('video'), 'ادخل الحصة'))); };
  const words = pupil && trainer({ who: H.me.id, redraw, langs: () => spoken(), practised: async n => { if (glasses) return; const d = H.days.find(x => x.day === now); try { await api.practise(n); if (d) d.minutes += n; else H.days.push({ day: now, minutes: n }); } catch (e) { console.warn(e); } } });
  /* the languages somebody learns here, each with the level of the group, the course or the person */
  function spoken() { return langs().filter(has).map(lang => ({ lang, level: H.groups.find(g => g.lang === lang)?.level || H.me.level || H.courses.find(c => c.lang === lang)?.level || 'A1' })); }

  /* ---- student: medals and the goal of the week, worked out on this phone ---- */
  const studied = () => Math.max(H.files.reduce((a, f) => a + (f.study?.minutes || 0), 0), H.days.reduce((a, d) => a + d.minutes, 0));
  const myMedals = () => { const files = H.files.filter(f => C(f.course_id)); return medals({ studyDays: [...lit().keys()], minutes: studied(), done: files.filter(isDone).length, quizzes: H.files.flatMap(f => f.study?.quizzes || []),
    marks: H.show.attendance ? H.groups.flatMap(g => g.sessions.map(s => s.mark)) : [], coursesDone: H.courses.filter(c => { const p = progress(c); return p.of > 0 && p.n === p.of; }).length }); };
  const medal = b => h('span.medal', { cls: `m-${b.tone} ${b.got ? 'got' : ''}`, 'aria-hidden': 'true' }, icon(b.ic));
  const medalWall = list => { const got = list.filter(b => b.got); return h('section.panel.medals-p', null, h('div.head', null, h('h2', null, 'أوسمتك'), h('span.much', null, `${got.length} من ${list.length}`)),
    h('ul.medals', null, [...got, ...list.filter(b => !b.got)].map(b => h('li', { cls: b.got ? 'got' : '', 'aria-label': `${b.t}: ${b.got ? 'كسبته' : `${b.how}، وصلت ${b.have} من ${b.need}`}` }, medal(b), h('b', null, b.t),
      b.got ? h('small', null, 'كسبته') : [h('small', null, b.how), h('span.mbar', { 'aria-hidden': 'true' }, h('i', { cls: 'w' + Math.round(b.have / b.need * 10) }))])))); };
  function newMedals() {
    if (glasses) return null; const list = myMedals(), nu = freshMedals(H.me.id, list); if (!nu.length) return null;
    const box = h('section.win', { role: 'status' }, h('div.win-m', null, nu.slice(0, 3).map(medal)), h('div.grow', null, h('h2', null, nu.length > 1 ? `${nu.length} أوسمة جديدة!` : 'وسام جديد!'), h('p', null, nu.map(b => b.t).join('، '))),
      h('a.btn.pri.sm', { href: '#progress' }, 'شوف أوسمتك'), button('icon', icon('x'), () => { seenMedals(H.me.id, list); box.remove(); }, { 'aria-label': 'تمام' }));
    return box;
  }
  /* one or two things to do today, read from the student's own numbers */
  function forMe(marks) {
    const r = readPupil({ days: H.days, study: H.files.map(f => f.study).filter(Boolean), marks: marks.map(m => m.mark), today: now }), l = toMe(r);
    return l.length > 0 && h('section.panel.for-me', null, h('h2', null, 'نصيحة ليك'), h('ul.tips', null, l.map(([i, t]) => h('li', null, icon(i), h('span', null, t)))));
  }
  function weekGoal() {
    const from = weekOf(now), done = H.days.filter(d => d.day >= from && d.day <= now).reduce((a, d) => a + d.minutes, 0), want = goal(H.me.id), part = Math.min(1, done / want), R = 50, C2 = 2 * Math.PI * R;
    const ring = draw(`<svg class="ring" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="${R}" class="ring-bg"/><circle cx="60" cy="60" r="${R}" class="ring-on" stroke-dasharray="${(C2 * part).toFixed(1)} ${C2.toFixed(1)}" transform="rotate(-90 60 60)"/></svg>`);
    const left = want - done, days = 7 - ((dow(now) + 1) % 7);
    return h('section.panel.goal', null, h('div.head', null, h('h2', null, 'هدف الأسبوع'), h('span.much', { cls: part >= 1 ? 'full' : '' }, part >= 1 ? [icon('check'), 'حققته'] : `${Math.round(part * 100)}%`)),
      h('div.goal-in', null, h('div.ring-box', null, ring, h('div.ring-t', null, h('b', null, done), h('small', null, `من ${want} د`))),
        h('p.grow', null, part >= 1 ? 'حققت هدفك الأسبوع ده. كمّل عشان تكسب أوسمة الأيام ورا بعض.' : done === 0 ? `ابدأ النهارده. ${mins(Math.ceil(want / days))} في اليوم يوصّلوك لهدفك.` : `فاضلك ${mins(left)}، يعني حوالي ${mins(Math.ceil(left / days))} في اليوم لحد آخر الأسبوع.`)),
      !glasses && h('div.goal-pick', null, h('small', null, 'هدفك في الأسبوع'), pick('', GOALS.map(v => [v, { 60: 'ساعة', 120: 'ساعتين' }[v] || `${v / 60} ساعات`]), want, v => { setGoal(H.me.id, +v); redraw(); })));
  }
  function studentHome() {
    const next = coming(), last = H.files.filter(f => f.study && f.study.last_at && !isDone(f) && f.kind === 'html').sort((a, b) => b.study.last_at.localeCompare(a.study.last_at))[0], news = H.files.filter(f => fresh(f)).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 4);
    const marks = H.groups.flatMap(g => g.sessions).sort((a, b) => a.day.localeCompare(b.day)), learns = spoken().length > 0;
    return { hero: street(), body: [notices(), newMedals(),
      H.balance > 0 && h('div.notice', null, icon('wallet'), h('p.grow', null, `باقي ${money(+H.balance)} من حساب الكورس.`)),
      h('div.sides', null, h('div', null,
        !H.show.lessons ? null : !H.groups.length ? h('p.empty', null, 'لسه متحطتش في مجموعة. أول ما الإدارة تضيفك هتلاقي مواعيدك هنا.') :
          next.length ? [next.slice(0, 3).map(ticket), !glasses && calendarLine(H.me.id, H.groups, redraw)] : h('section.next.more', null, h('div.stub', null, h('b', null, H.groups[0].level)), h('div.what', null, h('div.grow', null, h('h2', null, nm(H.groups[0].name)), h('p', null, 'المواعيد لسه متحددتش.')), zoom(H.groups[0]))),
        last && h('section', null, h('h2', null, 'كمّل من مكان ما وقفت'), h('button.resume', { type: 'button', onclick: () => openFile(last) }, document.documentElement.dataset.look && C(last.course_id) ? h('span.cov', null, cover(C(last.course_id))) : sign(last), h('span.grow', null, h('b', null, nm(last.title)), h('small', null, [C(last.course_id)?.title, state(last)].filter(Boolean).map((x, i) => [i ? '، ' : '', nm(x)])), last.study.pct > 0 && houses(last.study.pct * 8, 8, `تقدمك في الدرس ${Math.round(last.study.pct * 100)}%`)), h('span.btn.pri', null, 'كمّل'))),
        H.courses.length > 0 && h('section', null, h('h2', null, 'كورساتك'), h('ul.courses', null, (glasses ? H.courses : arrange(H.me.id, H.courses).shown).slice(0, 6).map(card))),
        news.length > 0 && h('section', null, h('h2', null, 'نزل جديد'), h('ul.list', null, news.map(f => row(f, C(f.course_id)?.title))))),
      h('div', null, weekGoal(), forMe(marks), learns && h('section', null, h('h2', null, 'كلمة اليوم'), wordCard(words.today(), !glasses && [h('a.btn.pri.sm', { href: '#words' }, 'اختبر نفسك'), canHear && h('a.btn.sm', { href: '#words/speak' }, icon('mic'), 'اتكلم')])),
        H.show.attendance && marks.length > 0 && h('section.panel', null, h('div.head', null, h('h2', null, 'حضورك'), h('a.btn.sm', { href: '#progress' }, 'التفاصيل')), h('p', null, `حضرت ${marks.filter(m => m.mark !== 'a').length} من ${marks.length}`), strip(marks.slice(-14).map(m => [m.day, m.mark])))))] };
  }
  /* five weeks as a wall: a day with study gets a painted tile */
  function wall(m) {
    const from = shift(weekOf(now), -28), read = h('p.read', { 'aria-live': 'polite' }), rest = 'كل بلاطة يوم. دوس على أي واحدة.'; mount(read, rest);
    return h('div.muur', null, read, h('div.muur-h', { 'aria-hidden': 'true' }, [6, 0, 1, 2, 3, 4, 5].map(d => h('span', null, weekHouses[d]))), h('div.muur-in', { role: 'group', 'aria-label': 'آخر 5 أسابيع' }, Array.from({ length: 35 }, (_, i) => {
      const d = shift(from, i), x = m.get(d), v = !x ? 0 : x.came || x.min >= 25 ? 3 : x.min >= 10 ? 2 : 1; if (d > now) return h('span.md0');
      return h('button', { type: 'button', cls: `v${v} ${d === now ? 'now' : ''}`, 'aria-label': `${longDay(d)}: ${x ? saying(x) : 'مفيش مذاكرة'}`, onclick: () => mount(read, longDay(d), ': ', h('b', null, x ? saying(x) : 'مفيش مذاكرة')) }, +d.slice(8));
    })), h('p.muur-l', { 'aria-hidden': 'true' }, 'أقل', [0, 1, 2, 3].map(v => h('i', { cls: 'v' + v })), 'أكتر'));
  }
  /* each mistake with the lesson where it happened most, one tap away */
  function redo(wrong) {
    const top = wrong[0][1];
    return h('ol.bars.redo', null, wrong.map(([k, v]) => {
      const f = H.files.filter(x => x.study?.misses?.[k]).sort((a, b) => b.study.misses[k] - a.study.misses[k])[0];
      return h('li', null, h('span', null, nm(k)), h('i', { vars: { v: v / top }, 'aria-hidden': 'true' }), h('b', null, v),
        f && !glasses && h('button.btn.sm', { type: 'button', title: f.title, 'aria-label': `راجع ${k} في ${f.title}`, onclick: () => openFile(f) }, 'راجعها'));
    }));
  }
  function progressPage() {
    const tried = H.files.filter(f => f.study?.quizzes?.length).sort((a, b) => b.study.last_at.localeCompare(a.study.last_at)), wrong = mistakes(H.files.map(f => f.study).filter(Boolean)), time = Math.max(H.files.reduce((a, f) => a + (f.study?.minutes || 0), 0), H.days.reduce((a, d) => a + d.minutes, 0)), m = lit(), marks = H.groups.flatMap(g => g.sessions), files = H.files.filter(f => C(f.course_id)), done = files.filter(isDone).length;
    const n = [...m.keys()].filter(d => num(now) - num(d) < 30).length, stat = (v, unit, t) => h('div', null, h('b', null, v, unit && h('small', null, ' ' + unit)), h('span', null, t));
    return [h('div.head', null, h('h1', null, 'تقدمي'), !glasses && button('sm', [icon('print'), 'تقريرك'], printReport)),
      h('div.numbers', null, stat(n, null, 'أيام مذاكرة في آخر 30 يوم'), stat(time < 60 ? time : Math.round(time / 6) / 10, time < 60 ? 'دقيقة' : 'ساعة', 'مذاكرة على المنصة'), files.length > 0 && stat(done, `من ${files.length}`, 'دروس خلصتها'), H.show.attendance && marks.length > 0 && stat(Math.round(marks.filter(x => x.mark !== 'a').length / marks.length * 100) + '%', null, 'نسبة حضورك')),
      (() => { const list = myMedals(); if (!glasses) seenMedals(H.me.id, list); return medalWall(list); })(),
      road(),
      h('div.duo', null, h('section.panel', null, h('h2', null, 'أيامك'), wall(m)),
        H.courses.length > 0 && h('section', null, h('h2', null, 'الكورسات'), h('ul.courses.one', null, H.courses.map(card)))),
      (tried.length > 0 || wrong.length > 0) && h('div.duo', null, tried.length > 0 && h('section', null, h('h2', null, 'نتايجك'), h('ul.list', null, tried.map(f => { const b = best(f.study.quizzes), z = f.study.quizzes.at(-1); return h('li', null, h('button.item', { type: 'button', onclick: () => openFile(f) }, sign(f), h('span.grow', null, h('b', null, nm(f.title)), h('small', null, `${W.quiz(f.study.quizzes.length)}، آخر نتيجة ${z.s} من ${z.n}`)), h('span.score', null, `${b.s}/${b.n}`))); }))), wrong.length > 0 && h('section.panel', null, h('h2', null, 'محتاج تراجع'), h('p.under', null, 'أكتر حاجات بتغلط فيها، ودوسة على «راجعها» تفتحلك الدرس اللي غلطت فيه أكتر.'), redo(wrong))),
      H.show.attendance && h('section', null, h('h2', null, 'الحضور'), !H.groups.length ? empty('لسه متحطتش في مجموعة.') : H.groups.map(g => {
        const came = g.sessions.filter(s => s.mark !== 'a').length;
        return h('div.att-group', null, h('div.hero', null, tile(g.level), h('div', null, h('h3', null, nm(g.name)), h('p.under', null, [LANG[g.lang], g.instructor, when(g.slots)].filter(Boolean).join('، ')), zoom(g) && h('p', null, zoom(g)))),
          !g.sessions.length ? h('p.empty', null, 'لسه مفيش حصص متسجلة.') : [h('p', null, `حضرت ${came} من ${g.sessions.length}`), h('ul.list', null, g.sessions.map(s => h('li.file', null, h('span.grow', null, h('b', null, longDay(s.day)), h('small', null, s.topic ? nm(s.topic) : mins(s.minutes))), tag(MARK[s.mark], { p: 'good', l: 'wait', a: 'bad' }[s.mark]))))]);
      }))];
  }

  /* ---- reading a student's numbers (instructor, and the student's own road) ---- */
  const bars = (l, label) => { const top = Math.max(30, ...l.map(d => d.minutes ?? d)); return h('div.bars14', { role: 'img', 'aria-label': label }, l.map(d => h('i', { vars: { v: (d.minutes ?? d) / top }, cls: (d.minutes ?? d) ? '' : 'zero' }))); };
  const stateTag = r => tag(STATE[r.state][0], STATE[r.state][1]);
  function readOf(p, g) {
    const gs = H.groups.filter(x => x.members.some(m => m.id === p.id)), marks = gs.flatMap(x => x.sessions).filter(s => s.att?.[p.id]).sort((a, b) => a.day.localeCompare(b.day)).map(s => s.att[p.id]);
    return readPupil({ days: Array.isArray(H.pdays) ? H.pdays.filter(d => d.person_id === p.id) : null, study: H.study.filter(s => s.person_id === p.id), marks, today: now });
  }
  function readSheet(p, r) {
    const sc = r.early != null && r.late != null ? `${Math.round(r.early * 100)}% ← ${Math.round(r.late * 100)}%` : r.score != null ? `${Math.round(r.score * 100)}%` : 'لسه';
    sheet(p.name, h('div.read-head', null, avatar(p.name), h('div.grow', null, stateTag(r), r.warn.length > 0 && h('p.under', null, r.warn.join('، ')), r.good.length > 0 && h('p.under.read-good', null, r.good.join('، ')))),
      r.daily && [h('h3', null, 'مذاكرته آخر 14 يوم'), bars(r.daily, 'مذاكرة آخر 14 يوم'), h('p.bars-l', null, h('span', null, 'النهارده'), h('span', null, 'من أسبوعين'))],
      kv([r.week != null && ['آخر 7 أيام', `${r.week ? mins(r.week) : 'مذاكرش'}${r.before != null ? `، وقبلها ${r.before ? mins(r.before) : 'مذاكرش'}` : ''}`], r.on7 != null && ['أيام مذاكرة', `${r.on7} من آخر 7`], ['آخر مرة ذاكر', r.idle == null ? 'لسه' : r.idle === 0 ? 'النهارده' : r.idle === 1 ? 'امبارح' : `من ${r.idle} يوم`],
        ['الاختبارات', `${sc}${r.quizzes ? `، ${W.quiz(r.quizzes)}` : ''}`], ['دروس خلصها', String(r.done)], ['مذاكرة على الدروس', r.minutes ? mins(r.minutes) : 'لسه'], r.came != null && ['الحضور', `${Math.round(r.came * 100)}% من ${W.session(r.marks)}`]]),
      r.misses.length > 0 && [h('h3', null, 'أكتر غلطاته'), ranked(r.misses)],
      r.tips.length > 0 && [h('h3', null, 'نصايح'), h('ul.tips', null, r.tips.map(t => h('li', null, icon('follow'), h('span', null, t))))],
      (() => { const m = nudge(r, first(p.name)); return [h('h3', null, 'رسالة جاهزة'), h('p.note.read-msg', null, m), h('div.row', null, p.phone && link(wa(p.phone, m), 'btn pri', icon('chat'), 'ابعتها على واتساب'), button(p.phone ? '' : 'pri', 'انسخ الرسالة', () => copy(m, 'الرسالة اتنسخت')))]; })());
  }
  let on = '', only = '';
  function insights() {
    if (!H.show.results) return [h('h1', null, 'تحليل الطلبة'), empty('الإدارة قافلة نتايج الطلبة عندك، فمش هتظهر هنا.')];
    const gs = H.groups.filter(g => g.members.length), chosen = gs.find(g => g.id === on);
    const people = [...new Map((chosen ? [chosen] : gs).flatMap(g => g.members.map(p => [p.id, { p, g }]))).values()];
    const rows = people.map(x => ({ ...x, r: readOf(x.p, x.g) })).sort((a, b) => ['risk', 'watch', 'good'].indexOf(a.r.state) - ['risk', 'watch', 'good'].indexOf(b.r.state) || a.p.name.localeCompare(b.p.name, 'ar'));
    const gr = readGroup(rows);
    const save = () => { const a = h('a', { href: URL.createObjectURL(new Blob([readCsv(rows)], { type: 'text/csv;charset=utf-8' })), download: `GN-Plus-analysis-${chosen ? 'group' : 'all'}-${now}.csv` }); document.body.append(a); a.click(); a.remove(); toast('الملف نزل. افتحه بـ Excel أو Google Sheets.'); };
    return [h('div.head', null, h('h1', null, 'تحليل الطلبة'), rows.length > 0 && !glasses && button('sm', [icon('save'), 'نزّل Excel'], save)), h('p.under', null, 'كل طالب في مجموعاتك: ماشي إزاي، وإيه اللي اتغير، وتعمل معاه إيه.'),
      gs.length > 1 && h('div.row', null, pick('', [['', 'كل المجموعات'], ...gs.map(g => [g.id, nm(g.name)])], on, v => { on = v; redraw(); })),
      !rows.length ? empty('لسه مفيش طلبة في مجموعاتك.') : [
        h('div.numbers.read-pick', { role: 'group', 'aria-label': 'اعرض بس' }, [['good', gr.good, 'ماشيين تمام'], ['watch', gr.watch, 'محتاجين متابعة'], ['risk', gr.risk, 'محتاجين مساعدة']].map(([k, n, t]) => h('button', { type: 'button', cls: `st-${k}`, 'aria-pressed': String(only === k), onclick: () => { only = only === k ? '' : k; redraw(); } }, h('b', null, n), h('span', null, t)))),
        only && h('p.under', null, `معروض ${STATE[only][0] === 'ماشي تمام' ? 'اللي ماشيين تمام' : STATE[only][0] === 'محتاج متابعة' ? 'اللي محتاجين متابعة' : 'اللي محتاجين مساعدة'} بس. `, button('sm', 'اعرض الكل', () => { only = ''; redraw(); })),
        (gr.tips.length > 0 || gr.shared.length > 0) && h('section.panel.read-group', null, h('h2', null, 'نصايح للمجموعة'), gr.tips.length > 0 && h('ul.tips', null, gr.tips.map(t => h('li', null, icon('follow'), h('span', null, t)))),
          gr.shared.length > 0 && h('div.chips', null, gr.shared.map(m => h('span.chip', null, nm(m.k), h('small', null, ` ${m.who} طلبة`))))),
        h('ul.reads', null, rows.filter(x => !only || x.r.state === only).map(({ p, r }) => h('li', null, h('button.read', { type: 'button', onclick: () => readSheet(p, r) }, avatar(p.name),
          h('span.grow', null, h('span.read-t', null, h('b', null, p.name), stateTag(r)),
            h('small', null, [r.week != null ? (r.week ? `آخر 7 أيام ${mins(r.week)}` : 'مذاكرش آخر 7 أيام') : r.minutes ? `ذاكر ${mins(r.minutes)}` : 'لسه مذاكرش', r.score != null && `اختبارات ${Math.round(r.score * 100)}%`, r.came != null && `حضور ${Math.round(r.came * 100)}%`].filter(Boolean).join('، ')),
            r.misses.length > 0 && h('small.read-miss', null, 'بيغلط في: ', r.misses.map(m => m[0]).join('، ')),
            r.tips[0] && h('span.read-tip', null, r.tips[0])),
          r.daily && bars(r.daily.slice(-7), 'مذاكرة آخر 7 أيام'), icon('next')))))]];
  }
  /* the student's own road: where they were, where they are, where this pace leads */
  const myJourney = () => journey({ days: H.days, quizzes: H.files.flatMap(f => f.study?.quizzes || []), finished: H.files.filter(f => C(f.course_id) && isDone(f)).map(f => f.study?.last_at).filter(Boolean), courses: H.courses.map(c => { const p = progress(c); return { id: c.id, title: c.title, total: p.of, done: p.n }; }), today: now });
  /* a one-page report the student can print or save as PDF, for themselves or their family */
  function reportView() {
    const marks = H.groups.flatMap(g => g.sessions).sort((a, b) => a.day.localeCompare(b.day)).map(m => m.mark), r = readPupil({ days: H.days, study: H.files.map(f => f.study).filter(Boolean), marks, today: now }), j = myJourney();
    const d30 = H.days.filter(d => d.minutes > 0 && num(now) - num(d.day) < 30), files = H.files.filter(f => C(f.course_id)), got = myMedals().filter(b => b.got).length;
    const cell = (t, v) => h('div', null, h('b', null, v), h('span', null, t));
    return h('article.report', null,
      h('header', null, h('div', null, h('p.rep-brand', { dir: 'ltr' }, 'GN+'), h('h1', null, 'تقرير مذاكرة'), h('p', null, H.me.name, H.me.code ? ` · كود ${H.me.code}` : '')), h('p.rep-date', null, longDay(now))),
      h('div.rep-nums', null, cell('أيام مذاكرة آخر 30 يوم', [...lit().keys()].filter(d => num(now) - num(d) < 30).length), cell('مذاكرة آخر 30 يوم', mins(d30.reduce((a, d) => a + d.minutes, 0)) || '0'), files.length > 0 && cell('دروس خلصها', `${files.filter(isDone).length} من ${files.length}`),
        r.score != null && cell('متوسط الاختبارات', `${Math.round(r.score * 100)}%`), H.show.attendance && r.came != null && cell('الحضور', `${Math.round(r.came * 100)}%`), cell('أوسمة', got)),
      j.words.length > 0 && [h('h2', null, 'كان فين وبقى فين'), h('ul', null, j.words.map(t => h('li', null, t)))],
      j.ahead.length > 0 && [h('h2', null, 'رايح فين'), h('ul', null, j.ahead.map(c => h('li', null, h('b', null, c.title), `: فاضل ${W.lesson(c.left)}`, c.by ? `، وبالسرعة دي يخلّص حوالي ${longDay(c.by)}` : '')))],
      r.misses.length > 0 && [h('h2', null, 'محتاج يراجع'), h('ul', null, r.misses.map(([k, n]) => h('li', null, `${k} (${n === 1 ? 'مرة' : n === 2 ? 'مرتين' : `${n} مرات`})`)))],
      toMe(r).length > 0 && [h('h2', null, 'الخطوة الجاية'), h('ul', null, toMe(r).map(([, t]) => h('li', null, t)))],
      h('footer', null, 'من منصة GN+‎. الأرقام من مذاكرة الطالب على المنصة والحضور المتسجل.'));
  }
  function printReport() {
    const print = () => { const page = h('div', { id: 'print' }, reportView()); document.body.append(page); document.body.classList.add('printing'); window.print(); setTimeout(() => { document.body.classList.remove('printing'); page.remove(); }, 500); };
    sheet('تقريرك', h('p.under', null, 'تقرير صفحة واحدة بمذاكرتك ونتايجك. اطبعه، أو اختار «Save as PDF» من شاشة الطباعة وابعته لأهلك.'), reportView(), h('div.row', null, button('pri', [icon('print'), 'اطبع أو احفظ PDF'], print)));
  }
  function road() {
    const j = myJourney();
    if (!j.first && !j.ahead.length) return null;
    const month = d => longDay(d).split('، ').pop();
    return h('section.panel.road', null, h('div.head', null, h('h2', null, 'رحلتك'), j.first && h('small.under', null, `من ${month(j.first)}`)),
      j.words.length > 0 && h('ul.tips', null, j.words.map(t => h('li', null, icon('higher'), h('span', null, t)))),
      (j.then || j.scores) && h('div.then-now', null,
        j.then && h('div', null, h('small', null, 'مذاكرة في الشهر'), h('span', null, h('em', null, mins(j.then.minutes)), ' ← ', h('b', null, mins(j.now.minutes)))),
        j.scores && h('div', null, h('small', null, 'نتايج الاختبارات'), h('span', null, h('em', null, `${Math.round(j.scores.then * 100)}%`), ' ← ', h('b', null, `${Math.round(j.scores.now * 100)}%`)))),
      j.weeks.some(x => x > 0) && [h('h3', null, 'مذاكرتك آخر 12 أسبوع'), bars(j.weeks, 'مذاكرة آخر 12 أسبوع'), h('p.bars-l', null, h('span', null, 'الأسبوع ده'), h('span', null, 'من 3 شهور'))],
      j.ahead.length > 0 && [h('h3', null, 'رايح فين'), h('ul.ahead', null, j.ahead.map(c => h('li', null, h('b', null, nm(c.title)),
        h('span', null, `فاضلك ${W.lesson(c.left)}. `, c.by ? ['بالسرعة دي تخلّصه حوالي ', h('b', null, longDay(c.by))] : 'خلّص درس الأسبوع ده، ونحسبلك إمتى هتخلّصه.'))))]);
  }

  /* ---- instructor ---- */
  const held = (g, day) => g.sessions.some(s => s.day === day);
  /* who of a group needs a word: only what this instructor may see */
  const need = g => byNeed(g.members.map(p => { const study = H.show.results ? H.study.filter(s => s.person_id === p.id) : []; return { p, where: null, study, signs: signs({ marks: [...g.sessions].sort((a, b) => a.day.localeCompare(b.day)).map(s => s.att[p.id]).filter(Boolean), study }) }; }));
  /* the home's short list: who needs help first, read the same way as the analysis page */
  function watchList() {
    const seen = new Map(); for (const g of H.groups) for (const p of g.members) if (!seen.has(p.id)) seen.set(p.id, { p, g });
    const rank = { risk: 0, watch: 1 }, l = [...seen.values()].map(x => ({ ...x, r: readOf(x.p, x.g) })).filter(x => x.r.state !== 'good').sort((a, b) => rank[a.r.state] - rank[b.r.state]);
    if (!l.length) return seen.size > 0 && h('section', null, h('h2', null, 'طلبتك'), h('p', null, 'كلهم ماشيين تمام.'), h('a.btn.sm', { href: '#insights' }, 'شوف التحليل'));
    return h('section', null, h('div.head', null, h('h2', null, 'محتاجين متابعة'), h('a.btn.sm', { href: '#insights' }, l.length > 4 ? `الكل (${l.length})` : 'التحليل')),
      h('ul.list', null, l.slice(0, 4).map(({ p, g, r }) => h('li', null, h('button.item', { type: 'button', onclick: () => readSheet(p, r) }, avatar(p.name), h('span.grow', null, h('b', null, p.name), h('small', null, r.warn[0] || r.tips[0] ? [r.warn[0] || r.tips[0], '، '] : null, nm(g.name))), stateTag(r))))));
  }
  function teacherHome() {
    const today = H.groups.flatMap(g => lessonsOn(g, now, now).map(l => ({ g, ...l }))).sort((a, b) => a.t.localeCompare(b.t));
    const gaps = H.groups.filter(g => g.members.length && g.sessions.length).flatMap(g => lessonsOn(g, dayFrom(-7), dayFrom(-1)).filter(l => !held(g, l.day) && l.day > g.sessions.at(-1).day).map(l => ({ g, ...l }))).sort((a, b) => b.day.localeCompare(a.day));
    const month = H.taught.filter(s => s.day.startsWith(now.slice(0, 7))), next = !today.length && coming()[0], people = new Set(H.groups.flatMap(g => g.members.map(p => p.id))).size, call = H.groups.flatMap(g => need(g).map(x => ({ ...x, where: g.name, g })));
    return { hero: painting({ ...cal.street(), say: [h('h1', null, `أهلًا يا ${first(H.me.name)}`), h('p.under', null, longDay(now)), hello(langs().length ? langs() : ['nl', 'de'])] }), body: [notices(),
      !H.groups.length ? empty('لسه مفيش مجموعات باسمك. أول ما الإدارة تديك مجموعة هتظهر هنا.') : [
        h('div.numbers', null, h('a', { href: '#groups' }, h('b', null, H.groups.length), h('span', null, 'مجموعات')), h('a', { href: '#groups' }, h('b', null, people), h('span', null, 'طلبة')), h('a', { href: '#calendar' }, h('b', null, month.length), h('span', null, `حصص ${monthName(now).split(' ')[0]}`)), h('a', { href: '#calendar' }, h('b', null, Math.round(month.reduce((a, s) => a + s.minutes, 0) / 6) / 10), h('span', null, 'ساعات تدريس'))),
        h('div.duo', null, h('section', null, h('h2', null, today.length ? `${W.session(today.length)} النهارده` : 'مفيش حصص النهارده'),
          today.length > 0 ? h('ul.list', null, today.map(({ g, t }) => h('li.today', null, tile(g.level), h('span.grow', null, h('b', null, nm(g.name)), h('small', null, clock(t))), h('span.row', null, zoom(g),
            held(g, now) ? h('a.tag.good', { href: `#mark/${g.id}/${now}` }, 'الحضور اتسجل') : h('a.btn.pri', { href: `#mark/${g.id}/${now}` }, 'سجّل الحضور')))))
            : next && h('p', null, 'الجاية ', nm(next[0].name), `، ${dayWord(next[1].day)} ${clock(next[1].t)}.`), !glasses && calendarLine(H.me.id, H.groups, redraw)),
        gaps.length > 0 && h('section', null, h('h2', null, 'حصص ناقصها الحضور'), h('ul.list', null, gaps.map(({ g, day, t }) => h('li', null, h('a.item', { href: `#mark/${g.id}/${day}` }, h('span.grow', null, h('b', null, nm(g.name)), h('small', null, `${longDay(day)} ${clock(t)}`)), icon('next')))))),
        H.show.results ? watchList() : call.length > 0 && h('section', null, h('h2', null, 'محتاجين متابعة'), h('ul.list', null, call.slice(0, 5).map(x => followRow(x, `#group/${x.g.id}`))))),
        h('section', null, h('h2', null, 'مجموعاتك'), tiles(H.groups, g => W.student(g.members.length)))],
      H.courses.length > 0 && h('section', null, h('h2', null, 'الكورسات'), h('ul.courses', null, H.courses.slice(0, 6).map(card))),
      month.length > 0 && h('p.note', null, `${monthName(now)}: ${W.session(month.length)}، ${mins(month.reduce((a, s) => a + s.minutes, 0))}${H.pay ? `، ${money(+H.pay.month)}` : ''}.`), H.pay && +H.pay.left > 0 && h('p.note', null, `مستحق ليك لحد دلوقتي ${money(+H.pay.left)}.`)] };
  }
  const groups = () => [h('h1', null, 'المجموعات'), H.groups.length ? tiles(H.groups, g => [g.academy && !g.academy.plain && `${g.academy.name}، `, when(g.slots)]) : empty('لسه مفيش مجموعات باسمك.')];
  function group(id) {
    const g = G(id); if (!g || pupil) return gone();
    const wrong = mistakes(H.study.filter(s => g.members.some(m => m.id === s.person_id))), call = need(g);
    return [back('groups', 'المجموعات'), h('div.hero', null, tile(g.level), h('div', null, h('h1', null, nm(g.name)), h('p.under', null, `${LANG[g.lang]}، ${when(g.slots)}`), g.note && h('p.under', null, say(g.note)))),
      h('div.row', null, h('a.btn.pri', { href: `#mark/${id}/${now}` }, 'سجّل الحضور'), zoom(g)),
      h('div.duo', null,
        h('div', null, call.length > 0 && h('section', null, h('h2', null, 'محتاجين متابعة'), h('ul.list', null, call.map(x => followRow(x)))),
          h('section', null, h('h2', null, W.student(g.members.length)), !g.members.length ? h('p.empty', null, 'المجموعة لسه فاضية. الإدارة هي اللي بتضيف الطلبة.') : h('ul.list', null, g.members.map(p => {
          const r = rate(g.sessions, p.id), st = H.study.filter(s => s.person_id === p.id), m = st.reduce((a, s) => a + s.minutes, 0), b = best(st.flatMap(s => s.quizzes || []));
          return h('li.file', null, avatar(p.name), h('span.grow', null, h('b', null, p.name), h('small', null, [r.all ? `الحضور ${r.came} من ${r.all}` : 'لسه من غير حضور', H.show.results && (m ? `مذاكرة ${mins(m)}` : st.length ? 'بدأ مذاكرة' : 'لسه من غير مذاكرة')].filter(Boolean).join('، '))), p.phone && link(wa(p.phone, `أهلًا يا ${first(p.name)}، `), 'icon', h('span.vh', null, `واتساب ${p.name}`), icon('chat')), b && h('span.score', { title: 'أحسن نتيجة' }, `${b.s}/${b.n}`));
        })))),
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
    h('div', null, h('section.panel', null, h('div.whois', null, avatar(H.me.name, 'big'), h('div', null, h('h2', null, H.me.name), h('p.under', null, nm(kind)), codeTag(H.me)), mine?.slug !== 'gn' && crest(mine)), kv([H.me.level && [pupil ? 'المستوى' : 'بتدرّس', H.me.level], H.groups.length > 0 && ['المجموعات', H.groups.map(g => g.name).join('، ')], H.balance != null && ['الحساب', +H.balance > 0 ? `باقي ${money(+H.balance)}` : 'خالص'], H.pay && ['مستحق ليك', money(+H.pay.left)]]), h('p.note', null, 'لو فيه حاجة غلط، كلم الإدارة تعدلها.'), !glasses && h('div.row', null, button('', [icon('out'), 'خروج'], out))), !glasses && lookPanel()),
    !glasses && h('div', null, calendarPanel(H.me.id, H.groups, redraw), bellPanel(api), fingerPanel(api, me), h('section.panel', null, h('h2', null, 'غيّر الباسورد'), passwordForm(api)), appPanel(api.demo)))];
  const cal = !pupil && calendar({ api, me, redraw, go, can: { mark: !glasses }, data: () => ({ events: H.events, groups: H.groups, academies: [...new Map(H.groups.filter(g => g.academy).map(g => [g.academy.id, g.academy])).values()] }) });
  const wordsPage = a => { if (!spoken().length) return gone(); if (a === 'speak') { if (!glasses && !words.busy) words.speak(); history.replaceState(null, '', '#words'); } return words.page(); };

  const PAGES = pupil ? { '': studentHome, calendar: studentHome, library, files: library, course, words: wordsPage, progress: progressPage, attendance: progressPage, account } : { '': teacherHome, calendar: cal.page, groups, group, mark, insights, library, files: library, course, account };
  const UNDER = { group: 'groups', mark: 'groups', course: 'library', files: 'library', attendance: 'progress', ...(pupil ? { calendar: '' } : {}) };      // the icon's own menu offers the calendar to everybody; a student's is on the first page
  const nav = () => pupil ? [{ r: '', t: 'الرئيسية', i: 'home' }, { r: 'library', t: 'الكورسات', i: 'book' }, ...(spoken().length ? [{ r: 'words', t: 'الكلمات', i: 'words' }] : []), { r: 'progress', t: 'تقدمي', i: 'chart' }, { r: 'account', t: 'حسابي', i: 'user' }]
    : [{ r: '', t: 'الرئيسية', i: 'home' }, { r: 'calendar', t: 'التقويم', i: 'calendar' }, { r: 'groups', t: 'المجموعات', i: 'wall' }, { r: 'insights', t: 'تحليل الطلبة', i: 'chart' }, { r: 'library', t: 'الكورسات', i: 'book' }, { r: 'account', t: 'حسابي', i: 'user' }];
  return {
    me: 'account', academy: mine, push: () => H.push, nav, get busy() { return !!words?.busy; },                 // ten questions are not thrown away for a newer version
    page(route) { const [p, ...a] = route.split('/'), r = (Object.hasOwn(PAGES, p) ? PAGES[p] : gone)(...a); if (pupil && p !== 'words') words.stop(); return { tab: UNDER[p] ?? p, ...(r.hero ? r : { body: r }) }; },
    index: () => [...nav().map(x => ({ t: x.t, i: x.i, to: x.r, top: true })), ...H.groups.filter(() => !pupil).map(g => ({ t: g.name, s: when(g.slots), k: g.level, to: 'group/' + g.id, face: tile(g.level), top: true })),
      ...H.courses.map(c => ({ t: c.title, s: W.file(inside(c).length), k: LANG[c.lang] + ' ' + c.level, to: 'course/' + c.id, face: tile(c.level), top: true })), ...H.files.map(f => ({ t: f.title, s: [C(f.course_id)?.title, C(f.course_id)?.units.find(u => u.id === f.unit)?.t, kindOf(f)].filter(Boolean).join('، '), k: f.note, face: sign(f), run: () => openFile(f) }))],
    reload: load, file: id => H.files.find(f => f.id === id), place: f => C(f.course_id) ? 'course/' + f.course_id : 'library',
  };
}
