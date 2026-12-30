/* node test/ical.test.mjs   The lessons as a file for the phone's own calendar, read back the way the platform reads Google's. */
import { build } from 'esbuild';
import { rmSync } from 'node:fs';

globalThis.window = globalThis; globalThis.matchMedia = () => ({ matches: false, addEventListener() {} }); globalThis.document = { documentElement: { dataset: {} }, createElement: () => ({ content: {} }) };
const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } };
const out = new URL('./.ical.mjs', import.meta.url).pathname;
await build({ stdin: { contents: "export * from './src/ical.js'; export { parse, fromIcs } from './src/ics.js';", resolveDir: new URL('..', import.meta.url).pathname }, outfile: out, bundle: true, format: 'esm', loader: { '.svg': 'text', '.txt': 'text' }, logLevel: 'error' });
const { calendarFile, googleLink, weekly, changed, parse, fromIcs } = await import(out); rmSync(out);
let n = 0, bad = 0; const check = (what, ok, more = '') => { n++; if (!ok) { bad++; console.log('FAIL', what, more); } };

const now = new Date('2026-12-30T10:00:00'), iso = d => d.toISOString().slice(0, 10);
const groups = [
  { id: 'g1', name: 'هولندي A1, مسائي; الجروب', instructor: 'ريهام', link: 'https://zoom.us/j/123', slots: [{ d: 1, t: '19:00', m: 120 }, { d: 4, t: '23:00', m: 90 }], moves: [{ day: '2027-01-04', t: '19:00', to: { day: '2027-01-05', t: '18:00', m: 120 } }, { day: '2027-01-07', t: '23:00', to: null }, { day: '2026-12-01', t: '19:00', to: null }] },
  { id: 'g2', name: 'Deutsch B1', slots: [{ d: 6, t: '13:00' }], moves: [] },
  { id: 'g3', name: 'no times yet', slots: [], moves: [] },
];
const f = calendarFile(groups, now), lines = f.split('\r\n');
check('lines end in CRLF', f.endsWith('\r\n') && !/[^\r]\n/.test(f));
check('no line longer than 75 octets', lines.every(l => new TextEncoder().encode(l).length <= 75), lines.find(l => new TextEncoder().encode(l).length > 75));
const opened = {}; let ok = true; for (const l of lines) { const m = /^(BEGIN|END):(\w+)$/.exec(l); if (m) { opened[m[2]] = (opened[m[2]] || 0) + (m[1] === 'BEGIN' ? 1 : -1); if (opened[m[2]] < 0) ok = false; } }
check('every BEGIN has its END', ok && Object.values(opened).every(v => v === 0), JSON.stringify(opened));
const ev = parse(f);
check('three weekly lessons and one moved lesson', ev.length === 4, ev.length);
check('every lesson rings 30 minutes before', ev.every(e => e.alarms[0] === '-PT30M'));
check('commas and semicolons in a name are escaped', f.includes('هولندي A1\\, مسائي\\; الجروب'));
check('the link to the lesson goes with it', ev.filter(e => e.UID[0][0].startsWith('g1')).every(e => e.DESCRIPTION[0][0].includes('https://zoom.us/j/123')));
const back = fromIcs(ev, [], '2026-12-30'), weeklyOnes = back.filter(r => r.rule);
check('read back: three weekly lessons on the right days', weeklyOnes.length === 3 && weeklyOnes.map(r => r.rule.d.join()).sort().join('|') === '1|4|6', JSON.stringify(weeklyOnes.map(r => r.rule)));
check('read back: starting on or after today, on their own weekday', weeklyOnes.every(r => r.day >= '2026-12-30' && new Date(r.day + 'T12:00:00').getDay() === r.rule.d[0]), JSON.stringify(weeklyOnes.map(r => [r.day, r.rule.d])));
check('read back: times and lengths', JSON.stringify(weeklyOnes.map(r => [r.t, r.m]).sort()) === JSON.stringify([['13:00', 120], ['19:00', 120], ['23:00', 90]]), JSON.stringify(weeklyOnes.map(r => [r.t, r.m])));
const mon = weeklyOnes.find(r => r.t === '19:00'), thu = weeklyOnes.find(r => r.t === '23:00');
check('a moved lesson is left out on its old day', mon.skip.includes('2027-01-04') && !mon.skip.includes('2026-12-01'), JSON.stringify(mon.skip));
check('a cancelled lesson is left out', thu.skip.includes('2027-01-07'), JSON.stringify(thu.skip));
check('and the moved one stands on its new day', back.some(r => !r.rule && r.day === '2027-01-05' && r.t === '18:00'));
check('a lesson that ends after midnight ends the next day', /DTEND;TZID=Africa\/Cairo:20261231T003000|DTEND;TZID=Africa\/Cairo:2027\d{4}T003000/.test(f.replace(/\r\n /g, '')), f.match(/DTEND[^\r]*T0030\d\d/));
check('Cairo with its summer time', f.includes('TZID:Africa/Cairo') && f.includes('BYDAY=-1FR') && f.includes('BYDAY=-1TH'));
check('a group without times gives nothing', weekly([groups[2]]).length === 0);
const g = new URL(googleLink(weekly(groups)[0])), p = g.searchParams;
check('Google: a new event that repeats every week, in Cairo', g.host === 'calendar.google.com' && p.get('action') === 'TEMPLATE' && /^RRULE:FREQ=WEEKLY;BYDAY=(MO|TH|SA)$/.test(p.get('recur')) && p.get('ctz') === 'Africa/Cairo' && /^\d{8}T\d{6}\/\d{8}T\d{6}$/.test(p.get('dates')), g.href);
/* a change of the weekly times is noticed, a moved lesson is not */
store['gn:cal:me'] = JSON.stringify(groups.filter(g => g.slots.length).map(g => [g.id, g.slots.map(s => [s.d, s.t, s.m || 120])]).sort());
check('nothing changed', !changed('me', groups));
check('a moved lesson is no change of the week', !changed('me', groups.map(g => ({ ...g, moves: [] }))));
check('another hour is', changed('me', groups.map(g => g.id === 'g2' ? { ...g, slots: [{ d: 6, t: '14:00' }] } : g)));
check('never added: nothing to say', !changed('other', groups));
console.log(`${n - bad} of ${n} calendar checks passed`); if (bad) process.exit(1);
