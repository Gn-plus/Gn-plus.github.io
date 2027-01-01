/* Medals a student earns on the platform, and the goal of the week. Worked out on this phone from what home() already gives:
   days of study, lessons done, quizzes, lessons attended. Nothing new is stored in the database. */

const DAYMS = 864e5, num = d => Math.round(Date.parse(d + 'T00:00:00Z') / DAYMS);

/* the longest run of days in a row, in a set of days 'YYYY-MM-DD' */
export function longest(days) {
  const all = [...new Set(days)].map(num).sort((a, b) => a - b); let best = 0, run = 0, was = null;
  for (const d of all) { run = was !== null && d === was + 1 ? run + 1 : 1; best = Math.max(best, run); was = d; }
  return best;
}

/* each medal: what it is, how it is earned, how far the student is */
const LIST = [
  { id: 'start', t: 'أول خطوة', how: 'ذاكر أول يوم على المنصة', ic: 'lesson', tone: 'blue', of: x => [x.days, 1] },
  { id: 'row3', t: '3 أيام ورا بعض', how: 'ذاكر 3 أيام ورا بعض', ic: 'calendar', tone: 'orange', of: x => [x.run, 3] },
  { id: 'row7', t: 'أسبوع كامل', how: 'ذاكر 7 أيام ورا بعض', ic: 'calendar', tone: 'orange', of: x => [x.run, 7] },
  { id: 'row30', t: 'شهر من غير ما تقطع', how: 'ذاكر 30 يوم ورا بعض', ic: 'calendar', tone: 'gold', of: x => [x.run, 30] },
  { id: 'hour1', t: 'أول ساعة', how: 'ذاكر ساعة على المنصة', ic: 'clock', tone: 'blue', of: x => [x.minutes, 60] },
  { id: 'hour10', t: '10 ساعات', how: 'ذاكر 10 ساعات على المنصة', ic: 'clock', tone: 'teal', of: x => [x.minutes, 600] },
  { id: 'hour50', t: '50 ساعة', how: 'ذاكر 50 ساعة على المنصة', ic: 'clock', tone: 'gold', of: x => [x.minutes, 3000] },
  { id: 'done1', t: 'أول درس', how: 'خلّص أول درس', ic: 'check', tone: 'blue', of: x => [x.done, 1] },
  { id: 'done10', t: '10 دروس', how: 'خلّص 10 دروس', ic: 'book', tone: 'teal', of: x => [x.done, 10] },
  { id: 'done50', t: '50 درس', how: 'خلّص 50 درس', ic: 'book', tone: 'gold', of: x => [x.done, 50] },
  { id: 'full', t: 'الدرجة النهائية', how: 'خد الدرجة كاملة في اختبار', ic: 'medal', tone: 'orange', of: x => [x.full, 1] },
  { id: 'quiz10', t: '10 اختبارات', how: 'حل 10 اختبارات', ic: 'report', tone: 'purple', of: x => [x.quizzes, 10] },
  { id: 'came10', t: '10 حصص', how: 'احضر 10 حصص', ic: 'video', tone: 'teal', of: x => [x.came, 10] },
  { id: 'always', t: 'ولا حصة فاتتك', how: 'احضر كل حصصك، 8 حصص على الأقل', ic: 'people', tone: 'gold', of: x => [x.lessons >= 8 && !x.missed ? 1 : 0, 1] },
  { id: 'course', t: 'خلّصت كورس', how: 'خلّص كل دروس كورس', ic: 'medal', tone: 'gold', of: x => [x.courses, 1] },
];

/* x: { studyDays: ['YYYY-MM-DD'], minutes, done, quizzes: [{s,n}], marks: ['p'|'l'|'a'], coursesDone } */
export function medals(x) {
  const q = x.quizzes || [], marks = x.marks || [];
  const y = { days: new Set(x.studyDays || []).size, run: longest(x.studyDays || []), minutes: x.minutes || 0, done: x.done || 0, quizzes: q.length, full: q.filter(z => z.n > 0 && z.s >= z.n).length,
    came: marks.filter(m => m !== 'a').length, lessons: marks.length, missed: marks.filter(m => m === 'a').length, courses: x.coursesDone || 0 };
  return LIST.map(({ of, ...b }) => { const [have, need] = of(y); return { ...b, have: Math.min(have, need), need, got: have >= need }; });
}

/* which medals are new since this phone last showed them, and keep them as seen */
const SEEN = who => 'gn:medals:' + who;
export function fresh(who, list) {
  let seen = null; try { seen = JSON.parse(localStorage.getItem(SEEN(who)) || 'null'); } catch {}
  const got = list.filter(b => b.got).map(b => b.id);
  if (!Array.isArray(seen)) { try { localStorage.setItem(SEEN(who), JSON.stringify(got)); } catch {} return []; }   // the first time: what was earned before is not news
  return list.filter(b => b.got && !seen.includes(b.id));
}
export function seen(who, list) { try { localStorage.setItem(SEEN(who), JSON.stringify(list.filter(b => b.got).map(b => b.id))); } catch {} }

/* the goal of the week in minutes, chosen on this phone */
export const GOALS = [60, 120, 180, 300];
const GOAL = who => 'gn:goal:' + who;
export function goal(who) { let v = 0; try { v = +localStorage.getItem(GOAL(who)); } catch {} return GOALS.includes(v) ? v : 120; }
export function setGoal(who, v) { try { localStorage.setItem(GOAL(who), String(v)); } catch {} }
