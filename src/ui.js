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
  back: '<path d="m9 5 7 7-7 7"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>',
  up: '<path d="M12 16V5m-5 5 5-5 5 5M5 19h14"/>', prev: '<path d="m9 5 7 7-7 7"/>', next: '<path d="m15 5-7 7 7 7"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>',
};
export const icon = n => draw(`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`);

/* ---- words and numbers ---- */
export const count = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? `${n} ${few}` : `${n} ${many}`;
export const W = {
  student: n => count(n, 'طالب واحد', 'طالبين', 'طلبة', 'طالب'), teacher: n => count(n, 'انستراكتور واحد', '2 انستراكتورز', 'انستراكتورز', 'انستراكتور'),
  group: n => count(n, 'مجموعة واحدة', 'مجموعتين', 'مجموعات', 'مجموعة'), file: n => count(n, 'ملف واحد', 'ملفين', 'ملفات', 'ملف'),
  session: n => count(n, 'حصة واحدة', 'حصتين', 'حصص', 'حصة'), time: n => count(n, 'مرة واحدة', 'مرتين', 'مرات', 'مرة'),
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
export const nm = s => h('bdi', { dir: 'auto' }, typeof s === 'string' ? s.replace(/GN\+(?!\u200e)/g, 'GN+\u200e') : s);   // a title may be Dutch or Arabic, and the plus stays behind GN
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
  link: 'اللينك ده انتهى أو اتستخدم قبل كده. اطلب لينك جديد من الإدارة.', password: 'الباسورد لازم 8 حروف أو أكتر.', name: 'اكتب الاسم بالكامل.', phone: 'رقم الموبايل ناقص. راجعه.', busy: 'الطلبات كتير دلوقتي. جرّب بعد شوية.',
  self: 'مينفعش تمسح حسابك انت.', '42501': 'الحساب ده مش مسموحله بالخطوة دي.', '23505': 'الرقم ده متسجل قبل كده لحد تاني.', '23514': 'فيه خانة مكتوبة غلط. راجع البيانات.', P0001: 'لازم يفضل حساب إدارة واحد على الأقل.',
  P0002: 'الطلب ده اتعمل فيه حاجة قبل كده. حدّث الصفحة.', 'too-big': 'الملف أكبر من 50 ميجا. ارفعه على Drive أو YouTube وضيفه كلينك.', missing: 'الملف مش موجود. كلم الإدارة.', slow: OFFLINE,
};
export const errText = e => ERR[e?.error] || ERR[e?.code] || (e instanceof TypeError || navigator.onLine === false || /fetch|network/i.test(e?.message || '') ? OFFLINE : 'حصلت مشكلة. جرّب تاني.');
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
  const id = 'f' + (++n), { tag = 'input', options, value, ...rest } = props;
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
  const e = h('div.field', null, h('label', { htmlFor: id }, label), box, hint && h('p.hint', { id: id + 'h' }, hint));
  e.input = input;
  Object.defineProperty(e, 'value', { get: () => input.value.trim(), set: v => { input.value = v; } });
  return e;
}
const group = (label, box) => { const id = 'g' + (++n); box.setAttribute('aria-labelledby', id); return h('div.field', null, h('span.lab', { id }, label), box); };
/* pick many; `solo` is a choice that stands alone, like "everyone" */
export function chips(label, options, chosen, { solo, change } = {}) {
  const on = new Set(chosen), all = [];
  const paint = () => all.forEach(([id, b]) => b.setAttribute('aria-pressed', on.has(id)));
  const box = h('div.chips', { role: 'group' }, options.map(o => {
    const b = h('button.chip', { type: 'button', onclick() {
      if (on.has(o.id)) on.delete(o.id);
      else { if (solo) o.id === solo ? on.clear() : on.delete(solo); on.add(o.id); }
      paint(); change?.([...on]);
    } }, o.name);
    all.push([o.id, b]); return b;
  }));
  paint();
  const e = label ? group(label, box) : box;
  Object.defineProperty(e, 'value', { get: () => [...on] });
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
  const go = h('button.btn.pri.wide', { type: 'submit' }, submit);
  return h('form', { onsubmit(e) { e.preventDefault(); busy(go, work); } }, kids, go);
}

/* ---- dialogs ---- */
export function sheet(title, ...body) {
  const d = h('dialog.sheet', { 'aria-label': title },
    h('header', null, h('h2', { tabIndex: -1, autofocus: true }, nm(title)), h('button.icon', { type: 'button', 'aria-label': 'اقفل', onclick: () => d.close() }, icon('x'))),
    h('div.sheet-b', null, body));
  d.addEventListener('close', () => d.remove());
  let down = null;
  d.addEventListener('pointerdown', e => { down = e.target; });
  d.addEventListener('click', e => { if (e.target === d && down === d) d.close(); });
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
export const tag = (text, cls) => h('span.tag', { cls }, text);
export const empty = (text, ...more) => h('div.empty', null, h('p', null, text), more);
export const kv = rows => h('dl.kv', null, rows.filter(Boolean).map(([k, v]) => [h('dt', null, k), h('dd', null, v)]));
