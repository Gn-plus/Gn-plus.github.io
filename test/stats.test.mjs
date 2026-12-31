/* node test/stats.test.mjs   The office's statistics, worked out from what the office has loaded. */
import { build } from 'esbuild';
import { rmSync } from 'node:fs';
globalThis.window = globalThis; globalThis.matchMedia = () => ({ matches: false, addEventListener() {} }); globalThis.document = { documentElement: { dataset: {} }, createElement: () => ({ content: {} }) }; globalThis.localStorage = { getItem: () => null, setItem() {} };
const out = new URL('./.stats.mjs', import.meta.url).pathname;
await build({ entryPoints: [new URL('../src/stats.js', import.meta.url).pathname], outfile: out, bundle: true, format: 'esm', loader: { '.svg': 'text', '.txt': 'text' }, logLevel: 'error' });
const { figures, sheetOf, standing } = await import(out); rmSync(out);
let n = 0, bad = 0; const check = (what, ok, more = '') => { n++; if (!ok) { bad++; console.log('FAIL', what, more); } };
const day = k => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() + k); return d.toISOString().slice(0, 10); }, hour = 36e5;
const S = {
  people: [
    { id: 'a', code: '4821', name: 'Amal, "A"', kind: 'student', status: 'active', seen_at: new Date(Date.now() - hour).toISOString(), level: 'A1' },
    { id: 'b', name: 'Bassem', kind: 'student', status: 'active', seen_at: new Date(Date.now() - 10 * 24 * hour).toISOString() },
    { id: 'c', name: 'Camilia', kind: 'student', status: 'active', seen_at: null },
    { id: 'd', name: 'Dina', kind: 'student', status: 'left', seen_at: null },
  ],
  days: [{ person_id: 'a', day: day(0), minutes: 20 }, { person_id: 'a', day: day(-1), minutes: 10 }, { person_id: 'b', day: day(-9), minutes: 15 }, { person_id: 'x', day: day(0), minutes: 99 }],
  study: [
    { person_id: 'a', file_id: 'f1', opens: 3, minutes: 30, finished: true, quizzes: [{ s: 8, n: 10 }], misses: { 'النفي': 3, 'الماضي': 1 } },
    { person_id: 'b', file_id: 'f1', opens: 1, minutes: 5, pct: .4, quizzes: [{ s: 4, n: 10 }], misses: { 'النفي': 1 } },
    { person_id: 'a', file_id: 'f2', opens: 1, minutes: 2, quizzes: [], misses: {} },
  ],
  sessions: [{ group_id: 'g', day: day(-2), att: { a: 'p', b: 'a', c: 'l' } }, { group_id: 'g', day: day(-60), att: { a: 'a' } }],
  spent: { a: { 30: 50, 90: 80 }, b: { 30: 15, 90: 15 } },
};
const f = figures(S, ['a', 'b', 'c', 'd']);
check('active students', f.active === 3, f.active);
check('came in this week', f.seen7 === 1);
check('studied this week, and only the chosen students count', f.studied7 === 1 && f.week === 30, [f.studied7, f.week]);
check('the week before', f.before === 15, f.before);
check('quizzes on average', Math.abs(f.score - .6) < 1e-9, f.score);
check('attendance of the last 30 days', Math.abs(f.attendance - 2 / 3) < 1e-9, f.attendance);
check('fourteen days, today last', f.daily.length === 14 && f.daily[13].day === day(0) && f.daily[13].minutes === 20 && f.daily[13].people === 1, JSON.stringify(f.daily[13]));
check('the way in, step by step', JSON.stringify(f.funnel.map(x => x[1])) === '[3,2,1,1,1]', JSON.stringify(f.funnel));
check('the most frequent mistake first, with who made it', f.mistakes[0].k === 'النفي' && f.mistakes[0].n === 4 && f.mistakes[0].who.size === 2 && f.mistakes[0].who.get('a') === 3);
check('lessons: students, finished, quizzes', f.lessons[0].id === 'f1' && f.lessons[0].people === 2 && f.lessons[0].done === 1 && Math.abs(f.lessons[0].score - .6) < 1e-9);
check('who did not come in for a week', f.quiet === 2);
check('one group only', figures(S, ['b']).active === 1 && figures(S, ['b']).week === 0);
const csv = sheetOf(f, p => p.id === 'a' ? 'هولندي مسائي' : '');
check('the sheet: a header and a line per student', csv.startsWith('\ufeff') && csv.split('\r\n').length === 5);
check('the sheet: a name with a comma and quotes stays one cell', csv.includes('"Amal, ""A"""'));
check('the sheet: minutes, results, attendance', csv.split('\r\n')[1].endsWith(',50,1,80,50'), csv.split('\r\n')[1]);
check('the sheet: the code first', csv.split('\r\n')[1].startsWith('4821,'), csv.split('\r\n')[1]);
const me = standing(S, 'a', ['a', 'b', 'c']);
check('one student: study this week, this month, lessons', me.week === 30 && me.month === 50 && me.done === 1 && me.opened === 2, JSON.stringify([me.week, me.month, me.done, me.opened]));
check('one student: days in a row, today included', me.streak === 2, me.streak);
check('one student: first in study among the group', me.place === 1 && me.of === 3, [me.place, me.of]);
check('one student: the group\'s quiz average without them', Math.abs(me.peers - .4) < 1e-9 && Math.abs(me.score - .8) < 1e-9, [me.peers, me.score]);
check('one student: attendance', me.came === .5, me.came);
check('alone, no place', standing(S, 'b', ['b']).place === 0);
console.log(`${n - bad} of ${n} statistics checks passed`); if (bad) process.exit(1);
