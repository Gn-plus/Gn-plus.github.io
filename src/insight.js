/* Reading a student's numbers: how they are doing now, what changed, what to do about it, and where they are heading.
   Plain rules over what the platform already keeps (days of study, lessons, quizzes, mistakes, attendance); nothing leaves the phone. */

const DAYMS = 864e5;
const num = d => Math.round(Date.parse(d + 'T00:00:00Z') / DAYMS);
const iso = n => new Date(n * DAYMS).toISOString().slice(0, 10);
const pct = q => q && q.n ? q.s / q.n : null;
const avg = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : null;
const hm = m => m < 60 ? `${m} دقيقة` : m % 60 ? `${Math.floor(m / 60)} س و${m % 60} د` : `${m / 60} ساعة`;

/* minutes in each of the last n days, oldest first */
export function daily(days, today, n = 14) {
  const t = num(today), m = new Map(); for (const d of days || []) m.set(d.day, (m.get(d.day) || 0) + (d.minutes || 0));
  return Array.from({ length: n }, (_, i) => { const day = iso(t - n + 1 + i); return { day, minutes: m.get(day) || 0 }; });
}
/* minutes in each of the last n weeks (7 days each, ending today), oldest first */
export function weekly(days, today, n = 12) {
  const t = num(today), w = Array(n).fill(0);
  for (const d of days || []) { const back = Math.floor((t - num(d.day)) / 7); if (back >= 0 && back < n) w[n - 1 - back] += d.minutes || 0; }
  return w;
}

/* one student, for the instructor and the office.
   days: [{day, minutes}] or null when this person may not see them; study: the student's records per lesson; marks: attendance, oldest first */
export function pupil({ days, study = [], marks = [], today }) {
  const t = num(today), hasDays = Array.isArray(days);
  const dl = hasDays ? daily(days, today, 14) : null, week = dl ? dl.slice(7).reduce((a, d) => a + d.minutes, 0) : null, before = dl ? dl.slice(0, 7).reduce((a, d) => a + d.minutes, 0) : null;
  const on7 = dl ? dl.slice(7).filter(d => d.minutes > 0).length : null;
  const last = [...(hasDays ? days.filter(d => d.minutes > 0).map(d => d.day + 'T12:00:00Z') : []), ...study.map(s => s.last_at).filter(Boolean)].sort().at(-1) || null;
  const idle = last ? Math.max(0, t - num(last.slice(0, 10))) : null;
  const quizzes = study.flatMap(s => s.quizzes || []).filter(q => q.n).sort((a, b) => (a.t || 0) - (b.t || 0));
  const score = avg(quizzes.map(pct)), half = Math.floor(quizzes.length / 2);
  const early = quizzes.length >= 4 ? avg(quizzes.slice(0, half).map(pct)) : null, late = quizzes.length >= 4 ? avg(quizzes.slice(half).map(pct)) : null;
  const miss = {}; for (const s of study) for (const [k, n] of Object.entries(s.misses || {})) miss[k] = (miss[k] || 0) + n;
  const misses = Object.entries(miss).sort((a, b) => b[1] - a[1]);
  const done = study.filter(s => s.finished || s.pct >= 1).length, minutes = study.reduce((a, s) => a + (s.minutes || 0), 0);
  const came = marks.length ? marks.filter(m => m !== 'a').length / marks.length : null, lastMarks = marks.slice(-3), missedRow = lastMarks.length === 3 && lastMarks.every(m => m === 'a');

  /* what the instructor could do, most pressing first */
  const tips = [], warn = [];
  if (idle == null) { warn.push('مدخلش يذاكر لسه'); tips.push('لسه مبدأش يذاكر على المنصة: ابعتله رسالة قصيرة فيها أول درس يبدأ بيه.'); }
  else if (idle >= 7) { warn.push(`مذاكرش من ${idle} يوم`); tips.push(`مذاكرش من ${idle} يوم: كلمة منك دلوقتي بتفرق، وممكن تديله درس قصير يرجع بيه.`); }
  if (missedRow) { warn.push('غاب آخر 3 حصص'); tips.push('غاب آخر 3 حصص ورا بعض: اسأله إيه اللي مانعه، وابعتله ملخص اللي فاته.'); }
  if (late != null && early != null && late < early - .12) { warn.push('نتايجه نزلت'); tips.push(`نتايجه نزلت من ${Math.round(early * 100)}% لـ ${Math.round(late * 100)}%: راجع معاه آخر درس قبل ما تكمّل.`); }
  if (score != null && score < .5) { warn.push('نتايجه ضعيفة'); if (!(late != null && late < early - .12)) tips.push(`متوسط اختباراته ${Math.round(score * 100)}%: خليه يعيد الدروس اللي خد فيها أقل من النص.`); }
  if (misses[0] && misses[0][1] >= 3) tips.push(`أكتر غلطة عنده «${misses[0][0]}» (${misses[0][1]} مرات): ابدأ الحصة الجاية بتمرين قصير عليها.`);
  if (week != null && before != null && before >= 30 && week < before / 2) tips.push(`مذاكرته قلّت: ${hm(week)} الأسبوع ده بدل ${hm(before)} اللي قبله.`);
  if (came != null && came < .6 && !missedRow) tips.push(`حضوره ${Math.round(came * 100)}%: اتفق معاه على ميعاد يناسبه أكتر.`);
  const good = [];
  if (late != null && early != null && late > early + .1) good.push(`نتايجه طلعت من ${Math.round(early * 100)}% لـ ${Math.round(late * 100)}%`);
  if (on7 != null && on7 >= 5) good.push(`ذاكر ${on7} أيام من آخر 7`);
  if (score != null && score >= .85) good.push(`متوسط اختباراته ${Math.round(score * 100)}%`);
  if (week != null && before != null && week >= 60 && week > before * 1.3) good.push('مذاكرته زادت عن الأسبوع اللي قبله');
  if (!tips.length && good.length) tips.push(`ماشي كويس (${good[0]}): قولّه كده، الكلمة الحلوة بتكمّله.`);

  const risk = (idle == null || idle >= 10) || missedRow || (score != null && score < .45);
  const state = risk ? 'risk' : warn.length ? 'watch' : 'good';
  return { state, week, before, on7, idle, last, score, early, late, misses: misses.slice(0, 3), done, minutes, came, marks: marks.length, quizzes: quizzes.length, tips: tips.slice(0, 3), warn, good, daily: dl };
}
/* the same reading, said to the student: one or two things to do today, never a scolding */
export function mine(r) {
  const out = [];
  if (r.idle == null) out.push(['book', 'ابدأ بأول درس النهارده: 10 دقايق بس كفاية تبدأ بيها.']);
  else if (r.idle >= 3) out.push(['book', `آخر مرة ذاكرت كانت من ${r.idle} يوم: درس قصير النهارده يرجّعك على الطريق.`]);
  if (r.late != null && r.early != null && r.late < r.early - .12) out.push(['again', `نتايجك نزلت شوية (${Math.round(r.late * 100)}% بعد ${Math.round(r.early * 100)}%): عيد آخر درس قبل ما تكمّل.`]);
  else if (r.score != null && r.score < .5) out.push(['again', 'عيد الدروس اللي جبت فيها أقل من النص، الإعادة بتفرق.']);
  if (r.misses[0] && r.misses[0][1] >= 3) out.push(['alert', `أكتر حاجة بتغلط فيها «${r.misses[0][0]}»: راجعها في «تقدمي» تحت «محتاج تراجع».`]);
  if (r.marks >= 3 && r.came != null && r.came < .6) out.push(['calendar', 'حضور الحصص بيختصر عليك نص المذاكرة: حاول متفوّتش الحصة الجاية.']);
  if (!out.length) {
    if (r.on7 != null && r.on7 >= 5) out.push(['medal', `ذاكرت ${r.on7} أيام من آخر 7: كمّل كده.`]);
    else if (r.late != null && r.early != null && r.late > r.early + .1) out.push(['medal', `نتايجك طلعت من ${Math.round(r.early * 100)}% لـ ${Math.round(r.late * 100)}%: تعبك باين.`]);
    else if (r.score != null && r.score >= .85) out.push(['medal', `متوسط اختباراتك ${Math.round(r.score * 100)}%: مستواك حلو.`]);
  }
  return out.slice(0, 2);
}
/* a ready message from the instructor to the student, fitting how they are doing; the instructor reads it and sends it, or not */
export function nudge(r, name) {
  const hi = `أهلًا يا ${name}، `;
  if (r.idle == null) return hi + 'لسه مشفتكش بتذاكر على المنصة. ابدأ بأول درس النهارده، 10 دقايق بس، ولو فيه حاجة واقفة قدامك قولّي.';
  if (r.idle >= 7) return hi + `وحشتنا على المنصة من ${r.idle} يوم. خد درس قصير النهارده ترجع بيه، ولو فيه حاجة مانعاك قولّي نحلها سوا.`;
  if (r.late != null && r.early != null && r.late < r.early - .12) return hi + 'لاحظت إن نتايج آخر اختبارات نزلت شوية. عيد آخر درس على مهلك، ولو فيه نقطة مش واضحة ابعتهالي قبل الحصة.';
  if (r.misses[0] && r.misses[0][1] >= 3) return hi + `خلينا نركز الأسبوع ده على «${r.misses[0][0]}»، دي أكتر حاجة بتقع فيها. هنعمل عليها تمرين في الحصة الجاية، وراجعها قبلها لو تقدر.`;
  if (r.good.length) return hi + `شايف تعبك، ${r.good[0]}. كمّل كده، إنت ماشي صح.`;
  return hi + 'إزيك؟ لو فيه أي حاجة في الدروس محتاج تسأل عليها أنا موجود.';
}
/* the analysis as a sheet for Excel or Google Sheets: one row a student, the same reading as the page */
export function csv(rows) {
  const q = v => { const t = v == null ? '' : String(v); return /[",;\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }, p100 = x => x == null ? '' : Math.round(x * 100);
  const head = ['الطالب', 'الكود', 'المجموعة', 'الحالة', 'دقايق آخر 7 أيام', 'دقايق الـ7 أيام اللي قبلها', 'أيام مذاكرة من آخر 7', 'آخر مذاكرة من كام يوم', 'متوسط الاختبارات %', 'الحضور %', 'دروس خلصها', 'أكتر غلطات', 'النصيحة'];
  const body = rows.map(({ p, g, r }) => [p.name, p.code, g?.name, STATE[r.state][0], r.week, r.before, r.on7, r.idle, p100(r.score), p100(r.came), r.done, r.misses.map(m => `${m[0]} (${m[1]})`).join('، '), r.tips[0]]);
  return '\ufeff' + [head, ...body].map(l => l.map(q).join(',')).join('\r\n');
}
export const STATE = { good: ['ماشي تمام', 'good'], watch: ['محتاج متابعة', 'wait'], risk: ['محتاج مساعدة', 'bad'] };

/* a whole group: the mistakes many students share, and one word on where to start */
export function group(list) {
  const miss = new Map();
  for (const x of list) for (const [k, n] of x.r.misses) { const m = miss.get(k) || { k, n: 0, who: 0 }; m.n += n; m.who++; miss.set(k, m); }
  const shared = [...miss.values()].filter(m => m.who >= 2).sort((a, b) => b.who - a.who || b.n - a.n);
  const count = s => list.filter(x => x.r.state === s).length;
  const tips = [];
  if (shared[0]) tips.push(`«${shared[0].k}» غلطة عند ${shared[0].who} طلبة: تستاهل جزء من الحصة الجاية للمجموعة كلها.`);
  if (count('risk')) tips.push(`${count('risk')} محتاجين مساعدة: ابدأ بيهم النهارده.`);
  return { good: count('good'), watch: count('watch'), risk: count('risk'), shared: shared.slice(0, 4), tips };
}

/* the student's own road: then and now, and where this pace leads.
   days: own days of study; lessons: [{course, done, at}] per lesson; quizzes with t; courses: [{id, title, total, done}] */
export function journey({ days = [], quizzes = [], finished = [], courses = [], today }) {
  const t = num(today);
  const studied = days.filter(d => d.minutes > 0), first = studied.map(d => d.day).sort()[0] || null;
  const span = first ? t - num(first) + 1 : 0;
  const part = (from, to) => studied.filter(d => { const x = t - num(d.day); return x >= from && x < to; });
  const recent = part(0, 30), older = span > 45 ? part(span - 30 > 30 ? span - 30 : 30, span) : [];
  const then = older.length ? { minutes: older.reduce((a, d) => a + d.minutes, 0), days: older.length } : null;
  const now = { minutes: recent.reduce((a, d) => a + d.minutes, 0), days: recent.length };
  const q = quizzes.filter(x => x.n).sort((a, b) => (a.t || 0) - (b.t || 0)), k = Math.min(5, Math.floor(q.length / 2));
  const scores = k >= 2 ? { then: avg(q.slice(0, k).map(pct)), now: avg(q.slice(-k).map(pct)) } : null;
  /* pace: lessons finished in the last 28 days, per week */
  const lately = finished.filter(at => at && t - num(at.slice(0, 10)) < 28).length, pace = lately / 4;
  const ahead = courses.filter(c => c.total > 0 && c.done < c.total).map(c => {
    const left = c.total - c.done, weeks = pace > 0 ? Math.ceil(left / pace) : null;
    return { ...c, left, weeks, by: weeks != null ? iso(t + weeks * 7) : null };
  });
  const words = [];
  if (then && now.minutes > then.minutes) words.push(`بتذاكر دلوقتي ${hm(now.minutes)} في الشهر، بعد ما كنت ${hm(then.minutes)} في أول شهر ليك.`);
  if (scores && scores.now > scores.then + .05) words.push(`نتايجك طلعت من ${Math.round(scores.then * 100)}% لـ ${Math.round(scores.now * 100)}%.`);
  if (pace > 0) words.push(`بتخلّص حوالي ${pace >= 1 ? Math.round(pace) : 'درس كل ' + Math.round(1 / pace)} ${pace >= 1 ? (Math.round(pace) === 1 ? 'درس' : 'دروس') : 'أسابيع'} في الأسبوع.`);
  return { first, span, then, now, scores, pace, ahead, weeks: weekly(days, today, 12), words };
}
