/* What is new, once on every device: a line on the first page, and a window that says it in a few words. */
import { h, icon, button, sheet, plus } from './ui.js';

const KEY = 'gn:new', NOW = '2026-12-30';
const NEWS = {
  student: [['mic', 'اتكلم', 'جديد: قول جمل من مستواك والمنصة تسمعك، وتوريك كل كلمة نطقتها صح ولا لأ. من صفحة الكلمات.'], ['home', 'شارعك', 'كل يوم بتذاكر فيه أو بتحضر فيه حصة، بيت بينوّر في أول صفحة.'], ['words', 'كلمة كل يوم', 'كلمة جديدة بنطقها ومثال عليها، واختبار من 10 أسئلة على مستواك.'], ['chart', 'تقدمك أوضح', 'أيام مذاكرتك في آخر 5 أسابيع، ووقتك ونتايجك في صفحة واحدة.'], ['moon', 'شكل ليلي', 'أهدى للعين بالليل. دوس على القمر فوق.']],
  instructor: [['mic', 'تدريب النطق للطلبة', 'الطالب بيقول جمل من مستواه والمنصة بتسمعه وتلوّن كل كلمة. والوقت بيتحسبله مذاكرة.'], ['home', 'أسبوعك قدامك', 'كل بيت في أول صفحة يوم، وكل ما زادت حصصه زاد نوره.'], ['follow', 'مين محتاج متابعة', 'اللي غاب حصتين ورا بعض أو نتايجه نزلت بيظهر لوحده.'], ['search', 'بحث سريع', 'أي مجموعة أو درس من العدسة اللي فوق.'], ['moon', 'شكل ليلي', 'دوس على القمر فوق.']],
  admin: [['mic', 'تدريب النطق للطلبة', 'في صفحة الكلمات: 5 جمل من مستوى الطالب، يسمعها ويقولها، والمنصة بتلوّن كل كلمة أخضر أو أحمر. والوقت بيتحسبله مذاكرة.'], ['follow', 'المتابعة', 'اللي غايب أو مبيدخلش أو نتايجه نزلت، ومعاه رسالة واتساب جاهزة.'], ['report', 'تقرير وشهادة', 'من صفحة أي طالب: صورة جاهزة تتبعت أو تتطبع.'], ['search', 'بحث في كل حاجة', 'أي طالب أو كورس أو ملف من العدسة اللي فوق، أو Ctrl K.'], ['words', 'كلمة كل يوم للطلبة', 'ومعاها اختبار سريع، والمذاكرة بتتحسبلهم.'], ['moon', 'شكل ليلي', 'دوس على القمر فوق.']],
};
let seen = true; try { seen = localStorage.getItem(KEY) === NOW; } catch {}
export function newNotice(api, role) {
  if (api.demo || seen || !NEWS[role]) return null;
  const done = () => { seen = true; try { localStorage.setItem(KEY, NOW); } catch {} line.remove(); }, line = h('div.notice.calm', null, icon('horn'), h('p.grow', null, h('b', null, 'المنصة اتجددت.'), ' شكل جديد وحاجات جديدة.'), button('pri sm', 'إيه الجديد؟', () => {
    const d = sheet(plus('الجديد في GN+'), h('ul.newlist', null, NEWS[role].map(([i, t, s]) => h('li', null, h('span.sign', null, icon(i)), h('div', null, h('b', null, t), h('p.under', null, s))))), button('pri wide', 'تمام', () => d.close())); d.classList.add('small'); d.addEventListener('close', done);
  }), button('text sm', 'مش دلوقتي', done));
  return line;
}
