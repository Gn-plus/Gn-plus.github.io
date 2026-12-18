/* Start here: who is this, and what do they get to see?
   #new, #new-instructor   ask for an account
   #go-<code>              pick a password with a link from the office
   ?demo=admin|instructor|student   the same screens with made-up people */
import { real } from './api.js';
import { demo } from './demo.js';
import { office } from './office.js';
import { desk } from './people.js';
import { lesson } from './lesson.js';
import { player, playable } from './player.js';
import { door } from './gate.js';
import { shell, morePage } from './shell.js';
import { viewable } from './shared.js';
import { $, h, link, toast, errText, limit, sheet, button } from './ui.js';

const app = $('#app'), conf = window.GN_CONFIG, want = new URLSearchParams(location.search).get('demo');
const ROLES = [['admin', 'شاشة الإدارة'], ['instructor', 'الانستراكتور'], ['student', 'الطالب']];
const api = want !== null ? demo(ROLES.some(r => r[0] === want) ? want : 'admin') : conf?.url ? real(conf) : null;
const OFFICE = { name: 'Meneer Mahmoud Alaswany', phone: '201092444750' };
let uid, who = null, view = null, open = null, run = 0, fresh = 0, poll;
const hash = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; } };
const clearHash = () => history.replaceState(null, '', location.pathname + location.search);

const demoBar = () => api?.demo && h('aside.demo', { 'aria-label': 'نسخة تجربة' }, h('span', null, 'نسخة تجربة، كل البيانات وهمية.'), ROLES.map(([r, t]) => h('a', { href: `?demo=${r}`, 'aria-current': api.role === r ? 'true' : null }, t)));
async function out() { if (open) { const o = open; open = null; await o.leave().catch(() => {}); } clearHash(); await api.signOut(); }
const gate = door({ app, api, office: OFFICE, bar: demoBar, enter, clearHash, name: () => who?.name || '',
  async leave() { if (uid && !api.demo) { await api.signOut(); uid = null; } who = view = null; } });

/* ---- inside ---- */
async function enter() {
  const mine = ++run; clearInterval(poll);
  if (!uid) { who = view = null; return gate.signIn(); }
  gate.loading();
  try {
    const w = await limit(api.who()); if (mine !== run) return;
    who = w;
    if (w.role === 'waiting') return wait();
    if (w.role === 'stopped') return gate.stopped();
    if (!w.role) { who = null; await api.signOut(); toast('الحساب ده مش موجود دلوقتي. سجّل من جديد أو كلم الإدارة.', true); return; }
    const v = await (w.role === 'admin' ? office : desk)({ api, me: w, openFile, out, redraw: () => draw(false) }); if (mine !== run) return;
    view = v; fresh = Date.now(); if (/^new/.test(hash())) clearHash();
    await route();
  } catch (e) { if (mine === run) gate.trouble(e); }
}
function wait() {
  const look = async loud => { const w = await api.who(); if (w.role !== 'waiting') { clearInterval(poll); await enter(); } else if (loud) toast('لسه مستني الموافقة.'); };
  clearInterval(poll); poll = setInterval(() => { if (document.visibilityState === 'visible') look().catch(() => {}); }, 30000);
  gate.waiting(look);
}
const frame = (tab, body) => shell(app, { bar: demoBar, nav: view.nav(), tab, body, who, out, me: view.me });
function draw(top) {
  const y = scrollY, r = hash(), { tab, body } = r === 'more' ? { tab: 'more', body: morePage(view.nav(), who, out) } : view.page(r);
  frame(tab, body);
  const t = $('main h1'); document.title = (t ? t.textContent + ' | ' : '') + 'GN+\u200e';
  if (!top) { scrollTo(0, y); return; }
  scrollTo(0, 0);
  if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); }
}
async function route() {
  const r = hash(), id = r.startsWith('open/') ? r.slice(5) : null;
  if (open && open.id === id) return;
  if (open) { const o = open; open = null; await o.leave().catch(() => {}); if (who?.role === 'student') await view?.reload().catch(() => {}); if (!view || hash() !== r) return; }
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  if (!view) return;
  if (!id) return draw(true);
  const f = view.file(id), home = f && view.place(f);
  if (!f || (f.kind !== 'html' && !playable(f))) { location.replace('#library'); return; }
  app.replaceChildren(h('div.load', { role: 'status' }, h('p', null, 'بفتح الملف…')));
  try {
    const ctx = { api, f, who: who.id, track: who.role === 'student', close: () => { location.hash = home; }, lost: () => enter() };
    const o = await (f.kind === 'html' ? lesson(app, ctx) : player(app, ctx));
    if (hash() !== r) { await o.leave(); draw(true); } else open = o;
  } catch (e) {
    if (hash() !== r) return;
    console.error(e); frame('library', [h('h1', null, 'الملف مفتحش'), h('p', null, errText(e)), h('div.row', null, button('pri', 'جرّب تاني', () => route()), h('a.btn', { href: '#' + home }, 'رجوع'))]);
  }
}
async function openFile(f) {
  const saw = () => { if (who.role === 'student') api.track(f.id, { open: 1 }).catch(() => {}); };
  if (f.kind === 'html' || playable(f)) { location.hash = 'open/' + f.id; return; }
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
  try { const r = hash(), still = () => hash() === r && !$('dialog[open]') && !document.activeElement?.matches('input,textarea,select'); if (await view.reload(still)) draw(false); } catch (e) { if (e?.code === '42501') enter(); }
}

if (!api) gate.soon(ROLES);
else {
  const boot = () => {
    const r = hash();
    if (/^go-/.test(r)) return gate.claim(r.slice(3));
    if (!uid && (r === 'new' || r === 'new-instructor')) { ++run; return gate.signUp(r === 'new' ? 'student' : 'instructor'); }
    return enter();
  };
  api.on(id => { if (id === uid) return; uid = id; if (!id && open) { open.leave().catch(() => {}); open = null; } view = null; boot(); });
  addEventListener('hashchange', () => { if (/^go-/.test(hash()) || !uid) boot(); else if (view) route(); });
  document.addEventListener('visibilitychange', catchUp);
  addEventListener('online', () => open?.flush());
}
