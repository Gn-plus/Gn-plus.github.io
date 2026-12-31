/* Pieces used by the office, the instructors and the students alike. */
import { inkOn } from './picture.js';
import { h, draw, icon, iso, dayFrom, longDay, mins, mount, nm, say, plus, natural, link, W, pick, field, form, doer, button, toast, ago, count, copy } from './ui.js';
import { lessons, num, toMin } from './agenda.js';
import LOGO from './logo.svg';
import { cover } from './covers.js';

export const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const LANG = { nl: 'هولندي', de: 'ألماني', en: 'إنجليزي' };
const hint = text => /deutsch|duits|german|[أا]لماني|lektion|kapitel/i.test(text) ? 'de' : /english|engels|[إا]نج?ليزي/i.test(text) ? 'en' : /nederlands|dutch|هولندي|thema|taal compleet|kleurrijker/i.test(text) ? 'nl' : null;
export const langOf = text => hint(text) || 'nl';
/* what a name says about the course: { lang, level }, as far as it says so */
export function readCourse(text) {
  const tally = {}; for (const m of text.matchAll(/(?:^|[^a-z0-9])([abc][0-2])(?![a-z0-9])/gi)) { const l = m[1].toUpperCase(); tally[l] = (tally[l] || 0) + 1; }
  const level = Object.entries(tally).sort((a, b) => b[1] - a[1])[0]?.[0], lang = hint(text); return { ...(level ? { level } : {}), ...(lang ? { lang } : {}) };
}
let copies = 0;                                                        // two logos on one page may not share the name of their clip
export const logo = () => { const e = draw(LOGO.replace(/\blg\b/g, 'lg' + ++copies)); e.setAttribute('role', 'img'); e.setAttribute('aria-label', 'GN+'); e.classList.add('logo'); return e; };

/* the sign of an academy: its own picture, or its name on a plate as long as there is none */
export function crest(a, cls = '') {
  if (!a || a.plain) return null;
  const pic = a.logo ? h('img', { src: a.logo, alt: '' }) : a.slug === 'gn' ? logo() : h('b', { vars: { n: Math.max(4, [...a.name].length), t: inkOn(a.color) } }, nm(a.name));
  return h('span.crest', { role: 'img', 'aria-label': `شعار ${a.name}`, cls, vars: { c: a.color } }, pic);
}
/* words from the office; whoever has read one can put it away on this phone */
export function newsList(list) {
  const KEY = 'gn:read'; let read = []; try { read = JSON.parse(localStorage.getItem(KEY)) || []; } catch {}
  const fresh = list.filter(n => !read.includes(n.id)).slice(0, 3); if (!fresh.length) return null;
  return h('div.newsbox', null, fresh.map(n => { const e = h('div.notice.word', null, icon('horn'), h('div.grow', null, h('p.pre', null, say(n.text)), h('small', null, ago(n.created_at))), h('button.icon', { type: 'button', 'aria-label': 'قريته، اخفيه', onclick: () => { e.remove(); try { localStorage.setItem(KEY, JSON.stringify([n.id, ...read].slice(0, 60))); read = [n.id, ...read]; } catch {} } }, icon('x'))); return e; }));
}
/* what a lesson or a group belongs to: the plain kind means "my own" there */
/* one student of that kind, and all of them */
export const oneOf = a => !a ? 'طالب' : a.plain ? 'طالب عادي' : `طالب ${plus(a.name)}`;
export const pupilsOf = a => a.plain ? 'الطلاب العاديين' : `طلاب ${plus(a.name)}`;
export const belongs = a => !a ? 'شخصي' : a.plain ? 'خاص' : plus(a.name);
export const dot = a => h('i.dot', { vars: { c: a?.color || '#8A94A6' }, 'aria-hidden': 'true' });

/* the sign of a group: a Delft tile with its level */
const CORNER = '<path class="k" d="M0 0C7 .8 11 4.5 11.5 11.5 4.5 11 .8 7 0 0z"/><path class="l" d="M0 15c4.5 0 8.5-1.5 9.5-4M15 0c0 4.5-1.5 8.5-4 9.5"/><circle class="k" cx="14.5" cy="14.5" r="1.2"/>';
export function tile(text, cls = '') {
  const s = draw(`<svg class="tile ${cls}" viewBox="0 0 100 100" aria-hidden="true"><rect class="b" width="100" height="100"/>${[0, 90, 180, 270].map(r => `<g transform="rotate(${r} 50 50) translate(3.5 3.5)">${CORNER}</g>`).join('')}<text x="50" y="50" dy=".35em" text-anchor="middle"></text></svg>`);
  const t = s.querySelector('text'); t.textContent = text;
  t.setAttribute('font-size', text.length <= 2 ? 36 : text.length <= 4 ? 25 : 18); if (/^[ABC][0-2]$/.test(text)) s.classList.add('t' + text);
  return s;
}

/* the same corners for a card of any size */
export const corners = () => Array.from({ length: 4 }, () => draw(`<svg class="hoek" viewBox="0 0 17 17" aria-hidden="true">${CORNER.replace(/class="k"/g, 'fill="currentColor"').replace(/class="l"/g, 'fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"')}</svg>`));

/* ---- timetable ---- */
export function clock(t) {
  const [H, M] = t.split(':').map(Number);
  return `${H % 12 || 12}${M ? ':' + String(M).padStart(2, '0') : ''} ${H < 12 ? 'ص' : 'م'}`;
}
const byWeek = (a, b) => (a.d + 1) % 7 - (b.d + 1) % 7 || a.t.localeCompare(b.t);     // the week starts on Saturday
export function when(slots) {
  if (!slots?.length) return 'لسه من غير مواعيد';
  const by = new Map();
  for (const s of [...slots].sort(byWeek)) by.set(s.t, [...(by.get(s.t) || []), DAYS[s.d]]);
  return [...by].map(([t, d]) => `${d.join(' و')} ${clock(t)}`).join('، ');
}
export const lessonsOn = lessons;                                         // every lesson a group has on the given days: [{day, t, m}]
export function nextLesson(g) {
  const now = iso() + new Date().toTimeString().slice(0, 5);
  return lessonsOn(g, iso(), dayFrom(8)).find(l => {
    const [H, M] = l.t.split(':').map(Number), end = H * 60 + M + l.m;
    return l.day + (end >= 1440 ? '23:59' : String(end / 60 | 0).padStart(2, '0') + ':' + String(end % 60).padStart(2, '0')) >= now;
  });
}
/* the names of the days as they fit under a house */
export const weekHouses = ['حد', 'اتنين', 'تلات', 'أربع', 'خميس', 'جمعة', 'سبت'];
/* how long still: { t: text, live: it is going on } */
export function untilText({ day, t, m }) {
  const d = new Date(), left = (num(day) - num(iso())) * 1440 + toMin(t) - d.getHours() * 60 - d.getMinutes();
  if (left <= 0) return left > -m ? { t: 'شغالة دلوقتي', live: true } : { t: '' };
  return { t: left < 60 ? `بعد ${count(left, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة')}` : left < 1440 ? `بعد ${count(Math.round(left / 60), 'ساعة', 'ساعتين', 'ساعات', 'ساعة')}` : `بعد ${count(Math.max(1, num(day) - num(iso())), 'يوم', 'يومين', 'أيام', 'يوم')}` };
}
export const dayWord = day => day === iso() ? 'النهارده' : day === dayFrom(1) ? 'بكرا' : longDay(day);

/* ---- marks ---- */
export const MARK = { p: 'حضر', l: 'اتأخر', a: 'غاب' };
export function rate(sessions, id) {
  const m = sessions.map(s => s.att[id]).filter(Boolean);
  return { all: m.length, came: m.filter(x => x !== 'a').length };
}
const SIGN = { p: 'ح', l: 'ت', a: 'غ' };
export const strip = list => h('ol.strip', null, list.map(([day, m]) => h('li', { cls: m, title: `${longDay(day)}: ${MARK[m]}` }, h('span', { 'aria-label': `${longDay(day)}: ${MARK[m]}` }, SIGN[m]))));

/* take attendance: the office and the instructors use the same sheet */
export function attendance({ group, members, sessions, day, save, back }) {
  const on = field('اليوم', { type: 'date', value: day, required: true, max: dayFrom(1) });
  const known = d => sessions.find(s => s.day === d);
  const planned = d => lessons(group, d, d)[0]?.m || 120;
  const len = field('المدة بالدقايق', { type: 'number', min: 10, max: 720, step: 5, inputMode: 'numeric', required: true });
  const about = field('اتشرح إيه', { maxLength: 200, placeholder: 'Thema 2: De school' });
  const list = h('ul.marks'), note = h('p.note');
  let rows = [];
  function fill(d) {
    const s = known(d);
    len.value = s?.minutes ?? planned(d); about.value = s?.topic ?? '';
    const here = [...members, ...Object.keys(s?.att || {}).filter(id => !members.some(m => m.id === id)).map(id => ({ id, name: 'طالب مش في المجموعة دلوقتي', gone: true }))];
    rows = here.map(m => ({ m, p: pick('', [['p', 'حضر', 'p'], ['l', 'اتأخر', 'l'], ['a', 'غاب', 'a']], s?.att[m.id]) }));
    mount(list, rows.map(({ m, p }) => { p.setAttribute('aria-label', m.name); return h('li', null, h('span', null, nm(m.name)), p); }));
    mount(note, s ? 'الحصة دي متسجلة قبل كده، وانت بتعدلها.' : '');
  }
  on.input.addEventListener('change', () => on.value && fill(on.value));
  fill(day);
  return [
    h('div.three', null, on, len, about), note,
    members.length ? [h('div.head', null, h('h2', null, 'مين حضر؟'), button('sm', 'الكل حضر', () => rows.forEach(r => { r.p.value = 'p'; }))), list] : h('p.empty', null, 'المجموعة لسه مفيهاش طلبة.'),
    h('div.stick', null, doer('pri wide', 'احفظ الحضور', async () => {
      const marks = Object.fromEntries(rows.filter(r => r.p.value).map(r => [r.m.id, r.p.value]));
      const left = rows.length - Object.keys(marks).length;
      if (left) { toast(`فاضل ${W.student(left)} من غير علامة.`, true); return; }
      if (!on.value || !(+len.value >= 10)) { toast('اكتب اليوم والمدة.', true); return; }
      await save(on.value, +len.value, about.value, marks);
      toast('الحضور اتحفظ'); back();
    })),
  ];
}

/* ---- study chart: one column a day ---- */
export function activity(values, unit = mins) {                       // [[day, minutes], …] oldest first
  const top = Math.max(...values.map(v => v[1]), 1), all = values.reduce((a, v) => a + v[1], 0), read = h('p.read', { 'aria-live': 'polite' });
  if (!all) return h('p.read', null, 'مفيش مذاكرة في آخر أسبوعين.');
  const rest = () => mount(read, 'المجموع ', h('b', null, unit(all)));
  const tell = ([d, m]) => mount(read, longDay(d), ': ', h('b', null, m ? unit(m) : 'مفيش'));
  rest();
  return h('div', null, read,
    h('div.cols', { onmouseleave: rest }, values.map(v => h('button', { type: 'button', 'aria-label': `${longDay(v[0])}: ${v[1] ? unit(v[1]) : 'مفيش'}`, onmouseenter: () => tell(v), onfocus: () => tell(v), onclick: () => tell(v), onblur: rest }, h('i', { vars: { v: v[1] / top } })))),
    h('div.axis', { 'aria-hidden': 'true' }, h('span', null, 'من أسبوعين'), h('span', null, 'النهارده')),
    h('details.tbl', null, h('summary', null, 'اعرضها جدول'), h('table', null, h('tr', null, h('th', null, 'اليوم'), h('th', null, 'المذاكرة')),
      [...values].reverse().filter(v => v[1]).map(v => h('tr', null, h('td', null, longDay(v[0])), h('td', null, unit(v[1])))))));
}
export const lastDays = n => Array.from({ length: n }, (_, i) => dayFrom(i + 1 - n));
export const ranked = list => h('ol.bars', null, list.map(([k, v]) => h('li', null, h('span', null, nm(k)), h('i', { vars: { v: v / list[0][1] }, 'aria-hidden': 'true' }), h('b', null, v))));
export const best = q => (q || []).filter(x => x.n).sort((a, b) => b.s / b.n - a.s / a.n || b.n - a.n)[0];
export function mistakes(study) {
  const m = {};
  for (const s of study) for (const [k, n] of Object.entries(s.misses || {})) m[k] = (m[k] || 0) + n;
  return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 5);
}

/* ---- files ---- */
export const ext = name => /\.([a-z0-9]{1,5})$/i.exec(name || '')?.[1].toLowerCase() || '';
const LOOK = {};
for (const [list, ic, name] of [['pdf', 'doc', 'PDF'], ['doc docx odt rtf txt', 'doc', 'مستند'], ['xls xlsx csv ods', 'sheet', 'جدول'], ['ppt pptx odp', 'image', 'عرض'], ['mp3 m4a wav ogg aac', 'audio', 'صوت'], ['mp4 mov webm', 'video', 'فيديو'], ['jpg jpeg png webp gif', 'image', 'صورة'], ['zip rar 7z', 'box', 'ملف مضغوط']]) for (const e of list.split(' ')) LOOK[e] = [ic, name];
/* a link that can be shown inside the platform: { src, site } */
export function embed(url) {
  let u; try { u = new URL(url); } catch { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  const yt = host === 'youtu.be' ? u.pathname.slice(1) : /^youtube(-nocookie)?\.com$/.test(host) ? u.searchParams.get('v') || /^\/(?:shorts|embed|live)\/([\w-]+)/.exec(u.pathname)?.[1] : null;
  if (yt && /^[\w-]{6,20}$/.test(yt)) return { src: `https://www.youtube-nocookie.com/embed/${yt}?rel=0`, site: 'YouTube' };
  const gd = host === 'drive.google.com' && /^\/file\/d\/([\w-]+)/.exec(u.pathname)?.[1];
  return gd ? { src: `https://drive.google.com/file/d/${gd}/preview`, site: 'Google Drive' } : null;
}
const look = f => f.kind === 'html' ? ['lesson', 'درس تفاعلي'] : f.kind === 'link' ? embed(f.url) ? ['video', 'فيديو'] : ['link', 'لينك'] : LOOK[ext(f.name)] || ['doc', 'ملف'];
export const kindOf = f => look(f)[1];
export const sign = f => { const [ic] = look(f); return h('span.sign', { cls: ic }, icon(ic)); };
/* a phone can show these itself; the rest is downloaded */
export const viewable = f => /\.(pdf|jpe?g|png|webp|gif|mp3|m4a|wav|ogg|mp4|webm|txt)$/i.test(f.name || '');

/* ---- courses ---- */
export const inOrder = list => [...list].sort((a, b) => (a.pos || 0) - (b.pos || 0) || natural(a.title, b.title));
/* a course cut into its units, [{ id, t, files }]; what belongs to none of them comes last */
export const locked = u => u.on > iso();                               // its day has not come yet
export function units(c, files) {
  const mine = files.filter(f => f.course_id === c.id), known = new Set(c.units.map(u => u.id)), rest = inOrder(mine.filter(f => !known.has(f.unit)));
  const out = c.units.map(u => ({ ...u, files: inOrder(mine.filter(f => f.unit === u.id)) }));
  return rest.length ? [...out, { id: '', t: c.units.length ? 'ملفات عامة' : '', files: rest }] : out;
}
export const isDone = f => !!f.study && (f.study.finished || f.study.pct >= 1);
export const byLevel = (a, b) => (a.pos || 0) - (b.pos || 0) || a.lang.localeCompare(b.lang) * -1 || natural(a.level, b.level) || natural(a.title, b.title);
/* a course: its cover in the academy look (src/covers.js), its Delft tile in the street of the old one */
export const courseCard = (c, sub, ...more) => h('li', null, h('a.course', { href: '#course/' + c.id }, document.documentElement.dataset.look ? h('span.cov', null, cover(c)) : tile(c.level), h('span.grow', null, h('b', null, nm(c.title)), h('small', null, sub), more)));

export const tiles = (groups, sub) => h('ul.wall', null, groups.map(g => h('li', null, h('a', { href: '#group/' + g.id }, tile(g.level), h('b', null, nm(g.name)), h('small', null, sub(g))))));
export const zoom = g => g.link && link(g.link, 'btn', 'افتح Zoom');

/* Right after somebody came in with a password: is it one that was stolen somewhere before? Then the first page says so until there is another one */
const WEAK = 'gn:weak', lines = new Set(); let soft = false; try { soft = localStorage.getItem(WEAK) === '1'; } catch {}
export function weak(yes) { soft = yes; try { yes ? localStorage.setItem(WEAK, '1') : localStorage.removeItem(WEAK); } catch {} for (const l of lines) l.isConnected ? l.hidden = !yes : lines.delete(l); }
export const weigh = (api, password) => api.account('weigh', { password }).then(() => weak(false), e => { if (/^password-/.test(e?.error)) weak(true); });
export function passNotice(api, page) {
  if (api.demo) return null;
  const l = h('div.notice', { hidden: !soft, role: 'status' }, icon('lock'), h('p.grow', null, h('b', null, 'الباسورد بتاعك سهل يتخمّن.'), ' موجود في قوايم الباسوردات اللي اتسرقت قبل كده.'), h('a.btn.pri.sm', { href: '#' + page }, 'غيّره')); requestAnimationFrame(() => { l.hidden = !soft; lines.add(l); }); return l;
}

export function passwordForm(api) {
  const now = field('الباسورد الحالي', { type: 'password', autocomplete: 'current-password', required: true, dir: 'ltr' }), next = field('الباسورد الجديد', { type: 'password', autocomplete: 'new-password', required: true, minLength: 8, dir: 'ltr' }, '8 حروف أو أكتر. 3 كلمات ورا بعض أسهل في الحفظ وأصعب في التخمين.');
  const f = form('غيّر الباسورد', async () => { await api.newPassword(now.input.value, next.input.value); weak(false); f.reset(); toast('الباسورد اتغير'); }, now, next);
  if (!api.demo) f.append(h('p.hint', null, h('a', { href: '#forgot' }, 'مش فاكر الباسورد الحالي؟')));
  return f;
}

/* a student's own number: four digits, given by the database once (people.code), the same everywhere */
export const codeTag = p => p?.code ? h('button.codetag', { type: 'button', title: 'انسخ الكود', 'aria-label': `كود الطالب ${p.code}، انسخه`, onclick: () => copy(p.code, 'الكود اتنسخ') }, h('small', null, 'كود الطالب'), h('b', { dir: 'ltr' }, p.code)) : null;
