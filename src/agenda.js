/* The arithmetic of a calendar: what happens on which day. No screen in here, so it can be tried on its own.
   Days are 'YYYY-MM-DD' and clocks 'HH:MM', always the clock on the wall: summer time moves nothing. */
export const num = day => Date.UTC(+day.slice(0, 4), day.slice(5, 7) - 1, +day.slice(8, 10)) / 864e5;      // days since 1970
export const dayOf = n => new Date(n * 864e5).toISOString().slice(0, 10);
export const shift = (day, n) => dayOf(num(day) + n);
export const dow = day => (num(day) + 4) % 7;                                   // 0 = Sunday
export const weekOf = day => shift(day, -((dow(day) + 1) % 7));                  // the Saturday it begins with
export const toMin = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
const two = n => String(n).padStart(2, '0');
export const toClock = m => `${two(Math.floor(((m % 1440) + 1440) % 1440 / 60))}:${two(((m % 60) + 60) % 60)}`;
export const monthShift = (day, n) => { const m = +day.slice(0, 4) * 12 + +day.slice(5, 7) - 1 + n; return `${Math.floor(m / 12)}-${two(m % 12 + 1)}-01`; };

/* does this event happen on this day? app.falls() in the database has the same rule */
export function falls({ day, rule, skip }, d) {
  if (d < day || skip?.includes(d)) return false;
  if (!rule) return d === day;
  if (rule.until && d > rule.until) return false;
  const n = rule.n || 1, months = (d.slice(0, 4) - day.slice(0, 4)) * 12 + (d.slice(5, 7) - day.slice(5, 7));
  return rule.f === 'd' ? (num(d) - num(day)) % n === 0
    : rule.f === 'w' ? rule.d.includes(dow(d)) && (num(weekOf(d)) - num(weekOf(day))) / 7 % n === 0
    : rule.f === 'm' ? d.slice(8) === day.slice(8) && months % n === 0
    : rule.f === 'y' ? d.slice(5) === day.slice(5) && (d.slice(0, 4) - day.slice(0, 4)) % n === 0 : false;
}

/* the lessons of a group: every week the same, but for the ones that were moved or cancelled */
export function lessons(g, from, to) {
  const out = [], moves = g.moves || [], moved = (d, t) => moves.some(m => m.day === d && (m.t || t) === t);
  for (let n = num(from), end = num(to); n <= end; n++) { const d = dayOf(n); for (const s of g.slots || []) if (s.d === dow(d) && !moved(d, s.t)) out.push({ day: d, t: s.t, m: s.m || 120 }); }
  for (const m of moves) if (m.to && m.to.day >= from && m.to.day <= to) out.push({ day: m.to.day, t: m.to.t, m: m.to.m || 120, was: { day: m.day, t: m.t } });
  return out.sort((a, b) => (a.day + a.t).localeCompare(b.day + b.t));
}

/* everything between two days, in order: [{ day, t, m, title, e | g, … }]. Something of one's own that begins together
   with a lesson of a group of the same academy is that lesson, written down twice: the group's stays */
export function spread({ events = [], groups = [] }, from, to) {
  const out = [];
  for (const e of events) {
    const long = e.t ? Math.ceil((toMin(e.t) + e.m) / 1440) - 1 : Math.ceil(e.m / 1440) - 1;      // how many days it runs into
    for (let n = num(from) - Math.max(0, long), end = num(to); n <= end; n++) { const d = dayOf(n); if (falls(e, d)) out.push({ key: e.id + d, day: d, t: e.t, m: e.m, title: e.title, academy_id: e.academy_id, mode: e.mode, link: e.link, e }); }
  }
  for (const g of groups) if (g.open !== false) for (const l of lessons(g, shift(from, -1), to)) if (l.day >= from || toMin(l.t) + l.m > 1440) out.push({ key: g.id + l.day + l.t, ...l, title: g.name, academy_id: g.academy_id ?? g.academy?.id ?? null, mode: g.link ? 'on' : '', link: g.link, g });
  const held = new Set(out.filter(o => o.g).map(o => o.day + o.t + o.academy_id)); for (const g of groups) if (g.open !== false) for (const m of g.moves || []) held.add(m.day + m.t + (g.academy_id ?? g.academy?.id ?? null));      // also where it would have been
  return out.filter(o => o.g || !o.academy_id || !held.has(o.day + o.t + o.academy_id)).sort((a, b) => a.day.localeCompare(b.day) || (a.t || '').localeCompare(b.t || '') || b.m - a.m);
}

/* the pieces of one day, side by side where they overlap: [{ o, from, to, col, cols }] in minutes.
   late: what begins in the evening runs on past midnight under its own day, and is not there again the next morning */
export function layout(list, day, late) {
  const here = [];
  for (const o of list) if (o.t) { const a = (num(o.day) - num(day)) * 1440 + toMin(o.t), b = a + o.m; if (b > 0 && a < 1440 && !(late && a < 0)) here.push({ o, from: Math.max(0, a), to: late ? b : Math.min(1440, b), col: 0, cols: 1 }); }
  here.sort((a, b) => a.from - b.from || b.to - a.to);
  let knot = [], end = -1;
  const close = () => { const n = Math.max(0, ...knot.map(x => x.col)) + 1; knot.forEach(x => { x.cols = n; }); knot = []; };
  for (const x of here) {
    if (x.from >= end) { close(); end = -1; }
    const busy = new Set(knot.filter(y => y.to > x.from).map(y => y.col)); while (busy.has(x.col)) x.col++;
    knot.push(x); end = Math.max(end, x.to);
  }
  close(); return here;
}

/* does it get in the way of something else? looks at the next half year, or at the one day */
export function clashes(e, all) {
  if (!e.t) return [];
  const until = e.rule ? [e.rule.until, shift(e.day, 182)].filter(Boolean).sort()[0] : e.day, mine = spread({ events: [{ ...e, id: 'new' }] }, e.day, until), found = new Map();
  const others = spread({ events: all.events.filter(x => x.id !== e.id), groups: all.groups }, shift(e.day, -1), shift(until, 1)).filter(o => o.t);
  const start = o => num(o.day) * 1440 + toMin(o.t);
  for (const a of mine) { const s = start(a); for (const b of others) { const r = start(b); if (r >= s + a.m) break; if (r + b.m > s && !found.has(b.e?.id || b.g.id)) found.set(b.e?.id || b.g.id, b); } if (found.size > 3) break; }
  return [...found.values()];
}

/* "Tu.A1.Online", "Du,B1,On", "Mo8 Off": which academy, and online or not. codes: what each academy is called in short */
export function readCode(title, academies) {
  const words = String(title).toLowerCase().split(/[^a-z0-9ء-ي+]+/).filter(Boolean), out = {};
  for (const w of words) {
    if (/^(on|online|اونلاين|أونلاين)$/.test(w)) out.mode ??= 'on'; else if (/^(off|offline|اوفلاين|أوفلاين)$/.test(w)) out.mode ??= 'off';
    const a = !out.academy_id && academies.find(a => !a.plain && [a.slug, a.name.toLowerCase(), ...String(a.codes || '').toLowerCase().split(/[\s,،]+/)].includes(w));
    if (a) out.academy_id = a.id;
  }
  return out;
}
