/* Who needs a word from us? The same few signs for the office and for an instructor: staying away, not opening the platform,
   and results that go down. Every sign brings its own message for WhatsApp, which is only a beginning: it can be changed there. */
import { h, first, count, link, wa, icon, avatar, nm, DAY, plus } from './ui.js';
import { mistakes } from './shared.js';

const missed = n => count(n, 'حصة', 'حصتين', 'حصص', 'حصة'), daysOf = n => count(n, 'يوم', 'يومين', 'أيام', 'يوم');
/* marks: the lessons of one person, oldest first, [mark, …] · seen: the last visit, null for never, undefined when that is not known · study: what was done in the files */
export function signs({ marks = [], login, seen, since, study = [] }) {
  const out = []; let away = 0; for (let i = marks.length - 1; i >= 0 && marks[i] === 'a'; i--) away++;
  if (away >= 2) out.push({ k: 'away', n: away, t: `غياب آخر ${missed(away)} ورا بعض` });
  if (login && seen !== undefined) {
    const n = Math.floor((Date.now() - new Date(seen || since || Date.now())) / DAY);
    if (n >= 7) out.push({ k: 'quiet', n, t: seen ? `من غير دخول من ${daysOf(n)}` : 'الحساب جاهز ولسه متفتحش' });
  }
  const last = study.flatMap(s => s.quizzes || []).filter(q => q.n).sort((a, b) => (b.t || 0) - (a.t || 0)).slice(0, 3), avg = last.length ? last.reduce((a, q) => a + q.s / q.n, 0) / last.length : 1;
  if (last.length >= 2 && avg < .55) out.push({ k: 'low', n: Math.round(avg * 100), t: `آخر نتايج ${Math.round(avg * 100)}%` });
  return out;
}
const weight = s => s.reduce((a, x) => a + ({ away: 40 + x.n, quiet: 10 + Math.min(20, x.n), low: 30 })[x.k], 0);
export const byNeed = list => list.filter(x => x.signs.length).sort((a, b) => weight(b.signs) - weight(a.signs));
export function letter(name, list, study = []) {
  const me = `أهلًا يا ${first(name)}، `, has = k => list.some(s => s.k === k), hard = mistakes(study).slice(0, 2).map(x => x[0]);
  if (has('away')) return me + 'وحشتنا في الحصص اللي فاتت. كله تمام؟ لو فيه حاجة فاتتك قولّنا وهنعوّضها سوا.';
  if (has('low')) return me + `شفنا نتايجك الأخيرة وحابين نساعدك${hard.length ? ` في ${hard.join(' و')}` : ''}. ينفع نراجع سوا قبل الحصة الجاية؟`;
  return me + plus('فيه دروس وكلمات جديدة مستنياك على منصة GN+. ربع ساعة النهارده تفرق معاك.') + `\n${location.origin + location.pathname.replace(/\/preview\/$/, '/')}`;
}
/* one line of the list; to: the page of this person */
export const followRow = ({ p, signs: s, study, where }, to, more) => h('li.file', null, avatar(p.name), h(to ? 'a.grow' : 'span.grow', to ? { href: to } : null, h('b', null, p.name), h('small', null, where && [nm(where), '، '], s.map(x => x.t).join('، '))), p.phone && link(wa(p.phone, letter(p.name, s, study)), 'btn sm', icon('chat'), 'كلّم'), more);
