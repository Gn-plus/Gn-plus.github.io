/* Small DOM helpers. Whatever people type is shown through h(), which only ever makes
   text nodes, so a name can never turn into markup. */
export const $ = (s, r = document) => r.querySelector(s);

const PROPS = new Set(['value', 'checked', 'disabled', 'hidden', 'selected', 'required', 'open', 'type', 'multiple', 'accept', 'min', 'max', 'step',
  'autocomplete', 'placeholder', 'htmlFor', 'minLength', 'maxLength', 'inputMode', 'tabIndex', 'title', 'download', 'rows', 'readOnly']);
export function h(tag, props, ...kids) {
  const [t, ...cls] = tag.split('.');
  const e = document.createElement(t || 'div');
  if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'cls') e.classList.add(...v.split(' ').filter(Boolean));
    else if (k === 'vars') for (const [n, x] of Object.entries(v)) e.style.setProperty('--' + n, x);
    else if (PROPS.has(k)) e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  add(e, kids);
  return e;
}
const add = (e, kids) => { for (const k of kids.flat(Infinity)) if (k != null && k !== false) e.append(k instanceof Node ? k : String(k)); };
export const mount = (e, ...kids) => { e.replaceChildren(); add(e, kids); return e; };
export const button = (cls, text, onclick, more) => h('button.btn', { type: 'button', cls, onclick, ...more }, text);
/* a button that waits for its work and shows what went wrong */
export const doer = (cls, text, work, more) => { const b = button(cls, text, () => busy(b, work), more); return b; };

/* fixed drawings only, never anything typed by a person */
export const draw = markup => { const t = document.createElement('template'); t.innerHTML = markup; return t.content.firstElementChild; };
const I = {
  back: '<path d="m9 5 7 7-7 7"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>',
  up: '<path d="M12 16V5m-5 5 5-5 5 5M5 19h14"/>', prev: '<path d="m9 5 7 7-7 7"/>', next: '<path d="m15 5-7 7 7 7"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>',
  higher: '<path d="m6 15 6-6 6 6"/>', lower: '<path d="m6 9 6 6 6-6"/>', more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.5"/>', trash: '<path d="M5 7h14M9.5 7V4h5v3M7 7l1 13h8l1-13"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.3-4.3"/>',
  home: '<path d="M4 11 12 4l8 7v9h-5.5v-6h-5v6H4z"/>', book: '<path d="M5 19.5V5a2 2 0 0 1 2-2h12v18H6.5A1.5 1.5 0 0 1 5 19.5zm0 0A1.5 1.5 0 0 1 6.5 18H19M9 7.5h6"/>', people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.5-4 3-6 6.5-6s6 2 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.5c2 .8 3.2 2.7 3.5 5.5"/>',
  teacher: '<path d="M16 15h5V4H3v5"/><circle cx="8.5" cy="12" r="2.8"/><path d="M3 21c.4-3.2 2.4-4.8 5.5-4.8S13.6 17.8 14 21M13 8.5h4"/>', wall: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>', key: '<circle cx="8" cy="15.5" r="4.5"/><path d="m11.3 12.2 8.2-8.2M16 7.5l3 3"/>',
  wallet: '<path d="M18 8V4H6.5a2.2 2.2 0 0 0 0 4.4H20V20H6.5a2.2 2.2 0 0 1-2.2-2.2V6.2M16 14.2h.01"/>', gear: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.6-4.5 3.6-7 8-7s7.4 2.5 8 7"/>', chart: '<path d="M5 20v-8M12 20V4M19 20v-5"/>',
  out: '<path d="M13 4h6v16h-6M14 12H4M8 8l-4 4 4 4"/>', folder: '<path d="M3.5 5.5v13h17v-10H12L9.8 5.5z"/>', lesson: '<path d="M3.5 5h17v11.5h-17zM8.5 20.5h7"/><path d="m10.5 8.2 4 2.5-4 2.5z"/>', doc: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>', audio: '<path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 10.5v3"/>',
  video: '<path d="M3.5 6.5h12v11h-12zM15.5 10.5l5-3v9l-5-3"/>', image: '<path d="M3.5 5h17v14h-17zM4 17l5-4 3.5 2.5L16 12l4.5 4"/><circle cx="9" cy="9.5" r="1.3"/>', sheet: '<path d="M4 5h16v14H4zM4 10h16M4 14.5h16M10 5v14"/>', link: '<path d="M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-5.7-5.7l-1.3 1.3M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2"/>', box: '<path d="M4.5 9v11h15V9M3 4h18v5H3zM10 13h4"/>',
  calendar: '<path d="M4 5.5h16V20H4zM4 10h16M8 3v4M16 3v4"/>', bell: '<path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 1.5h-15zM10 21h4"/>', horn: '<path d="M4 10v4h3l9 4.5V5.5L7 10zM19 9.5v5M7.5 14l1.5 6h2.5"/>', badge: '<path d="M5 4h14v16H5z"/><circle cx="12" cy="10" r="2.5"/><path d="M8 17c.5-2 2-3 4-3s3.5 1 4 3"/>',
  install: '<path d="M12 3.500v10.500m-4.500-4.500 4.500 4.500 4.500-4.500M4 15.500v5h16v-5"/>', share: '<path d="M12 14.500V3m-4 4 4-4 4 4M8 10H5v11h14V10h-3"/>', addbox: '<path d="M4 4h16v16H4zM12 8v8M8 12h8"/>', dots: '<path d="M12 5h.01M12 12h.01M12 19h.01" stroke-width="3.5"/>', qr: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.500v2.500M20 14v6h-3.500M13.900 20h.2"/>',
  lock: '<path d="M5 10.5h14v10H5zM8 10.5V8a4 4 0 0 1 8 0v2.5"/>', finger: '<path d="M5.2 8.6a7.6 7.6 0 0 1 13.6 0M4.4 13.600c.3-1.200.4-2.100.4-2.600M19.600 11c.1 2.300 0 4-.3 5.600M7 18c.8-1.800 1.100-3.900 1.100-6.200a3.900 3.900 0 0 1 7.800 0c0 2.900-.300 5.200-1 7.400M10.100 20.600c1.200-2.500 1.900-5.300 1.900-8.800"/>', phone: '<path d="M7 2.5h10v19H7zM11 18.5h2"/>', chat: '<path d="m4 20 1.3-4A8 8 0 1 1 8.3 19z"/>', alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.4v.1"/>', sound: '<path d="M4 9.5v5h3.5l4.5 4v-13l-4.5 4zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>', clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  pin: '<path d="M9 3.5h6l-1.2 5.8 3.7 3.9H6.5l3.7-3.9zM12 13.2V21"/>', eyeoff: '<path d="M3 3l18 18M10.6 5.6A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.8 3.6M6.6 6.6C4 8.3 2.5 12 2.5 12S6 18.5 12 18.5c1.8 0 3.3-.5 4.6-1.2M9.9 9.9a2.8 2.8 0 0 0 4.2 4.2"/>',
  mic: '<rect x="9" y="2.8" width="6" height="11.4" rx="3"/><path d="M5.6 11a6.4 6.4 0 0 0 12.8 0M12 17.4v3.8M8.6 21.2h6.8"/>',
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3 7 7M17 17l1.7 1.7M18.7 5.3 17 7M7 17l-1.7 1.7"/>', moon: '<path d="M20 14.6A8.2 8.2 0 0 1 9.4 4 8.2 8.2 0 1 0 20 14.6z"/>',
  words: '<path d="M8 7h12v13.5H8zM16.5 7V3.5H4V17h4"/><path d="m11.3 17 2.7-6.8 2.7 6.8M12.3 14.8h3.4"/>', medal: '<circle cx="12" cy="9" r="5.5"/><path d="m8.6 13.5-1.6 7.5 5-2.6 5 2.6-1.6-7.5"/>', report: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 17.5V15M12 17.5V11M15 17.5v-4"/>',
  follow: '<circle cx="9.5" cy="8" r="3.5"/><path d="M3 20c.5-4 3-6 6.5-6 1.5 0 2.8.4 3.9 1.1M15 18.2l2.3 2.3 4.2-4.5"/>', again: '<path d="M19.5 12a7.5 7.5 0 1 1-2.3-5.4M19.5 3.5V8H15"/>', print: '<path d="M7 8V3.5h10V8M7 17H4V8h16v9h-3M7 13.5h10v7H7z"/>', save: '<path d="M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5M4.5 19.5h15"/>',
};
export const icon = n => draw(`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`);

/* ---- words and numbers ---- */
export const count = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? `${n} ${few}` : `${n} ${many}`;
export const W = {
  student: n => count(n, 'طالب واحد', 'طالبين', 'طلبة', 'طالب'), teacher: n => count(n, 'انستراكتور واحد', '2 انستراكتورز', 'انستراكتورز', 'انستراكتور'),
  group: n => count(n, 'مجموعة واحدة', 'مجموعتين', 'مجموعات', 'مجموعة'), file: n => count(n, 'ملف واحد', 'ملفين', 'ملفات', 'ملف'),
  session: n => count(n, 'حصة واحدة', 'حصتين', 'حصص', 'حصة'), time: n => count(n, 'مرة واحدة', 'مرتين', 'مرات', 'مرة'),
  event: n => count(n, 'ميعاد واحد', 'ميعادين', 'مواعيد', 'ميعاد'),
  day: n => count(n, 'يوم واحد', 'يومين', 'أيام', 'يوم'), course: n => count(n, 'كورس واحد', 'كورسين', 'كورسات', 'كورس'), unit: n => count(n, 'وحدة واحدة', 'وحدتين', 'وحدات', 'وحدة'), quiz: n => count(n, 'محاولة واحدة', 'محاولتين', 'محاولات', 'محاولة'), lesson: n => count(n, 'درس واحد', 'درسين', 'دروس', 'درس'),
};
export const mins = n => n < 1 ? 'أقل من دقيقة' : n < 60 ? count(n, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة')
  : `${count(Math.floor(n / 60), 'ساعة', 'ساعتين', 'ساعات', 'ساعة')}${n % 60 ? ` و${count(n % 60, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة')}` : ''}`;
export const money = n => `${(Math.round(n * 100) / 100).toLocaleString('en-US')} جنيه`;
export const bytes = n => n > 1e6 ? `${(n / 1048576).toFixed(1)} ميجا` : `${Math.max(1, Math.round(n / 1024))} كيلو`;
export const DAY = 864e5;
export const iso = (t = Date.now()) => { const d = new Date(t), two = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
export const at = day => new Date(day + 'T12:00:00');               // a calendar day, away from midnight
export const dayFrom = n => iso(+at(iso()) + n * DAY);                // counted from noon, so summer time cannot skip a day
const ar = o => d => (typeof d === 'string' && d.length === 10 ? at(d) : new Date(d)).toLocaleDateString('ar-EG-u-nu-latn', o);
export const longDay = ar({ weekday: 'long', day: 'numeric', month: 'long' }), shortDay = ar({ day: 'numeric', month: 'short' }), monthName = ar({ month: 'long', year: 'numeric' });
export function ago(t, never = 'لسه') {
  if (!t) return never;
  const d = Math.round((at(iso()) - at(iso(t))) / DAY);
  return d <= 0 ? 'النهارده' : d === 1 ? 'امبارح' : d < 30 ? `من ${count(d, 'يوم', 'يومين', 'أيام', 'يوم')}` : d < 365 ? `من ${count(Math.round(d / 30), 'شهر', 'شهرين', 'شهور', 'شهر')}` : 'من أكتر من سنة';
}

/* the same rule as app.phone() in the database */
export function phoneOf(t) {
  const n = String(t ?? '').replace(/[٠-٩]/g, c => c.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, c => c.charCodeAt(0) - 0x6f0).replace(/\D/g, '').replace(/^00/, '');
  return /^01\d{9}$/.test(n) ? '2' + n : /^1\d{9}$/.test(n) ? '20' + n : n;
}
export const showPhone = p => p ? h('bdi', { dir: 'ltr' }, /^201\d{9}$/.test(p) ? p.slice(1) : '+' + p) : '';
export const wa = (phone, text) => `https://wa.me/${phoneOf(phone)}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
export const link = (href, cls, ...kids) => h('a', { href, cls, target: '_blank', rel: 'noopener' }, ...kids);
export const plus = s => typeof s === 'string' ? s.replace(/GN\+(?!\u200e)/g, 'GN+\u200e') : s;                     // the plus stays behind GN
export const nm = s => h('bdi', { dir: 'auto' }, plus(s));                                                // a title may be Dutch or Arabic
export const say = s => /[\u0621-\u064a]/.test(s) ? h('span', null, plus(s)) : nm(s);                       // a sentence: Arabic leads, also when it opens with a Dutch name
export const natural = (a, b) => a.localeCompare(b, 'nl', { numeric: true, sensitivity: 'base' });      // Thema 2 before Thema 10
export const ltr = s => h('bdi', { dir: 'ltr' }, s);
export const first = name => name.split(' ')[0];

/* ---- feedback ---- */
let timer;
export function toast(msg, bad) {
  let t = $('#toast');
  const host = [...document.querySelectorAll('dialog[open]')].at(-1) || document.body;   // a dialog covers everything outside it
  if (!t) t = h('div', { id: 'toast', role: 'status' });
  host.append(t);
  t.textContent = msg;
  t.className = '';
  requestAnimationFrame(() => { t.className = bad ? 'on bad' : 'on'; });
  clearTimeout(timer);
  timer = setTimeout(() => { t.className = ''; }, bad ? 6000 : 3000);
}
const OFFLINE = 'مفيش اتصال. اتأكد من النت وجرّب تاني.';
const ERR = {
  invalid_credentials: 'الرقم أو الباسورد غلط.', weak_password: 'الباسورد ضعيف. خليه 8 حروف أو أكتر.', same_password: 'ده نفس الباسورد القديم. اختار واحد جديد.',
  over_request_rate_limit: 'محاولات كتير ورا بعض. استنى شوية وجرّب تاني.', 'has-account': 'الرقم ده عليه حساب قبل كده. ادخل بيه من «دخول».', waiting: 'طلبك موجود عندنا ومستني الموافقة. ادخل بنفس الرقم والباسورد.',
  closed: 'التسجيل مقفول دلوقتي. كلم الإدارة.', link: 'اللينك ده انتهى أو اتستخدم قبل كده. اطلب لينك جديد من الإدارة.', password: 'الباسورد لازم 8 حروف أو أكتر.', 'password-known': 'الباسورد ده متسرّب على النت وسهل يتخمّن. اختار واحد تاني، مثلا 3 كلمات ورا بعض.', 'password-own': 'رقم موبايلك مينفعش يكون في الباسورد. اختار حاجة تانية.', name: 'اكتب الاسم بالكامل.', phone: 'رقم الموبايل ناقص. راجعه.', busy: 'الطلبات كتير دلوقتي. جرّب بعد شوية.',
  finger: 'البصمة دي مبقتش متسجلة على المنصة. ادخل بالباسورد وشغّلها من جديد.', 'finger-again': 'البصمة متأكدتش. جرّب تاني.', 'finger-kind': 'نوع البصمة في الجهاز ده مش مدعوم.',
  gone: 'مش موجود. حدّث الصفحة.', self: 'مينفعش تعمل كده في حسابك انت.', '42501': 'الحساب ده مش مسموحله بالخطوة دي.', '23505': 'الرقم ده متسجل قبل كده لحد تاني.', '23514': 'فيه خانة مكتوبة غلط. راجع البيانات.', P0001: 'لازم يفضل حساب إدارة واحد على الأقل.',
  P0002: 'الطلب ده اتعمل فيه حاجة قبل كده. حدّث الصفحة.', 'too-big': 'الملف أكبر من 50 ميجا. ارفعه على Drive أو YouTube وضيفه كلينك.', missing: 'الملف مش موجود. كلم الإدارة.', slow: OFFLINE,
};
/* a check in a form that did not pass: say it there and stop */
export const no = say => { throw { error: 'say', say }; };
export const errText = e => e?.say || ERR[e?.error] || ERR[e?.code] || (e instanceof TypeError || navigator.onLine === false || /fetch|network/i.test(e?.message || '') ? OFFLINE : 'حصلت مشكلة. جرّب تاني.');
export const offline = e => errText(e) === OFFLINE;
export const limit = (p, ms = 25000) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Object.assign(new Error('slow'), { code: 'slow' })), ms))]);
export async function busy(btn, work) {
  if (btn.disabled) return;
  btn.disabled = true; btn.setAttribute('aria-busy', 'true');
  try { return await work(); }
  catch (e) { if (!e?.error) console.error(e); toast(errText(e), true); }
  finally { btn.disabled = false; btn.removeAttribute('aria-busy'); }
}
export async function copy(text, done = 'اتنسخ') {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const t = h('textarea', { value: text, readOnly: true }); t.style.cssText = 'position:fixed;opacity:0';
    ($('dialog[open]') || document.body).append(t); t.select(); document.execCommand('copy'); t.remove();
  }
  toast(done);
}

/* ---- forms ---- */
let n = 0;
export function field(label, props, hint) {
  const id = 'f' + (++n), { tag = 'input', options, value, sign, ...rest } = props;
  const input = h(tag, { id, 'aria-describedby': hint ? id + 'h' : null, ...rest });
  if (options) input.append(...options.map(([v, t]) => h('option', { value: v }, t)));
  if (value != null) input.value = value;
  let box = input;
  if (rest.type === 'password') {
    const b = h('button.peek', { type: 'button', 'aria-label': 'اظهر الباسورد', 'aria-pressed': 'false', onclick() {
      const on = input.type === 'password'; input.type = on ? 'text' : 'password'; b.setAttribute('aria-pressed', on);
    } }, icon('eye'));
    box = h('div.pw', null, input, b);
  }
  if (sign) box = h('div.signed', null, icon(sign), box);
  const e = h('div.field', null, h('label', { htmlFor: id }, label), box, hint && h('p.hint', { id: id + 'h' }, hint));
  e.input = input;
  Object.defineProperty(e, 'value', { get: () => input.value.trim(), set: v => { input.value = v; } });
  return e;
}
const group = (label, box, hint) => { const id = 'g' + (++n); box.setAttribute('aria-labelledby', id); return h('div.field', null, h('span.lab', { id }, label), box, hint && h('p.hint', null, hint)); };
/* pick many; `solo` are choices that stand alone, like "everyone"; `one`: there is always exactly one */
export function chips(label, options, chosen, { solo = [], one, change, hint } = {}) {
  const on = new Set(chosen), all = [];
  const paint = () => all.forEach(([id, b]) => b.setAttribute('aria-pressed', on.has(id)));
  const box = h('div.chips', { role: 'group' }, options.map(o => {
    const b = h('button.chip', { type: 'button', onclick() {
      if (on.has(o.id)) { if (one) return; on.delete(o.id); }
      else { if (one || solo.includes(o.id)) on.clear(); else solo.forEach(x => on.delete(x)); on.add(o.id); }
      paint(); change?.([...on]);
    } }, o.name);
    all.push([o.id, b]); return b;
  }));
  paint();
  const e = label ? group(label, box, hint) : box;
  Object.defineProperty(e, 'value', { get: () => [...on], set: v => { on.clear(); v.forEach(x => on.add(x)); paint(); } });
  return e;
}
/* pick one */
export function pick(label, options, value, change) {
  let v = value; const all = [];
  const paint = () => all.forEach(([id, b]) => b.setAttribute('aria-checked', id === v));
  const box = h('div.seg', { role: 'radiogroup' }, options.map(([id, text, cls]) => {
    const b = h('button', { type: 'button', role: 'radio', cls, onclick() { v = id; paint(); change?.(v); } }, text);
    all.push([id, b]); return b;
  }));
  paint();
  const e = label ? group(label, box) : box;
  Object.defineProperty(e, 'value', { get: () => v, set: x => { v = x; paint(); } });
  return e;
}
export function form(submit, work, ...kids) {
  const go = h('button.btn.pri.wide', { type: 'submit' }, submit), err = h('p.err', { role: 'alert', hidden: true });
  const f = h('form', { oninput: () => { err.hidden = true; }, async onsubmit(e) {
    e.preventDefault(); if (go.disabled) return;
    err.hidden = true; go.disabled = true; go.setAttribute('aria-busy', 'true');
    try { await work(); }
    catch (x) { if (!x?.error) console.error(x); mount(err, icon('alert'), h('span', null, errText(x))); err.hidden = false; err.scrollIntoView?.({ block: 'nearest' }); }
    finally { go.disabled = false; go.removeAttribute('aria-busy'); }
  } }, kids, err, go);
  return f;
}

/* a switch that saves itself; `work` gets the new state */
export function toggle(text, sub, on, work) {
  const i = h('input', { type: 'checkbox', role: 'switch', checked: on, onchange: async () => { i.disabled = true; try { await work(i.checked); } catch (e) { i.checked = !i.checked; if (!e?.error) console.error(e); toast(errText(e), true); } finally { i.disabled = false; } } });
  return h('label.toggle', null, h('span.grow', null, h('b', null, text), sub && h('small', null, sub)), i);
}

/* ---- dialogs ---- */
export function sheet(title, ...body) {
  const d = h('dialog.sheet', { 'aria-label': title },
    h('header', null, h('h2', { tabIndex: -1, autofocus: true }, nm(title)), h('button.icon', { type: 'button', 'aria-label': 'اقفل', onclick: () => leave() }, icon('x'))),
    h('div.sheet-b', null, body));
  const leave = () => { if (!d.hold?.()) d.close(); };                  // d.hold: a window that is busy may answer first
  d.addEventListener('close', () => d.remove()); d.addEventListener('cancel', e => { if (d.hold?.()) e.preventDefault(); });
  let down = null;
  d.addEventListener('pointerdown', e => { down = e.target; });
  d.addEventListener('click', e => { if (e.target === d && down === d) leave(); });
  document.body.append(d);
  d.showModal();
  return d;
}
export const ask = (title, text, ok, danger) => new Promise(res => {
  let yes = false;
  const d = sheet(title, h('p', null, text), h('div.row', null, button(danger ? 'bad' : 'pri', ok, () => { yes = true; d.close(); }), button('', 'رجوع', () => d.close())));
  d.classList.add('small');
  d.addEventListener('close', () => res(yes));
});
/* a short list of things to do with one item */
export function actions(title, list) {
  const d = sheet(title, h('div.acts', null, list.filter(Boolean).map(([ic, text, work, cls]) => h('button.act', { type: 'button', cls, onclick: () => { d.close(); Promise.resolve(work()).catch(e => toast(errText(e), true)); } }, icon(ic), text))));
  d.classList.add('small'); return d;
}
/* initials on a little tile; the colour belongs to the name */
export function avatar(name, cls = '') {
  const w = String(name || '؟').replace(/GN\+/g, '').split(/\s+/).filter(Boolean).map(x => x.replace(/^ال(?=..)/, '')), t = [...new Set([w[0], w.length > 1 && w.at(-1)])].filter(Boolean).map(x => [...x][0]).join('\u200c');
  return h('span.av', { 'aria-hidden': 'true', cls: `av${[...String(name)].reduce((a, c) => a + c.charCodeAt(0), 0) % 4} ${cls}` }, t);
}
export const meter = (v, of, label) => h('div.meter', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': of, 'aria-valuenow': v, 'aria-label': label }, h('i', { vars: { v: of ? v / of : 0 } }));
export const tag = (text, cls) => h('span.tag', { cls }, text);
export const empty = (text, ...more) => h('div.empty', null, h('p', null, text), more);
export const kv = rows => h('dl.kv', null, rows.filter(Boolean).map(([k, v]) => [h('dt', null, k), h('dd', null, v)]));
