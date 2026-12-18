/* The arithmetic of the calendar, on its own: node test/agenda.test.mjs
   The same rule lives in the database as app.falls(); db.test.mjs lays the two side by side. */
import { build } from 'esbuild';
const out = await build({ stdin: { contents: "export * from './src/agenda.js'; export * from './src/ics.js'", resolveDir: new URL('..', import.meta.url).pathname }, bundle: true, format: 'esm', write: false });
const { num, dayOf, shift, dow, weekOf, toMin, toClock, monthShift, falls, lessons, spread, layout, clashes, readCode, parse, fromIcs } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].contents).toString('base64'));

let good = 0; const bad = [];
const is = (name, a, b) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x === y) good++; else bad.push(`${name}\n     got ${x}\n  wanted ${y}`); };

/* ---- days ---- */
is('a day there and back', [dayOf(num('2026-12-18')), shift('2026-02-28', 1), shift('2028-02-28', 1), shift('2027-01-01', -1)], ['2026-12-18', '2026-03-01', '2028-02-29', '2026-12-31']);
is('the days of the week', ['2026-12-18', '2026-12-19', '2026-12-20'].map(dow), [5, 6, 0]);
is('a week begins on Saturday', ['2026-12-18', '2026-12-19', '2026-12-25'].map(weekOf), ['2026-12-12', '2026-12-19', '2026-12-19']);
is('months', [monthShift('2026-12-18', 1), monthShift('2026-01-31', -1), monthShift('2026-12-18', 13)], ['2027-01-01', '2025-12-01', '2028-01-01']);
is('clocks', [toMin('00:05'), toMin('23:59'), toClock(5), toClock(1500), toClock(-30)], [5, 1439, '00:05', '01:00', '23:30']);

/* ---- what happens on a day ---- */
const days = (e, from, n) => Array.from({ length: n }, (_, i) => shift(from, i)).filter(d => falls(e, d)), E = (day, rule, more) => ({ id: 'e', title: 'x', day, t: '10:00', m: 60, rule, skip: [], academy_id: null, ...more });
is('once', days(E('2026-12-18', null), '2026-12-01', 60), ['2026-12-18']);
is('every two days', days(E('2026-12-18', { f: 'd', n: 2 }), '2026-12-15', 10), ['2026-12-18', '2026-12-20', '2026-12-22', '2026-12-24']);
is('on two days a week, never before the first', days(E('2026-12-20', { f: 'w', n: 1, d: [0, 6] }), '2026-12-12', 16), ['2026-12-20', '2026-12-26', '2026-12-27']);
is('every other week', days(E('2026-12-19', { f: 'w', n: 2, d: [3, 6] }), '2026-12-19', 22), ['2026-12-19', '2026-12-23', '2027-01-02', '2027-01-06']);
is('until a day, and not on a day that is left out', days(E('2026-12-01', { f: 'w', n: 1, d: [2], until: '2026-12-22' }, { skip: ['2026-12-08'] }), '2026-12-01', 40), ['2026-12-01', '2026-12-15', '2026-12-22']);
is('the 31st only in months that have one', days(E('2026-12-31', { f: 'm', n: 1 }), '2026-12-31', 120), ['2026-12-31', '2027-01-31', '2027-03-31']);
is('every year', days(E('2026-02-28', { f: 'y', n: 1 }), '2026-01-01', 800), ['2026-02-28', '2027-02-28', '2028-02-28']);

/* ---- groups ---- */
const g = { id: 'g', name: 'Avond', academy_id: 'A', open: true, link: '', slots: [{ d: 6, t: '19:00', m: 90 }, { d: 1, t: '19:00', m: 90 }], moves: [{ day: '2026-12-19', t: '19:00', to: { day: '2026-12-20', t: '18:00', m: 60 } }, { day: '2026-12-21', t: '19:00', to: null }] };
is('a lesson that moved and one that fell out', lessons(g, '2026-12-19', '2026-12-28'), [{ day: '2026-12-20', t: '18:00', m: 60, was: { day: '2026-12-19', t: '19:00' } }, { day: '2026-12-26', t: '19:00', m: 90 }, { day: '2026-12-28', t: '19:00', m: 90 }]);
const s = spread({ events: [E('2026-12-19', { f: 'w', n: 1, d: [6, 1] }, { t: '19:00', academy_id: 'A', title: 'twice' }), E('2026-12-25', null, { id: 'n', t: '23:00', m: 120 }), E('2026-12-24', null, { id: 'v', t: null, m: 4320 })], groups: [g] }, '2026-12-19', '2026-12-28');
is('a lesson that is written down twice shows once, and not where it was moved away from', s.map(o => `${o.day} ${o.t} ${o.g ? 'g' : o.e.id}`), ['2026-12-20 18:00 g', '2026-12-24 null v', '2026-12-25 23:00 n', '2026-12-26 19:00 g', '2026-12-28 19:00 g']);
is('one that began before is still there', spread({ events: [E('2026-12-24', null, { t: null, m: 4320 }), E('2026-12-25', null, { id: 'n', t: '23:00', m: 120 })] }, '2026-12-26', '2026-12-26').map(o => o.day), ['2026-12-24', '2026-12-25']);
const L = layout([E('2026-12-19', null, { id: 'a', t: '10:00', m: 120 }), E('2026-12-19', null, { id: 'b', t: '11:00', m: 30 }), E('2026-12-19', null, { id: 'c', t: '11:30', m: 60 }), E('2026-12-19', null, { id: 'd', t: '13:00', m: 60 }), E('2026-12-18', null, { id: 'z', t: '23:30', m: 60 })], '2026-12-19');
is('side by side where they overlap', L.map(x => [x.o.id, x.from, x.to, x.col, x.cols]), [['z', 0, 30, 0, 1], ['a', 600, 720, 0, 2], ['b', 660, 690, 1, 2], ['c', 690, 750, 1, 2], ['d', 780, 840, 0, 1]]);
const L2 = d => layout([E('2026-12-19', null, { id: 'a', t: '10:00', m: 120 }), E('2026-12-18', null, { id: 'z', t: '23:30', m: 60 })], d, true).map(x => [x.o.id, x.from, x.to]);
is('an evening that runs past midnight stays in one piece in the week', [L2('2026-12-18'), L2('2026-12-19')], [[['z', 1410, 1470]], [['a', 600, 720]]]);
const all = { events: [E('2026-12-01', { f: 'w', n: 1, d: [6] }, { id: 'w', t: '12:00', m: 120 }), E('2026-12-18', null, { id: 'n', t: '23:30', m: 60 })], groups: [g] };
is('what it gets in the way of', [clashes(E('2026-12-12', { f: 'w', n: 1, d: [6] }, { id: 'new', t: '13:59', m: 30 }), all), clashes(E('2026-12-12', null, { id: 'new', t: '14:00', m: 30 }), all), clashes(E('2026-12-19', null, { id: 'new', t: '00:15', m: 30 }), all), clashes(E('2026-12-12', null, { id: 'w', t: '12:00' }), all)].map(l => l.map(o => o.e?.id || o.g.id)), [['w'], [], ['n'], []]);

/* ---- names ---- */
const ac = [{ id: 'P', plain: true, slug: 'student', name: 'عاديين', codes: '' }, { id: 'T', slug: 'tulp', name: 'Tulp', codes: 'tu' }, { id: 'D', slug: 'duin', name: 'Duin', codes: 'du' }, { id: 'M', slug: 'molen', name: 'Molen', codes: 'mo8 mol8' }];
is('what a title says', ['Tu.A1.Online', 'Du,B1,On', 'B1,DUIN,ON', 'Mo8 Off', 'Mol8 A2', 'A1 Man-Dond 10a-12p', 'student', 'turn off the light', 'حصة tulp أونلاين'].map(t => readCode(t, ac)), [{ academy_id: 'T', mode: 'on' }, { academy_id: 'D', mode: 'on' }, { academy_id: 'D', mode: 'on' }, { academy_id: 'M', mode: 'off' }, { academy_id: 'M' }, {}, {}, { mode: 'off' }, { academy_id: 'T', mode: 'on' }]);

/* ---- a calendar from elsewhere ---- */
const ics = list => 'BEGIN:VCALENDAR\r\n' + list.map(x => `BEGIN:VEVENT\r\n${x.trim().split('\n').map(l => l.trim()).join('\r\n')}\r\nEND:VEVENT\r\n`).join('') + 'END:VCALENDAR', take = (list, today = '2026-12-18') => { const r = fromIcs(parse(ics(list)), ac, today); return Object.assign(r.map(x => x), { lost: r.lost }); }, pick = (r, ...k) => r.map(x => k.map(y => x[y]));
let r = take([`DTSTART;TZID=Africa/Cairo:20261003T110000
DTEND;TZID=Africa/Cairo:20261003T130000
RRULE:FREQ=WEEKLY;BYDAY=SA,SU
EXDATE;TZID=Africa/Cairo:20261220T110000
UID:a@g
SUMMARY:Tu.A1.Online
DESCRIPTION:Join https://us02web.zoom.us/j/123?pwd=a<br>bring the book\\, please
BEGIN:VALARM
ACTION:DISPLAY
TRIGGER:-P0DT0H30M0S
END:VALARM`, `DTSTART;TZID=Africa/Cairo:20261219T160000
DTEND;TZID=Africa/Cairo:20261219T180000
UID:a@g
RECURRENCE-ID;TZID=Africa/Cairo:20261219T110000
SUMMARY:Tu.A1.Online`]);
is('a row of lessons, with one left out and one moved', [pick(r, 'title', 'academy_id', 'day', 't', 'm', 'mode', 'link', 'alarm', 'rule', 'skip')[0], pick(r, 'day', 't', 'rule', 'uid')[1], r[0].note], [['Tu.A1.Online', 'T', '2026-10-03', '11:00', 120, 'on', 'https://us02web.zoom.us/j/123?pwd=a', 30, { f: 'w', n: 1, d: [0, 6] }, ['2026-12-19', '2026-12-20']], ['2026-12-19', '16:00', null, 'a@g 2026-12-19'], 'Join https://us02web.zoom.us/j/123?pwd=a\nbring the book, please']);
is('a clock in another zone, and summer time', pick(take([`DTSTART:20261221T160000Z\nDTEND:20261221T180000Z\nUID:u1\nSUMMARY:z`, `DTSTART;TZID=Europe/Amsterdam:20270701T160000\nDURATION:PT1H30M\nUID:u2\nSUMMARY:ams`, `DTSTART:20261222T090000\nDTEND:20261222T100000\nUID:u3\nSUMMARY:floating`]), 'title', 'day', 't', 'm'), [['z', '2026-12-21', '18:00', 120], ['floating', '2026-12-22', '09:00', 60], ['ams', '2027-07-01', '17:00', 90]]);
is('so many times, then no more', take([`DTSTART;TZID=Africa/Cairo:20261214T180000\nDTEND;TZID=Africa/Cairo:20261214T200000\nRRULE:FREQ=WEEKLY;COUNT=6;BYDAY=MO,TH\nUID:c\nSUMMARY:six`])[0].rule, { f: 'w', n: 1, d: [1, 4], until: '2026-12-31' });
is('whole days', pick(take([`DTSTART;VALUE=DATE:20270101\nDTEND;VALUE=DATE:20270103\nUID:v\nSUMMARY:vrij`]), 'day', 't', 'm'), [['2027-01-01', null, 2880]]);
is('what is over stays behind, what still runs comes along', pick(take([`DTSTART:20200101T100000\nDTEND:20200101T110000\nUID:o1\nSUMMARY:old`, `DTSTART:20200101T100000\nDTEND:20200101T110000\nRRULE:FREQ=DAILY;UNTIL=20210101T000000Z\nUID:o2\nSUMMARY:old row`, `DTSTART:20200101T100000\nDTEND:20200101T110000\nRRULE:FREQ=YEARLY\nUID:o3\nSUMMARY:birthday`, `DTSTART:20261218T080000\nDTEND:20261218T090000\nUID:o4\nSUMMARY:today`]), 'title'), [['birthday'], ['today']]);
r = take([`DTSTART;TZID=Africa/Cairo:20261214T100000\nDURATION:PT1H\nRRULE:FREQ=MONTHLY;BYDAY=2MO\nUID:m\nSUMMARY:second monday`, `DTSTART:20261225T100000\nDTEND:20261225T110000\nUID:ok\nSTATUS:CANCELLED\nSUMMARY:off`]); is('a repeat we cannot do is counted, not guessed', [r.length, r.lost], [0, 1]);
is('a line that was folded, a title that is missing', pick(take(['DTSTART:20261225T100000\nUID:f\nSUMMARY:a long ti', 'DTSTART:20261226T100000\nUID:n']), 'title', 'm'), [['a long ti', 60], ['من غير عنوان', 60]]);
is('folded lines are put together', parse('BEGIN:VEVENT\r\nSUMMARY:one\r\n  two\r\nEND:VEVENT')[0].SUMMARY[0][0], 'one two');

console.log(bad.length ? bad.map(x => '  FAIL ' + x).join('\n') : '  all fine'); console.log(`${good} of ${good + bad.length} checks passed`); process.exit(+!!bad.length);
