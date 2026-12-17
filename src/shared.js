/* Pieces used by the office, the instructors and the students alike. */
import { h, draw, icon, at, iso, DAY, longDay, mins, mount, nm, bytes, link, W, pick, field, form, doer, button, toast } from './ui.js';
import LOGO from './logo.svg';

export const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const LANG = { nl: 'هولندي', de: 'ألماني', en: 'إنجليزي' };
export const logo = () => { const e = draw(LOGO); e.setAttribute('role', 'img'); e.setAttribute('aria-label', 'GN+'); e.classList.add('logo'); return e; };

/* the sign of a group: a Delft tile with its level */
const CORNER = '<path class="k" d="M0 0C7 .8 11 4.5 11.5 11.5 4.5 11 .8 7 0 0z"/><path class="l" d="M0 15c4.5 0 8.5-1.5 9.5-4M15 0c0 4.5-1.5 8.5-4 9.5"/><circle class="k" cx="14.5" cy="14.5" r="1.2"/>';
export function tile(text, cls = '') {
  const s = draw(`<svg class="tile ${cls}" viewBox="0 0 100 100" aria-hidden="true"><rect class="b" width="100" height="100"/>${[0, 90, 180, 270].map(r => `<g transform="rotate(${r} 50 50) translate(3.5 3.5)">${CORNER}</g>`).join('')}<text x="50" y="50" dy=".35em" text-anchor="middle"></text></svg>`);
  const t = s.querySelector('text'); t.textContent = text;
  t.setAttribute('font-size', text.length <= 2 ? 34 : text.length <= 4 ? 25 : 18);
  return s;
}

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
/* every lesson a group has on the given days: [{day, t, m}] */
export function lessonsOn(g, from, to) {
  const out = [];
  for (let d = at(from); iso(d) <= to; d = new Date(+d + DAY)) for (const s of g.slots || []) if (s.d === d.getDay()) out.push({ day: iso(d), t: s.t, m: s.m || 120 });
  return out.sort((a, b) => (a.day + a.t).localeCompare(b.day + b.t));
}
export function nextLesson(g) {
  const now = iso() + new Date().toTimeString().slice(0, 5);
  return lessonsOn(g, iso(), iso(Date.now() + 8 * DAY)).find(l => {
    const [H, M] = l.t.split(':').map(Number), end = H * 60 + M + l.m;
    return l.day + (end >= 1440 ? '23:59' : String(end / 60 | 0).padStart(2, '0') + ':' + String(end % 60).padStart(2, '0')) >= now;
  });
}
export const dayWord = day => day === iso() ? 'النهارده' : day === iso(Date.now() + DAY) ? 'بكرا' : longDay(day);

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
  const on = field('اليوم', { type: 'date', value: day, required: true, max: iso(Date.now() + DAY) });
  const known = d => sessions.find(s => s.day === d);
  const planned = d => group.slots?.find(s => s.d === at(d).getDay())?.m || 120;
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
  const rest = () => mount(read, all ? ['المجموع ', h('b', null, unit(all))] : 'مفيش مذاكرة في المدة دي.');
  const tell = ([d, m]) => mount(read, longDay(d), ': ', h('b', null, m ? unit(m) : 'مفيش'));
  rest();
  return h('div', null, read,
    h('div.cols', { onmouseleave: rest }, values.map(v => h('button', { type: 'button', 'aria-label': `${longDay(v[0])}: ${v[1] ? unit(v[1]) : 'مفيش'}`, onmouseenter: () => tell(v), onfocus: () => tell(v), onclick: () => tell(v), onblur: rest }, h('i', { vars: { v: v[1] / top } })))),
    h('div.axis', { 'aria-hidden': 'true' }, h('span', null, 'من أسبوعين'), h('span', null, 'النهارده')),
    all > 0 && h('details.tbl', null, h('summary', null, 'اعرضها جدول'), h('table', null, h('tr', null, h('th', null, 'اليوم'), h('th', null, 'المذاكرة')),
      [...values].reverse().filter(v => v[1]).map(v => h('tr', null, h('td', null, longDay(v[0])), h('td', null, unit(v[1])))))));
}
export const lastDays = n => Array.from({ length: n }, (_, i) => iso(Date.now() - (n - 1 - i) * DAY));
export const ranked = list => h('ol.bars', null, list.map(([k, v]) => h('li', null, h('span', null, nm(k)), h('i', { vars: { v: v / list[0][1] }, 'aria-hidden': 'true' }), h('b', null, v))));
export const best = q => (q || []).filter(x => x.n).sort((a, b) => b.s / b.n - a.s / a.n || b.n - a.n)[0];
export function mistakes(study) {
  const m = {};
  for (const s of study) for (const [k, n] of Object.entries(s.misses || {})) m[k] = (m[k] || 0) + n;
  return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 5);
}

/* ---- files ---- */
const EXT = { html: 'درس', htm: 'درس', pdf: 'PDF', doc: 'Word', docx: 'Word', xls: 'Excel', xlsx: 'Excel', ppt: 'PPT', pptx: 'PPT', mp3: 'صوت', m4a: 'صوت', wav: 'صوت', ogg: 'صوت', mp4: 'فيديو', mov: 'فيديو', webm: 'فيديو', jpg: 'صورة', jpeg: 'صورة', png: 'صورة', webp: 'صورة', zip: 'ZIP' };
export const ext = name => /\.([a-z0-9]{1,5})$/i.exec(name || '')?.[1].toLowerCase() || '';
export const kindOf = f => f.kind === 'link' ? 'لينك' : f.kind === 'html' ? 'درس' : EXT[ext(f.name)] || 'ملف';
export const badge = f => h('span.kind', { cls: f.kind }, kindOf(f));
export const folders = files => [...new Set(files.map(f => f.folder).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar', { numeric: true }));

/* files as instructors and students see them, folder by folder */
export function shelf(files, open, side = () => null) {
  if (!files.length) return h('p.empty', null, 'لسه مفيش ملفات مفتوحة ليك.');
  return ['', ...folders(files)].map(d => {
    const list = files.filter(f => f.folder === d); if (!list.length) return null;
    return h('section', null, d && h('h2.fold', null, nm(d)), h('ul.list', null, list.map(f => h('li', null, h('button.item', { type: 'button', onclick: () => open(f) },
      badge(f), h('span.grow', null, h('b', null, nm(f.title)), h('small', null, side(f) || f.note || (f.kind === 'file' ? bytes(f.size) : ''))), icon('next'))))));
  });
}
export const tiles = (groups, sub) => h('ul.wall', null, groups.map(g => h('li', null, h('a', { href: '#group/' + g.id }, tile(g.level), h('b', null, nm(g.name)), h('small', null, sub(g))))));
export const zoom = g => g.link && link(g.link, 'btn', 'افتح Zoom');
/* a phone can show these itself; the rest is downloaded */
export const viewable = f => /\.(pdf|jpe?g|png|webp|gif|mp3|m4a|wav|ogg|mp4|webm|txt)$/i.test(f.name || '');

export function passwordForm(api) {
  const now = field('الباسورد الحالي', { type: 'password', autocomplete: 'current-password', required: true, dir: 'ltr' }), next = field('الباسورد الجديد', { type: 'password', autocomplete: 'new-password', required: true, minLength: 8, dir: 'ltr' }, '8 حروف أو أكتر.');
  const f = form('غيّر الباسورد', async () => { await api.newPassword(now.input.value, next.input.value); f.reset(); toast('الباسورد اتغير'); }, now, next);
  return f;
}
