/* Start here: who is this, and what do they get to see?
   #new, #new-gn, #new-instructor   ask for an account: the list of kinds, or one of them
   #in-tulp                sign in under the sign of an academy
   #door, #door-gn         the office looks at those pages
   #go-<code>              pick a password with a link from the office, or after a fingerprint
   #forgot                 the password is gone
   #app                    how to get the app on this phone
   ?demo=admin|instructor|student   the same screens with made-up people */
import { real } from './api.js';
import { demo } from './demo.js';
import { office } from './office.js';
import { desk } from './people.js';
import { lesson } from './lesson.js';
import { player, playable } from './player.js';
import { door, keepCard } from './gate.js';
import { shell, morePage } from './shell.js';
import { viewable } from './shared.js';
import { bellOff, bellSync } from './remind.js';
import { alone, keepFresh } from './phone.js';
import { watch } from './device.js';
import { finder, listen } from './finder.js';
import { $, h, link, nm, toast, errText, offline, limit, sheet, button, no } from './ui.js';

const app = $('#app'), conf = window.GN_CONFIG, want = new URLSearchParams(location.search).get('demo');
const ROLES = [['admin', 'شاشة الإدارة'], ['instructor', 'الانستراكتور'], ['student', 'الطالب']];
const api = want !== null ? demo(ROLES.some(r => r[0] === want) ? want : 'admin') : conf?.url ? real(conf) : null;
const OFFICE = { name: 'Meneer Mahmoud Alaswany', phone: '201092444750' };
let uid, who = null, view = null, open = null, run = 0, fresh = 0, poll, mask = null, stuck = false, turn = 0, eyes = null;      // turn: the page that was asked for last; stuck: there was no connection to open with; mask: the person through whose eyes the office is looking
const hash = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; } };
const clearHash = () => history.replaceState(null, '', location.pathname + location.search);

const demoBar = () => api?.demo && h('aside.demo', { 'aria-label': 'نسخة تجربة' }, h('span', null, 'نسخة تجربة، كل البيانات وهمية.'), ROLES.map(([r, t]) => h('a', { href: `?demo=${r}`, 'aria-current': api.role === r ? 'true' : null }, t)));
const maskBar = () => h('aside.demo.mask', { 'aria-label': 'وضع المشاهدة' }, h('span', null, 'بتشوف المنصة زي ما ', h('b', null, nm(mask.name)), ' شايفها.'), button('sm', 'ارجع للإدارة', async () => { const to = `${mask.role}/${mask.id}`; mask = null; history.replaceState(null, '', '#' + to); await enter(); }));
async function out() { if (open) { const o = open; open = null; await o.leave().catch(() => {}); } clearHash(); if (!api.demo) await limit(bellOff(api), 4000).catch(() => {}); await api.signOut(); }
const gate = door({ app, api, office: OFFICE, bar: demoBar, enter, clearHash, who: () => who, away: () => { location.hash = 'accounts'; },
  async leave() { if (uid && !api.demo) { await api.signOut(); uid = null; } who = view = null; } });

/* ---- inside ---- */
async function enter() {
  const mine = ++run; clearInterval(poll); stuck = false; eyes?.(); eyes = null;
  if (!uid) { who = view = null; return gate.signIn(); }
  gate.loading();
  try {
    let w = await limit(api.who()); if (mine !== run) return;
    if (w.role === 'held') { const k = await limit(api.knock()); if (mine !== run) return; if (k.state !== 'in') return hold(k, w); w = await limit(api.who()); if (mine !== run) return; }
    else if (w.role === 'admin' && !api.demo) api.knock().catch(e => console.warn(e));
    who = w; mask = null; if (w.role && !api.demo) keepCard(w.academy);
    if (w.role === 'waiting') return wait();
    if (w.role === 'stopped') return gate.stopped();
    if (!w.role) { who = null; await api.signOut(); toast('الحساب ده مش موجود دلوقتي. سجّل من جديد أو كلم الإدارة.', true); return; }
    const v = await (w.role === 'admin' ? office : desk)({ api, me: w, openFile, out, lookAs, redraw: () => draw(false) }); if (mine !== run) return;
    view = v; fresh = Date.now(); if (/^(new|in-)/.test(hash())) clearHash(); bellSync(api, v.push?.()).catch(() => {}); if (w.role === 'admin' && !api.demo) eyes = watch(api);
    await route();
  } catch (e) { if (mine === run) { stuck = !api.demo && offline(e); gate.trouble(e); } }
}
/* a new device of the office: an old one has to say yes first */
function hold(k, w) {
  who = w; gate.held(k);
  clearInterval(poll); poll = setInterval(async () => { if (document.visibilityState !== 'visible') return; const mine = run; try { const n = await api.knock(); if (mine !== run) return; if (n.state === 'in') { clearInterval(poll); await enter(); } else if (n.state !== k.state || n.code !== k.code) { k = n; gate.held(k); } } catch {} }, 4000);
}
function wait() {
  const look = async loud => { const w = await api.who(); if (w.role !== 'waiting') { clearInterval(poll); await enter(); } else if (loud) toast('لسه مستني الموافقة.'); };
  clearInterval(poll); poll = setInterval(() => { if (document.visibilityState === 'visible') look().catch(() => {}); }, 30000);
  gate.waiting(look);
}
/* the office puts on the glasses of one person: the same screens, but nothing can be changed */
async function lookAs(p) {
  const only = () => no('انت بتتفرج بس. ارجع للإدارة عشان تعدّل.'), mine = ++run;
  const v = await desk({ api: { ...api, home: () => api.peek(p.id), myCode: async () => p.code || null, markDone: async () => only(), saveSession: async () => only(), put: async () => only(), del: async () => only(), many: async () => only(), track: async () => {} }, me: { id: p.id }, openFile, out: () => {}, redraw: () => draw(false), glasses: true });
  if (mine !== run) return;
  mask = { role: p.kind, id: p.id, name: p.name, academy: v.academy }; view = v; if (hash()) location.hash = ''; else draw(true);
}
const search = () => view?.index && finder(view.index());
const frame = (tab, body, hero) => shell(app, { bar: mask ? maskBar : demoBar, nav: view.nav(), tab, body, hero, find: view.index && search, who: mask || who, out: mask ? null : out, me: view.me });
function draw(top) {
  const y = scrollY, r = hash(), { tab, body, hero } = r === 'more' ? { tab: 'more', body: morePage(view.nav(), mask || who, mask ? null : out) } : view.page(r);
  frame(tab, body, hero);
  const t = $('main h1'); document.title = (t ? t.textContent + ' | ' : '') + 'GN+\u200e';
  if (!top) { scrollTo(0, y); return; }
  scrollTo(0, 0);
  if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); }
}
async function route() {
  const r = hash(), id = r.startsWith('open/') ? r.slice(5) : null;
  if (open && open.id === id) return;
  const mine = ++turn, live = () => mine === turn;
  if (open) { const o = open; open = null; await o.leave().catch(() => {}); if (who?.role === 'student' && !mask) await view?.reload().catch(() => {}); if (!view || !live()) return; }
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  if (!view) return;
  if (who.role === 'admin' && !mask && /^door(-[a-z0-9-]+)?$/.test(r)) return gate.signUp(r.slice(5), true);       // how the sign-up page looks to others
  if (!id) return draw(true);
  const f = view.file(id), home = f && view.place(f);
  if (!f || (f.kind !== 'html' && !playable(f))) { location.replace('#library'); return; }
  app.replaceChildren(h('div.load', { role: 'status' }, h('p', null, 'بفتح الملف…')));
  try {
    const ctx = { api, f, who: who.id, track: who.role === 'student', ...paper(f), close: () => { location.hash = home; }, lost: () => enter(), live };
    const o = await (f.kind === 'html' ? lesson(app, ctx) : player(app, ctx));
    if (o) open = o;                                                  // nothing comes back when somebody went elsewhere in the meantime
  } catch (e) {
    if (!live()) return;
    console.error(e); frame('library', [h('h1', null, 'الملف مفتحش'), h('p', null, errText(e)), h('div.row', null, button('pri', 'جرّب تاني', () => route()), h('a.btn', { href: '#' + home }, 'رجوع'))]);
  }
}
/* a PDF carries the name and the number of who reads it, and may be kept only when the office said so. The office itself reads a clean one */
const paper = f => { const boss = who.role === 'admin' && !mask, name = mask ? mask.name : who.name, no = mask ? '' : api.number() && `\u2066${api.number()}\u2069`; return { free: boss || f.free === true, stamp: boss ? null : [name, no].filter(Boolean) }; };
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

/* no connection: look again every few seconds, and open as soon as there is one */
const there = () => limit(api.ping(), 6000).catch(() => false), knock = async () => { if (stuck && document.visibilityState === 'visible' && await there() && stuck) location.reload(); };
setInterval(() => { if (stuck) knock(); }, 4000);

/* ---- keep up with what others changed ---- */
async function catchUp() {
  if (stuck && document.visibilityState === 'visible') return knock();
  if (document.visibilityState !== 'visible') { open?.flush(); return; }
  if (!view || open || mask || view.busy || Date.now() - fresh < 60000 || $('dialog[open]') || /^(mark|import|account|settings|door)/.test(hash()) || document.activeElement?.matches('input,textarea,select')) return;
  fresh = Date.now();
  try { const r = hash(), still = () => hash() === r && !$('dialog[open]') && !document.activeElement?.matches('input,textarea,select'); if (await view.reload(still)) draw(false); } catch (e) { if (e?.code === '42501') enter(); }
}

if (!api) gate.soon(ROLES);
else {
  const boot = () => {
    const r = hash();
    if (/^go-/.test(r)) return gate.claim(r.slice(3));
    if (r === 'app' && alone()) clearHash();                          // inside the app already
    else if (r === 'forgot' || r === 'app') { ++run; clearInterval(poll); document.querySelectorAll('dialog[open]').forEach(d => d.close()); return r === 'app' ? gate.getApp() : gate.forgot(); }
    if (!uid && /^new(-[a-z0-9-]+)?$/.test(r)) { ++run; return gate.signUp(r.slice(4)); }
    if (!uid && /^in-[a-z0-9-]+$/.test(r)) { ++run; clearInterval(poll); return gate.signIn(r.slice(3)); }
    return enter();
  };
  /* a pass that has to be renewed first keeps a phone without a connection waiting: say so */
  const until = api.demo ? 0 : api.kept(); let waits = [];
  const cut = () => { if (uid || stuck) return; stuck = true; gate.trouble({ code: 'slow' }); }, look = () => there().then(yes => { if (!yes && waits.length) cut(); });
  if (until) { gate.loading(); waits = [setTimeout(look, 7000), setTimeout(cut, 30000)]; if (navigator.onLine === false) cut(); else if (until < Date.now() + 9e4) look(); }
  api.on((id, lost) => { waits.forEach(clearTimeout); waits = []; if (lost) return cut(); if (id === uid) return; uid = id; if (!id && open) { open.leave().catch(() => {}); open = null; } view = null; boot(); });
  addEventListener('hashchange', () => { if (/^(go-|(forgot|app)$)/.test(hash()) || !uid || !view) boot(); else route(); });
  document.addEventListener('visibilitychange', catchUp);
  /* the other side of the day: the painting changes too */
  addEventListener('gn-theme', () => { if (view && uid && !open && $('.shell')) draw(false); else gate.repaint(); });
  listen(() => { if (!view || open || !$('.shell')) return false; search(); return true; });
  /* nothing half done that a reload would throw away */
  keepFresh(() => !open && !mask && !view?.busy && !$('dialog[open]') && !document.activeElement?.matches('input,textarea,select') && (view || ![...document.querySelectorAll('.door input')].some(i => i.value)));
  addEventListener('online', () => { if (stuck) knock(); else open?.flush(); });
}
