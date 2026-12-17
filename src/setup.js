/* Walks the teacher through the Firebase console once, then checks the result. */
import { connect } from './backend.js';
import { $, h, mount, field, busy, copy, toast, link, header, footer, icon } from './ui.js';

const RULES = __RULES_TEXT__;
const en = s => h('bdi', { dir: 'ltr', lang: 'en' }, s);
const step = (title, ...body) => h('li', null, h('h2', null, title), body);
const go = (path, text) => h('div.row', null, link('https://console.firebase.google.com/' + path, 'btn pri', text));

/* accepts the snippet exactly as Firebase shows it */
export function parse(text) {
  const c = {};
  for (const k of ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'])
    c[k] = new RegExp(`["']?${k}["']?\\s*:\\s*["']([^"']+)["']`).exec(text)?.[1];
  return c.apiKey && c.projectId && c.appId ? c : null;
}

const box = field('الصق كود firebaseConfig هنا', { tag: 'textarea', cls: 'code', rows: 8, placeholder: 'const firebaseConfig = {\n  apiKey: "…",\n  …\n};' });
const out = h('div', { 'aria-live': 'polite' });
const say = (ok, ...t) => h('div', { cls: ok ? 'ok' : 'warn' }, ok && icon('check'), h('p', null, t));
let used = null;
const test = h('button.btn.pri', { type: 'button', onclick: () => busy(test, async () => {
  const c = parse(box.input.value);
  if (!c) { mount(out, say(false, 'الكود ناقص. انسخ كل اللي بين القوسين { } من صفحة Firebase.')); return; }
  if (used && used.id !== c.projectId + c.apiKey) { toast('حدّث الصفحة الأول عشان تجرب كود تاني.', true); return; }
  used ??= { id: c.projectId + c.apiKey, B: connect(c) };
  const r = await used.B.probe();
  const clean = `const firebaseConfig = ${JSON.stringify(c, null, 2)};`;
  mount(out,
    r.auth === 'ok' ? say(true, 'الدخول بالإيميل شغال.')
      : say(false, r.auth === 'net' ? 'مفيش اتصال بـ Firebase. جرّب تاني.' : r.auth === 'key' ? 'الـ apiKey غلط. انسخ الكود تاني.' : 'الدخول بالإيميل لسه مقفول. ارجع لخطوة 2.'),
    r.db === 'ok' ? say(true, 'قاعدة البيانات والقواعد شغالين.')
      : say(false, r.db === 'net' ? 'مفيش اتصال بقاعدة البيانات. جرّب تاني.' : r.db === 'rules' ? 'القاعدة موجودة، بس القواعد مش متنشورة. ارجع لخطوة 4.' : 'قاعدة البيانات لسه متعملتش. ارجع لخطوة 3.'),
    r.auth === 'ok' && r.db === 'ok' && h('div', null, h('p', null, 'كله تمام. انسخ الكود وابعته لكلود في المحادثة.'),
      h('button.btn.pri', { type: 'button', onclick: () => copy(clean, 'اتنسخ. ابعته لكلود.') }, 'انسخ الكود')));
}) }, 'افحص');

mount($('#app'), header(), h('main.wrap', null,
  h('h1', null, 'جهّز قاعدة البيانات'),
  h('p', null, 'خمس خطوات مرة واحدة بس، ومجانية ومن غير كارت. من الكمبيوتر أسهل، ومن الموبايل شغّل «موقع الكمبيوتر» في Chrome.'),
  h('ol.steps', null,
    step('اعمل مشروع', go('', 'افتح Firebase'), h('ol', null,
      h('li', null, 'ادخل بحساب Google بتاعك.'),
      h('li', null, 'دوس ', en('Create a project'), ' أو ', en('Get started'), ' واكتب الاسم ', en('mahmoud-dutch'), '.'),
      h('li', null, 'لو سألك عن ', en('Google Analytics'), ' أو ', en('Gemini'), ' اقفلهم، وكمّل لحد ', en('Create project'), '.'))),
    step('فعّل الدخول بالإيميل', go('project/_/authentication/providers', 'افتح الصفحة'), h('ol', null,
      h('li', null, 'لو الرابط مفتحش الصفحة: من القايمة ', en('Security'), '، وبعدها ', en('Authentication'), '.'),
      h('li', null, 'دوس ', en('Get started'), '، وبعدها تبويب ', en('Sign-in method'), '.'),
      h('li', null, 'اختار ', en('Email/Password'), '، شغّل المفتاح الأول بس، ودوس ', en('Save'), '.'))),
    step('اعمل قاعدة البيانات', go('project/_/firestore', 'افتح الصفحة'), h('ol', null,
      h('li', null, 'أو من القايمة ', en('Databases & Storage'), '، وبعدها ', en('Firestore'), '.'),
      h('li', null, 'دوس ', en('Create database'), '. لو سألك عن النوع اختار ', en('Standard'), '.'),
      h('li', null, 'المكان: ', en('eur3 (Europe)'), '. مش بيتغير بعد كده.'),
      h('li', null, 'اختار ', en('Production mode'), '، ودوس ', en('Create'), '.'))),
    step('الصق قواعد الحماية', h('p', null, 'دي اللي بتقفل الدروس عن أي حد انت موافقتش عليه.'),
      h('div.row', null, h('button.btn.pri', { type: 'button', onclick: () => copy(RULES, 'القواعد اتنسخت') }, 'انسخ القواعد'), link('https://console.firebase.google.com/project/_/firestore/rules', 'btn', 'افتح صفحة القواعد')),
      h('ol', null,
        h('li', null, 'في صفحة ', en('Firestore'), ' افتح تبويب ', en('Rules'), '.'),
        h('li', null, 'امسح كل اللي مكتوب، والصق القواعد مكانه. لو مش راضي يتعدل دوس ', en('New ruleset'), ' الأول.'),
        h('li', null, 'دوس ', en('Publish'), '.')),
      h('details', null, h('summary', null, 'شوف القواعد'), h('pre', null, RULES))),
    step('هات كود الموقع', go('project/_/settings/general', 'افتح إعدادات المشروع'), h('ol', null,
      h('li', null, 'انزل لـ ', en('Your apps'), ' ودوس علامة الويب ', en('</>'), '.'),
      h('li', null, 'اكتب أي اسم، سيب ', en('Firebase Hosting'), ' فاضي، ودوس ', en('Register app'), '.'),
      h('li', null, 'انسخ الجزء اللي بيبدأ بـ ', en('const firebaseConfig'), ' والصقه هنا.')),
      box, h('div.row', null, test), out, h('p.note', null, 'الكود ده مش سري، وبيبقى ظاهر في أي موقع بيستخدم Firebase. الباسوردات متبعتهاش لحد.')))), footer());
