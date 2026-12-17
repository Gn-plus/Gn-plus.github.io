/* Small DOM helpers. Anything a student typed goes through h(), which only ever
   creates text nodes, so a name can never turn into markup in the dashboard. */
export const $ = (s, r = document) => r.querySelector(s);
export const TEACHER = 'Meneer Mahmoud Alaswany';
export const PHONE = '01092444750';

const PROPS = new Set(['value', 'checked', 'disabled', 'hidden', 'selected', 'required', 'open', 'type', 'multiple', 'accept',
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
const add = (e, kids) => {
  for (const k of kids.flat(Infinity)) if (k != null && k !== false) e.append(k instanceof Node ? k : String(k));
};
export const mount = (e, ...kids) => { e.replaceChildren(); add(e, kids); return e; };

/* fixed drawings only, never user text */
export const draw = markup => { const t = document.createElement('template'); t.innerHTML = markup; return t.content.firstElementChild; };
const I = {
  back: '<path d="m9 5 7 7-7 7"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  up: '<path d="m6 14 6-6 6 6"/>', down: '<path d="m6 10 6 6 6-6"/>', lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', file: '<path d="M7 3h7l5 5v13H7zM14 3v5h5"/>',
};
export const icon = n => draw(`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`);

/* ---- words ---- */
export const count = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? `${n} ${few}` : `${n} ${many}`;
export const students = n => count(n, 'طالب واحد', 'طالبين', 'طلبة', 'طالب');
export const mins = n => n < 1 ? 'أقل من دقيقة' : n < 60 ? count(n, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة')
  : `${count(Math.floor(n / 60), 'ساعة', 'ساعتين', 'ساعات', 'ساعة')}${n % 60 ? ` و${count(n % 60, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة')}` : ''}`;
export const DAY = 864e5;
export const iso = t => new Date(t).toLocaleDateString('en-CA');
export function ago(t) {
  if (!t) return 'لسه مدخلش';
  const d = Math.round((new Date(iso(Date.now())) - new Date(iso(t))) / DAY);
  return d <= 0 ? 'النهارده' : d === 1 ? 'امبارح' : d < 30 ? `من ${count(d, 'يوم', 'يومين', 'أيام', 'يوم')}`
    : d < 365 ? `من ${count(Math.round(d / 30), 'شهر', 'شهرين', 'شهور', 'شهر')}` : 'من أكتر من سنة';
}
export const dayName = t => new Date(t).toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' });

export const digits = s => String(s || '').replace(/[٠-٩]/g, c => c.charCodeAt(0) - 0x660).replace(/[^\d+]/g, '');
export function wa(phone, text) {
  let n = digits(phone).replace(/^\+|^00/, '').replace(/\D/g, '');
  if (/^01\d{9}$/.test(n)) n = '2' + n; else if (/^1\d{9}$/.test(n)) n = '20' + n;
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}
export const link = (href, cls, ...kids) => h('a', { href, cls, target: '_blank', rel: 'noopener' }, ...kids);
export const nm = s => h('bdi', { dir: 'auto' }, s);
export const ltr = s => h('bdi', { dir: 'ltr' }, s);

/* ---- feedback ---- */
let timer;
export function toast(msg, bad) {
  let t = $('#toast');
  if (!t) document.body.append(t = h('div', { id: 'toast', role: 'status' }));
  t.textContent = msg;
  t.className = bad ? 'on bad' : 'on';
  clearTimeout(timer);
  timer = setTimeout(() => { t.className = ''; }, bad ? 6000 : 3200);
}
const ERR = {
  'auth/invalid-credential': 'الإيميل أو الباسورد غلط.', 'auth/wrong-password': 'الإيميل أو الباسورد غلط.', 'auth/user-not-found': 'الإيميل أو الباسورد غلط.',
  'auth/email-already-in-use': 'الإيميل ده عليه حساب قبل كده. ادخل بيه من «دخول».',
  'auth/weak-password': 'الباسورد ضعيف. خليه 8 حروف أو أكتر.', 'auth/password-does-not-meet-requirements': 'الباسورد ضعيف. خليه 8 حروف وفيه أرقام.',
  'auth/invalid-email': 'الإيميل مكتوب غلط. راجعه.', 'auth/missing-email': 'اكتب الإيميل.',
  'auth/too-many-requests': 'محاولات كتير ورا بعض. استنى شوية وجرّب تاني.',
  'auth/user-disabled': 'الحساب ده متقفل.', 'auth/requires-recent-login': 'اخرج وادخل تاني الأول.',
  'auth/network-request-failed': 'مفيش اتصال. اتأكد من النت وجرّب تاني.', unavailable: 'مفيش اتصال. اتأكد من النت وجرّب تاني.',
  'auth/operation-not-allowed': 'الدخول بالإيميل لسه مش متفعل في Firebase.', 'auth/configuration-not-found': 'الدخول بالإيميل لسه مش متفعل في Firebase.',
  'auth/expired-action-code': 'الرابط ده انتهى. اطلب رابط جديد.', 'auth/invalid-action-code': 'الرابط ده انتهى أو اتستخدم. اطلب رابط جديد.',
  'permission-denied': 'العملية دي مش مسموحة للحساب ده.', 'resource-exhausted': 'المنصة وصلت لحد الاستخدام المجاني النهارده. جرّب بكرا.',
  'mm/bad-code': 'كود التفعيل غلط. انسخه كامل وجرّب تاني.', 'mm/too-big': 'الملف كبير أوي. لازم يبقى أقل من 8 ميجا بعد الضغط.',
};
/* a blocked network can leave a request hanging for minutes */
export const limit = (p, ms = 25000) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Object.assign(new Error('slow'), { code: 'unavailable' })), ms))]);
export const errText = e => ERR[e?.code] || (e instanceof TypeError || navigator.onLine === false ? ERR.unavailable
  : e?.message === 'lesson-missing' ? 'ملف الدرس مش موجود. كلم مينير محمود.' : 'حصلت مشكلة. جرّب تاني.');
export async function busy(btn, fn) {
  if (btn.disabled) return;
  btn.disabled = true; btn.setAttribute('aria-busy', 'true');
  try { return await fn(); }
  catch (e) { console.error(e); toast(errText(e), true); }
  finally { btn.disabled = false; btn.removeAttribute('aria-busy'); }
}

/* ---- forms and dialogs ---- */
let n = 0;
export function field(label, props, hint) {
  const id = 'f' + (++n);
  const tag = props.tag || 'input';
  delete props.tag;
  const input = h(tag, { id, 'aria-describedby': hint ? id + 'h' : null, ...props });
  let box = input;
  if (props.type === 'password') {
    const b = h('button.peek', { type: 'button', 'aria-label': 'اظهر الباسورد', 'aria-pressed': 'false', onclick() {
      const on = input.type === 'password'; input.type = on ? 'text' : 'password'; b.setAttribute('aria-pressed', on);
    } }, icon('eye'));
    box = h('div.pw', null, input, b);
  }
  const e = h('div.field', null, h('label', { htmlFor: id }, label), box, hint && h('p.hint', { id: id + 'h' }, hint));
  e.input = input;
  return e;
}
/* many-choice chips; .value is the list of chosen ids. `solo` is a choice that stands alone, like "everyone" */
export function chips(options, chosen, onchange, solo) {
  const on = new Set(chosen), all = [];
  const e = h('div.chips', { role: 'group' }, options.map(o => {
    const b = h('button.chip', { type: 'button', 'aria-pressed': String(on.has(o.id)), onclick() {
      if (on.has(o.id)) on.delete(o.id);
      else { if (solo) o.id === solo ? on.clear() : on.delete(solo); on.add(o.id); }
      all.forEach(([id, x]) => x.setAttribute('aria-pressed', on.has(id))); onchange?.([...on]);
    } }, o.name);
    all.push([o.id, b]);
    return b;
  }));
  Object.defineProperty(e, 'value', { get: () => [...on] });
  return e;
}
export function sheet(title, ...body) {
  const d = h('dialog.sheet', { 'aria-label': title },
    h('header', null, h('h2', null, nm(title)), h('button.icon', { type: 'button', 'aria-label': 'اقفل', onclick: () => d.close() }, icon('x'))),
    h('div.sheet-b', null, body));
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  document.body.append(d);
  d.showModal();
  return d;
}
export const ask = (title, text, ok, danger) => new Promise(res => {
  let yes = false;
  const d = sheet(title, h('p', null, text), h('div.row', null,
    h('button.btn', { type: 'button', cls: danger ? 'bad' : 'pri', onclick: () => { yes = true; d.close(); } }, ok),
    h('button.btn', { type: 'button', onclick: () => d.close() }, 'رجوع')));
  d.classList.add('small');
  d.addEventListener('close', () => res(yes));
});
export async function copy(text, done = 'اتنسخ') {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const t = h('textarea', { value: text, readOnly: true }); t.style.cssText = 'position:fixed;opacity:0';
    document.body.append(t); t.select(); document.execCommand('copy'); t.remove();
  }
  toast(done);
}

/* ---- the node sign, taken from Dutch cycling routes ---- */
export function node(num, { pct = 0, on = false, size = 46 } = {}) {
  const r = 20, c = 2 * Math.PI * r;
  const s = draw(`<svg class="node${on ? ' on' : ''}" viewBox="0 0 46 46" width="${size}" height="${size}" aria-hidden="true"><circle class="n0" cx="23" cy="23" r="22"/><circle class="n1" cx="23" cy="23" r="${r}"/><circle class="n2" cx="23" cy="23" r="${r}" stroke-dasharray="${(c * Math.min(1, pct)).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 23 23)"/><text x="23" y="23" dy=".36em" text-anchor="middle"></text></svg>`);
  s.querySelector('text').textContent = num;
  return s;
}
export const header = (...end) => h('header.top', null, h('div.wrap', null,
  h('div.who', null, h('b', { lang: 'nl', dir: 'ltr' }, TEACHER), h('span', null, 'دروس الهولندي')), end));
export const footer = () => h('footer.foot', null, h('div.wrap', null,
  h('b', { lang: 'nl', dir: 'ltr' }, TEACHER), link(wa(PHONE, ''), '', 'واتساب ', ltr(PHONE))));
