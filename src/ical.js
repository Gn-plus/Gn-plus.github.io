/* The lessons of one's groups in the phone's own calendar, with a reminder before each one: the phone rings, also while
   reminders from the platform itself are not running. One file for every calendar (iPhone, Samsung, Outlook, a computer),
   and for Google Calendar, which takes no file on Android, a link per weekly lesson. The file is made here on the phone;
   nothing goes anywhere. What was put in the calendar is remembered (gn:cal:<id>), so a change of times can be told. */
import { h, icon, button, sheet, link, nm, iso, toast } from './ui.js';
import { DAYS, clock } from './shared.js';

const DAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'], ZONE = 'Africa/Cairo', BEFORE = 30;
const two = n => String(n).padStart(2, '0'), stamp = (day, t) => day.replace(/-/g, '') + 'T' + t.replace(':', '') + '00';
const dow = day => new Date(day + 'T12:00:00').getDay();
const firstOn = (from, d) => { const x = new Date(from + 'T12:00:00'); x.setDate(x.getDate() + (d - x.getDay() + 7) % 7); return iso(+x); };
const end = (t, m) => { const n = +t.slice(0, 2) * 60 + +t.slice(3) + m; return { plus: n >= 1440 ? 1 : 0, t: two(Math.floor(n / 60) % 24) + ':' + two(n % 60) }; };
const nextDay = day => { const x = new Date(day + 'T12:00:00'); x.setDate(x.getDate() + 1); return iso(+x); };
/* text in a calendar file: commas, semicolons and new lines are escaped, long lines folded */
const esc = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
function fold(line) { const b = new TextEncoder().encode(line); if (b.length <= 74) return line; const out = []; let cur = '', n = 0; for (const ch of line) { const l = new TextEncoder().encode(ch).length; if (n + l > (out.length ? 73 : 74)) { out.push(cur); cur = ''; n = 0; } cur += ch; n += l; } out.push(cur); return out.join('\r\n '); }

/* Egypt has summer time again since 2023: from the last Friday of April to the last Thursday of October */
const TZ = ['BEGIN:VTIMEZONE', `TZID:${ZONE}`, 'BEGIN:STANDARD', 'DTSTART:20231026T235959', 'TZOFFSETFROM:+0300', 'TZOFFSETTO:+0200', 'TZNAME:EET', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1TH', 'END:STANDARD',
  'BEGIN:DAYLIGHT', 'DTSTART:20230428T000000', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0300', 'TZNAME:EEST', 'RRULE:FREQ=YEARLY;BYMONTH=4;BYDAY=-1FR', 'END:DAYLIGHT', 'END:VTIMEZONE'];

const title = g => `حصة ${g.name} | GN+\u200e`;
const about = g => [g.instructor && `مع ${g.instructor}`, g.link && `ادخل الحصة: ${g.link}`, 'مواعيدك كلها على منصة GN+\u200e: https://gn-plus.github.io'].filter(Boolean).join('\n');
/* every weekly lesson of every group: [{ g, s: slot, from: its first day from today }] */
export const weekly = groups => groups.flatMap(g => (g.slots || []).map(s => ({ g, s, from: firstOn(iso(), s.d) }))).sort((a, b) => (a.from + a.s.t).localeCompare(b.from + b.s.t));

/* the whole file: a weekly event per slot (a lesson that moved or fell out is left out on its day), a single event per moved lesson */
export function calendarFile(groups, now = new Date()) {
  const made = now.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z', today = iso(+now), lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//GN+//platform//AR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:حصص GN+\u200e', `X-WR-TIMEZONE:${ZONE}`, ...TZ];
  const event = (uid, day, t, m, g, more = []) => { const e = end(t, m); lines.push('BEGIN:VEVENT', `UID:${uid}@gn-plus.github.io`, `DTSTAMP:${made}`, `DTSTART;TZID=${ZONE}:${stamp(day, t)}`, `DTEND;TZID=${ZONE}:${stamp(e.plus ? nextDay(day) : day, e.t)}`, ...more,
    `SUMMARY:${esc(title(g))}`, `DESCRIPTION:${esc(about(g))}`, g.link && `URL:${esc(g.link)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(title(g))}`, `TRIGGER:-PT${BEFORE}M`, 'END:VALARM', 'END:VEVENT'); };
  for (const { g, s, from } of weekly(groups)) {
    const out = (g.moves || []).filter(m => m.day >= today && dow(m.day) === s.d && (m.t || s.t) === s.t).map(m => `EXDATE;TZID=${ZONE}:${stamp(m.day, s.t)}`);
    event(`${g.id}-${s.d}-${s.t.replace(':', '')}`, from, s.t, s.m || 120, g, [`RRULE:FREQ=WEEKLY;BYDAY=${DAY[s.d]}`, ...out]);
  }
  for (const g of groups) for (const m of g.moves || []) if (m.to && m.to.day >= today) event(`${g.id}-moved-${m.day}-${(m.t || '').replace(':', '')}`, m.to.day, m.to.t, m.to.m || 120, g);
  lines.push('END:VCALENDAR');
  return lines.filter(Boolean).map(fold).join('\r\n') + '\r\n';
}
/* Google Calendar on Android takes no file: one link per weekly lesson opens its own "new event", repeating every week */
export function googleLink({ g, s, from }) {
  const e = end(s.t, s.m || 120), p = new URLSearchParams({ action: 'TEMPLATE', text: title(g), dates: `${stamp(from, s.t)}/${stamp(e.plus ? nextDay(from) : from, e.t)}`, ctz: ZONE, recur: `RRULE:FREQ=WEEKLY;BYDAY=${DAY[s.d]}`, details: about(g) });
  return 'https://calendar.google.com/calendar/render?' + p.toString();
}

/* what the calendar on this phone was given last; a change of the weekly times is worth a word */
const KEY = who => 'gn:cal:' + who, sig = groups => JSON.stringify(groups.map(g => [g.id, (g.slots || []).map(s => [s.d, s.t, s.m || 120])]).sort());
const given = who => { try { return localStorage.getItem(KEY(who)); } catch { return null; } };
const remember = (who, groups) => { try { localStorage.setItem(KEY(who), sig(groups)); } catch {} };
export const changed = (who, groups) => { const was = given(who); return !!was && was !== sig(groups.filter(g => g.slots?.length)); };
export const added = who => !!given(who);

function save(groups) {
  const b = new Blob([calendarFile(groups)], { type: 'text/calendar;charset=utf-8' }), u = URL.createObjectURL(b), a = h('a', { href: u, download: 'GN-Plus-hessas.ics', hidden: true });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
}

/* the window: what it does, the file, and Google's links */
export function toPhone(who, all, done) {
  const groups = all.filter(g => g.slots?.length), list = weekly(groups), moved = changed(who, all);
  if (!list.length) { toast('مواعيد حصصك لسه متحددتش.'); return; }
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const file = button('pri wide', [icon('calendar'), 'نزّل المواعيد لتقويم موبايلك'], () => { save(groups); remember(who, groups); done?.(); toast(ios ? 'افتح الملف ودوس «ضيف الكل».' : 'افتح الملف من التنزيلات، واختار التقويم.'); });
  const rows = list.map(x => h('li.file', null, h('span.grow', null, h('b', null, `${DAYS[x.s.d]} ${clock(x.s.t)}`), h('small', null, nm(x.g.name))), link(googleLink(x), 'btn sm', 'Google', icon('next'))));
  const d = sheet('حصصك على تقويم موبايلك', h('p', null, `كل حصة هتتحط في تقويم موبايلك وتتكرر كل أسبوع، والموبايل هيفكّرك قبلها بـ${BEFORE} دقيقة. ولينك الحصة جوه الميعاد.`),
    h('div.cal-way', null, h('h3', null, ios ? 'آيفون، أو أي تقويم تاني' : 'سامسونج، أوتلوك، آيفون، أو الكمبيوتر'), file),
    h('div.cal-way', null, h('h3', null, 'Google Calendar'), h('p.under', null, 'لكل حصة لينك لوحده: دوس عليه، وبعدين «حفظ» في جوجل.'), h('ul.list', null, rows)),
    moved && h('p.warn', null, 'المواعيد القديمة اللي في تقويمك مش هتتمسح لوحدها: امسحها الأول، وبعدين ضيف الجديدة.'),
    h('p.under', null, 'لو حصة واحدة اتأجلت، هتلاقيها على المنصة. ولو المواعيد الأسبوعية اتغيرت، المنصة هتقولك تحدّثها.'));
  d.addEventListener('close', () => { if (rows.some(r => r.dataset.used)) remember(who, groups); });
  rows.forEach(r => r.querySelector('a').addEventListener('click', () => { r.dataset.used = '1'; remember(who, groups); done?.(); }));
}

/* the panel on the page of the account */
export function calendarPanel(who, groups, redraw) {
  if (!groups.some(g => g.slots?.length)) return null;
  return h('section.panel', null, h('h2', null, 'حصصك على تقويم موبايلك'), h('p', null, `الموبايل يفكّرك قبل كل حصة بـ${BEFORE} دقيقة، ولينك الحصة جوه الميعاد.`), h('div.row', null, button(added(who) ? '' : 'pri', [icon('calendar'), added(who) ? 'ضيفها تاني' : 'ضيفها لتقويمك'], () => toPhone(who, groups, redraw))));
}
/* the line on the first page */
export function calendarLine(who, groups, redraw) {
  const has = groups.some(g => g.slots?.length); if (!has) return null;
  if (changed(who, groups)) return h('div.notice', null, icon('calendar'), h('p.grow', null, h('b', null, 'مواعيد حصصك اتغيرت.'), ' حدّثها على تقويم موبايلك عشان التذكير يبقى صح.'), button('pri sm', 'حدّثها', () => toPhone(who, groups, redraw)));
  if (added(who)) return null;
  return button('sm cal-add', [icon('bell'), 'ضيف حصصك لتقويم موبايلك، ويفكّرك قبلها'], () => toPhone(who, groups, redraw));
}
