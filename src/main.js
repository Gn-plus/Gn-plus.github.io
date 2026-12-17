/* Start here: who is this, and what do they get to see?
   #new, #new-instructor   ask for an account
   #go-<code>              pick a password with a link from the office
   ?demo=admin|instructor|student   the same screens with made-up people */
import { real } from './api.js';
import { demo } from './demo.js';
import { office } from './office.js';
import { desk } from './people.js';
import { lesson } from './lesson.js';
import { logo, tile, viewable } from './shared.js';
import { $, h, mount, field, form, button, doer, link, wa, first, toast, errText, limit, phoneOf, showPhone, sheet } from './ui.js';

const app = $('#app'), conf = window.GN_CONFIG, want = new URLSearchParams(location.search).get('demo');
const ROLES = [['admin', 'شاشة الإدارة'], ['instructor', 'الانستراكتور'], ['student', 'الطالب']];
const api = want !== null ? demo(ROLES.some(r => r[0] === want) ? want : 'admin') : conf?.url ? real(conf) : null;
const OFFICE = { name: 'Meneer Mahmoud Alaswany', phone: '201092444750' };
let uid, who = null, view = null, open = null, run = 0, fresh = 0, poll;
const hash = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; } };
const clearHash = () => history.replaceState(null, '', location.pathname + location.search);

/* ---- the page around everything ---- */
const demoBar = () => h('aside.demo', { 'aria-label': 'نسخة تجربة' }, h('span', null, 'نسخة تجربة، كل البيانات وهمية.'), ROLES.map(([r, t]) => h('a', { href: `?demo=${r}`, 'aria-current': api.role === r ? 'true' : null }, t)));
const foot = () => h('footer.foot', null, h('span', null, 'إدارة GN+‎: ', h('bdi', { lang: 'nl', dir: 'ltr' }, OFFICE.name)), link(wa(OFFICE.phone), '', showPhone(OFFICE.phone)));
function frame({ nav, tab, body, cls = '' }) {
  mount(app, api?.demo && demoBar(),
    h('header.top', null, h('div.top-in', null, h('a', { href: '#', 'aria-label': 'GN+‎ الرئيسية' }, logo()),
      who?.name && h('div.who', null, h('span', null, first(who.name)), h('button.btn.sm', { type: 'button', onclick: out }, 'خروج')))),
    h('div.band'),
    nav && h('nav.tabs', { 'aria-label': 'أقسام المنصة' }, h('div.tabs-in', null, nav.map(([r, t, n]) => h('a', { href: '#' + r, 'aria-current': r === tab ? 'page' : null }, t, n > 0 && h('span.count', { 'aria-label': `${n} محتاجين منك` }, n))))),
    h('main.wrap', { cls }, body), foot());
  const on = $('.tabs [aria-current]');
  if (on) { const box = on.parentNode, a = on.getBoundingClientRect(), b = box.getBoundingClientRect(); box.scrollLeft += a.left + a.width / 2 - b.left - b.width / 2; }
}
const single = (...body) => frame({ body: h('div.one', null, body) });
const loading = () => frame({ body: h('p.load', { role: 'status' }, 'ثانية واحدة…') });
const trouble = e => { console.error(e); single(h('h1', null, 'الصفحة مفتحتش'), h('p', null, errText(e)), button('pri', 'جرّب تاني', () => enter())); };
async function out() { if (open) { const o = open; open = null; await o.leave().catch(() => {}); } clearHash(); await api.signOut(); }

/* a row of Delft tiles along the floor, the way Dutch houses have them */
const plinth = () => h('div.plinth', { 'aria-hidden': 'true' }, ['A1', 'Hallo', 'A2', 'Goed zo', 'B1', 'Danke', 'B2', 'Tot zo', 'C1', 'Super', 'C2', 'Hallo'].map(t => tile(t)));
const gate = (...body) => frame({ cls: 'gate', body: [h('div.one', null, body), plinth()] });

/* ---- signing in ---- */
const passField = (label, isNew) => field(label, { type: 'password', autocomplete: isNew ? 'new-password' : 'current-password', required: true, dir: 'ltr', ...(isNew ? { minLength: 8, maxLength: 72 } : {}) }, isNew && '8 حروف أو أكتر.');
const phoneField = v => field('رقم الموبايل', { type: 'tel', inputMode: 'tel', autocomplete: 'username', name: 'username', required: true, dir: 'ltr', value: v || '', maxLength: 22 });
function signIn(v) {
  const phone = phoneField(v), pass = passField('الباسورد');
  gate(h('h1', null, 'ادخل على المنصة'), form('دخول', () => api.signIn(phone.value, pass.input.value), phone, pass),
    h('p', null, 'أول مرة تدخل؟ ', h('a', { href: '#new' }, 'اعمل حساب')),
    h('details', null, h('summary', null, 'نسيت الباسورد؟'), h('p', null, 'كلم الإدارة، هتبعتلك لينك تختار منه باسورد جديد.'), link(wa(OFFICE.phone, 'أهلًا، نسيت الباسورد بتاع منصة GN+‎. ممكن لينك جديد؟'), 'btn sm', 'ابعت للإدارة على واتساب')));
}
function signUp(kind) {
  const pupil = kind === 'student', name = field('اسمك بالكامل', { autocomplete: 'name', required: true, minLength: 2, maxLength: 80 }), phone = phoneField(), pass = passField('اختار باسورد', true);
  const level = pupil ? field('مستواك', { tag: 'select', options: [['', 'مش عارف'], ...['A0', 'A1', 'A2', 'B1', 'B2', 'C1'].map(x => [x, x])] }) : field('بتدرّس إيه', { maxLength: 60, placeholder: 'هولندي A1-B1', required: true });
  const note = field(pupil ? 'مجموعتك أو ميعادك' : 'حاجة عايز تقولها للإدارة', { maxLength: 300 }, 'اختياري.');
  const trap = h('input', { name: 'site', tabIndex: -1, autocomplete: 'off', 'aria-hidden': 'true', cls: 'trap' });
  gate(h('h1', null, pupil ? 'حساب طالب جديد' : 'حساب انستراكتور جديد'), form('اعمل الحساب', async () => {
    if (!/^\d{8,15}$/.test(phoneOf(phone.value))) throw { error: 'phone' };
    await api.account('join', { kind, name: name.value, phone: phone.value, password: pass.input.value, level: level.value, note: note.value, site: trap.value });
    clearHash(); await api.signIn(phone.value, pass.input.value);
  }, name, phone, pass, level, note, trap), h('p', null, 'الإدارة بتراجع الطلب، وبعدها حسابك بيفتح.'), h('p', null, 'عندك حساب؟ ', h('a', { href: '#' }, 'ادخل من هنا')));
}
async function claim(code) {
  if (uid && !api.demo) { await api.signOut(); uid = null; }
  who = view = null; loading();
  let p; try { p = await limit(api.account('hello', { code })); }
  catch (e) { gate(h('h1', null, e.error === 'link' ? 'اللينك مش شغال' : 'اللينك مفتحش'), h('p', null, errText(e)), h('div.row', null, e.error === 'link' ? link(wa(OFFICE.phone, 'أهلًا، لينك منصة GN+‎ بتاعي انتهى. ممكن لينك جديد؟'), 'btn pri', 'اطلب لينك جديد') : button('pri', 'جرّب تاني', () => claim(code)), h('a.btn', { href: '#' }, 'صفحة الدخول'))); return; }
  const user = h('input', { type: 'text', autocomplete: 'username', value: p.phone, readOnly: true, tabIndex: -1, 'aria-hidden': 'true', cls: 'trap' }), pass = passField(p.again ? 'الباسورد الجديد' : 'اختار باسورد', true);
  gate(h('h1', null, `أهلًا يا ${first(p.name)}`), h('p', null, p.again ? 'اختار باسورد جديد لحسابك.' : 'فاضل خطوة واحدة: اختار باسورد.', ' بعد كده هتدخل برقم ', showPhone(p.phone), '.'),
    form('احفظ وادخل', async () => { const r = await api.account('claim', { code, password: pass.input.value }); clearHash(); await api.signIn(r.phone, pass.input.value); }, user, pass));
}
function waiting() {
  const look = async loud => { const w = await api.who(); if (w.role !== 'waiting') { clearInterval(poll); await enter(); } else if (loud) toast('لسه مستني الموافقة.'); };
  clearInterval(poll); poll = setInterval(() => { if (document.visibilityState === 'visible') look().catch(() => {}); }, 30000);
  gate(h('h1', null, 'طلبك وصل'), h('p', null, 'الإدارة هتراجعه، وأول ما توافق المنصة هتفتح هنا لوحدها.'), h('div.row', null, link(wa(OFFICE.phone, `أهلًا، أنا ${who.name}. سجلت على منصة GN+‎ ومستني الموافقة.`), 'btn pri', 'فكّر الإدارة على واتساب'), doer('', 'شوف لو وافقوا', () => look(true))));
}
const stopped = () => gate(h('h1', null, 'حسابك واقف دلوقتي'), h('p', null, 'كلم الإدارة عشان ترجعهولك. شغلك محفوظ.'), link(wa(OFFICE.phone, `أهلًا، أنا ${who.name}. حسابي على منصة GN+‎ واقف.`), 'btn pri', 'كلم الإدارة على واتساب'));
const soon = () => gate(h('h1', null, 'منصة GN+‎'), h('p', null, 'المنصة لسه بتتجهز. شوف شكلها ببيانات وهمية:'), h('div.row', null, ROLES.map(([r, t], i) => h('a.btn', { href: `?demo=${r}`, cls: i ? '' : 'pri' }, t))));

/* ---- inside ---- */
async function enter() {
  const mine = ++run; clearInterval(poll);
  if (!uid) { who = view = null; return signIn(); }
  loading();
  try {
    const w = await limit(api.who()); if (mine !== run) return;
    who = w;
    if (w.role === 'waiting') return waiting();
    if (w.role === 'stopped') return stopped();
    if (!w.role) { who = null; await api.signOut(); toast('الحساب ده مش موجود دلوقتي. سجّل من جديد أو كلم الإدارة.', true); return; }
    const v = await (w.role === 'admin' ? office : desk)({ api, me: w, openFile, redraw: () => draw(false) }); if (mine !== run) return;
    view = v; fresh = Date.now(); if (/^new/.test(hash())) clearHash();
    await route();
  } catch (e) { if (mine === run) trouble(e); }
}
function draw(top) {
  const y = scrollY, { tab, body } = view.page(hash());
  frame({ nav: view.nav(), tab, body });
  if (!top) { scrollTo(0, y); return; }
  scrollTo(0, 0);
  const t = $('main h1'); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); }
}
async function route() {
  const r = hash(), id = r.startsWith('open/') ? r.slice(5) : null;
  if (open && open.id === id) return;
  if (open) { const o = open; open = null; await o.leave().catch(() => {}); if (who?.role === 'student') await view?.reload().catch(() => {}); if (!view || hash() !== r) return; }
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  if (!view) return;
  if (!id) return draw(true);
  const f = view.file(id); if (!f || f.kind !== 'html') { location.replace('#files'); return; }
  loading();
  try {
    const o = await lesson(app, { api, f, who: who.id, track: who.role === 'student', close: () => { location.hash = who.role === 'admin' ? 'file/' + id : 'files'; }, lost: () => enter() });
    if (hash() !== r) { await o.leave(); draw(true); } else open = o;
  } catch (e) {
    if (hash() !== r) return;
    console.error(e); frame({ nav: view.nav(), tab: 'files', body: h('div.one', null, h('h1', null, 'الملف مفتحش'), h('p', null, errText(e)), h('div.row', null, button('pri', 'جرّب تاني', () => route()), h('a.btn', { href: '#files' }, 'الملفات'))) });
  }
}
async function openFile(f) {
  const saw = () => { if (who.role === 'student') api.track(f.id, { open: 1 }).catch(() => {}); };
  if (f.kind === 'html') { location.hash = 'open/' + f.id; return; }
  if (f.kind === 'link') { window.open(f.url, '_blank', 'noopener'); saw(); return; }
  /* the tab has to open during the tap itself, or the phone blocks it */
  const tab = viewable(f) ? window.open('', '_blank') : null;
  if (tab) { tab.opener = null; tab.document.title = f.title; tab.document.body.textContent = '…'; } else toast('بحضّر الملف…');
  try {
    const u = await limit(api.url(f));
    if (tab) tab.location.replace(u);
    else if (viewable(f)) sheet(f.title, link(u, 'btn pri wide', 'افتح الملف')).classList.add('small');      // the phone kept the tab shut: a real tap always works
    else location.assign(u);
    saw();
  }
  catch (e) { tab?.close(); toast(errText(e), true); }
}

/* ---- keep up with what others changed ---- */
async function catchUp() {
  if (document.visibilityState !== 'visible') { open?.flush(); return; }
  if (!view || open || Date.now() - fresh < 60000 || $('dialog[open]') || /^(mark|import|account|settings)/.test(hash()) || document.activeElement?.matches('input,textarea,select')) return;
  fresh = Date.now();
  try { const r = hash(); await view.reload(); if (hash() === r && !$('dialog[open]')) draw(false); } catch (e) { if (e?.code === '42501') enter(); }
}

if (!api) soon();
else {
  const boot = () => { const r = hash(); if (/^go-/.test(r)) return claim(r.slice(3)); if (!uid && (r === 'new' || r === 'new-instructor')) { ++run; return signUp(r === 'new' ? 'student' : 'instructor'); } return enter(); };
  api.on(id => { if (id === uid) return; uid = id; if (!id && open) { open.leave().catch(() => {}); open = null; } view = null; boot(); });
  addEventListener('hashchange', () => { if (/^go-/.test(hash()) || !uid) boot(); else if (view) route(); });
  document.addEventListener('visibilitychange', catchUp);
  addEventListener('online', () => open?.flush());
}
