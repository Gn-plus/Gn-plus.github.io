/* What students see: sign in, ask to join, lessons, the lesson itself. */
import { connect } from './backend.js';
import { connect as demo } from './demo.js';
import { show } from './viewer.js';
import {
  $, h, mount, field, busy, toast, errText, icon, node, header, footer, link, wa, ltr, digits, ago, mins, draw, limit, nm, PHONE,
} from './ui.js';

const app = $('#app');
const params = new URLSearchParams(location.search);
const isDemo = params.has('demo');
const B = isDemo ? demo('student') : window.MM_CONFIG ? connect(window.MM_CONFIG) : null;
let user, me, lessons = [], prog, open = null, hold = false;

const device = (() => {
  let id; try { id = localStorage.getItem('mm:device') || Math.random().toString(36).slice(2, 10); localStorage.setItem('mm:device', id); } catch { id = 'x'; }
  const u = navigator.userAgent;
  return { id, name: /iPhone|iPad/.test(u) ? 'iPhone' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'Mac' : 'جهاز' };
})();

const page = (...body) => mount(app, isDemo && demoBar(), header(user && h('button.btn.quiet', { type: 'button', onclick: () => B.signOut() }, 'خروج')), h('main.wrap', null, body), footer());
const demoBar = () => h('div.demo', null, 'دي تجربة ببيانات وهمية. اكتب أي إيميل وباسورد وادخل.');
const loading = t => page(h('p.load', { role: 'status' }, t));

/* the signpost: the mark of the platform, and the way to the next lesson */
const signpost = rows => draw(`<svg class="post" viewBox="0 0 300 250" role="img" aria-label="لافتة طريق هولندية">
<path class="road" d="M30 250C70 196 120 190 150 150S236 92 270 40"/><path class="dash" d="M30 250C70 196 120 190 150 150S236 92 270 40"/>
<rect class="pole" x="143" y="44" width="14" height="206"/>
${rows.map(([a, b], i) => `<g transform="translate(${i % 2 ? 62 : 46} ${30 + i * 50})"><path class="arm" d="${i % 2 ? 'M0 0H168L192 19 168 38H0Z' : 'M24 0H192V38H24L0 19Z'}"/><circle class="c" cx="${i % 2 ? 24 : 168}" cy="19" r="13"/><text class="t1" x="${i % 2 ? 24 : 168}" y="24" text-anchor="middle">${i + 1}</text><text class="t2" x="${i % 2 ? 48 : 144}" y="25" text-anchor="${i % 2 ? 'start' : 'end'}">${a}</text><text class="t3" x="${i % 2 ? 160 : 32}" y="25" text-anchor="${i % 2 ? 'end' : 'start'}">${b}</text></g>`).join('')}</svg>`);

/* ---- sign in and sign up ---- */
function showAuth(tab = 'in') {
  const email = field('الإيميل', { type: 'email', autocomplete: 'username', required: true, dir: 'ltr', inputMode: 'email' });
  const tabs = h('div.tabs', { role: 'tablist' }, [['in', 'دخول'], ['new', 'حساب جديد']].map(([k, t]) =>
    h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === tab), onclick: () => showAuth(k) }, t)));
  let form;
  if (tab === 'in') {
    const pass = field('الباسورد', { type: 'password', autocomplete: 'current-password', required: true, dir: 'ltr' });
    form = h('form', { onsubmit(e) { e.preventDefault(); busy(go, () => B.signIn(email.input.value.trim().toLowerCase(), pass.input.value)); } },
      email, pass);
    const go = h('button.btn.pri.wide', { type: 'submit' }, 'دخول');
    form.append(go, h('button.text', { type: 'button', onclick: () => showForgot(email.input.value) }, 'نسيت الباسورد؟'));
  } else {
    const who = details();
    const pass = field('الباسورد', { type: 'password', autocomplete: 'new-password', required: true, minLength: 8, dir: 'ltr' }, '8 حروف أو أكتر.');
    const go = h('button.btn.pri.wide', { type: 'submit' }, 'اعمل حساب');
    form = h('form', { onsubmit(e) {
      e.preventDefault();
      busy(go, async () => {
        const d = who.read(); if (!d) return;
        let made = false;
        hold = true;
        try { await B.signUp(email.input.value.trim().toLowerCase(), pass.input.value); made = true; await B.join(d); }
        catch (x) { if (!made) throw x; toast(errText(x), true); }   // the account exists: enter() asks for the details again
        finally { hold = false; }
        await enter();
      });
    } }, who.els, email, pass, h('p.note', null, 'بعد ما تسجل، مينير محمود بيوافق على حسابك وبعدها الدروس بتفتح.'), go);
  }
  page(h('div.gate', null,
    h('div', null, h('h1', null, tab === 'in' ? 'ادخل على دروسك' : 'اعمل حساب جديد'), tabs, form),
    signpost([['Hallo', 'A1'], ['Wonen', 'A1'], ['Werken', 'A2']])));
}
function details() {
  const name = field('اسمك بالكامل', { autocomplete: 'name', required: true, minLength: 2, maxLength: 60 });
  const phone = field('رقم الواتساب', { type: 'tel', autocomplete: 'tel', required: true, maxLength: 20, dir: 'ltr', inputMode: 'tel' });
  const hint = field('مجموعتك أو الأكاديمية', { maxLength: 120 }, 'اختياري. مثلًا: A1 السبت.');
  return {
    els: [name, phone, hint],
    read() {
      const d = { name: name.input.value.trim().replace(/\s+/g, ' '), phone: digits(phone.input.value), hint: hint.input.value.trim() };
      if (d.name.length < 2) { toast('اكتب اسمك بالكامل.', true); name.input.focus(); return null; }
      if (d.phone.replace(/\D/g, '').length < 8) { toast('رقم الواتساب ناقص. راجعه.', true); phone.input.focus(); return null; }
      return d;
    },
  };
}
function showForgot(v = '') {
  const email = field('الإيميل اللي سجلت بيه', { type: 'email', value: v, required: true, dir: 'ltr', autocomplete: 'username' });
  const go = h('button.btn.pri.wide', { type: 'submit' }, 'ابعتلي رابط');
  page(h('div.one', null, h('h1', null, 'باسورد جديد'), h('p', null, 'هيوصلك إيميل فيه رابط تختار منه باسورد جديد. بص في الـ Spam لو ملقيتوش.'),
    h('form', { onsubmit(e) {
      e.preventDefault();
      busy(go, async () => { await B.sendReset(email.input.value.trim().toLowerCase()); toast('الرابط اتبعت على الإيميل.'); showAuth(); });
    } }, email, go, h('button.text', { type: 'button', onclick: () => showAuth() }, 'رجوع للدخول'))));
}
async function showReset(code) {
  loading('ثانية واحدة…');
  let email;
  try { email = await B.resetEmail(code); } catch (e) { showForgot(); toast(errText(e), true); return; }
  const pass = field('الباسورد الجديد', { type: 'password', autocomplete: 'new-password', required: true, minLength: 8, dir: 'ltr' }, '8 حروف أو أكتر.');
  const go = h('button.btn.pri.wide', { type: 'submit' }, 'احفظ الباسورد');
  page(h('div.one', null, h('h1', null, 'اختار باسورد جديد'), h('p', null, 'للحساب ', ltr(email)),
    h('form', { onsubmit(e) {
      e.preventDefault();
      busy(go, async () => {
        await B.finishReset(code, pass.input.value);
        history.replaceState(null, '', location.pathname);
        toast('الباسورد اتغير.');
        await B.signIn(email, pass.input.value);
      });
    } }, pass, go)));
}

/* signed in, but the request never reached the teacher (the net dropped half way) */
function showJoin() {
  const who = details(), go = h('button.btn.pri.wide', { type: 'submit' }, 'ابعت الطلب');
  page(h('div.one', null, h('h1', null, 'كمّل بياناتك'), h('p', null, 'عشان مينير محمود يعرف مين اللي سجل.'),
    h('form', { onsubmit(e) { e.preventDefault(); busy(go, async () => { const d = who.read(); if (d) { await B.join(d); await enter(); } }); } }, who.els, go)));
}

let poll;
function showPending() {
  const check = async quiet => {
    const m = await B.me();
    if (m?.status !== 'pending') { clearInterval(poll); me = m; await enter(); if (m?.status === 'active') toast('حسابك اتفعّل. أهلًا بيك!'); }
    else if (!quiet) toast('لسه مستني الموافقة.');
  };
  clearInterval(poll);
  poll = setInterval(() => { if (document.visibilityState === 'visible') check(true).catch(() => {}); }, isDemo ? 2000 : 30000);
  const go = h('button.btn', { type: 'button', onclick: () => busy(go, () => check()) }, 'شوف لو وافق');
  page(h('div.one.mid', null, node('…', { size: 92 }), h('h1', null, 'طلبك وصل'),
    h('p', null, 'مستني موافقة مينير محمود. أول ما يوافق، الدروس هتظهر هنا لوحدها.'),
    isDemo && h('p.note', null, 'في التجربة الموافقة بتيجي لوحدها بعد 6 ثواني.'),
    h('div.row', null, link(wa(PHONE, `أهلًا مينير محمود، أنا ${me.name}. سجلت على المنصة ومستني الموافقة.`), 'btn pri', 'ابعتله على واتساب'), go)));
}
const showBlocked = () => page(h('div.one.mid', null, h('h1', null, 'حسابك واقف دلوقتي'),
  h('p', null, 'كلم مينير محمود عشان يرجعهولك.'), link(wa(PHONE, `أهلًا مينير محمود، أنا ${me.name}. حسابي على المنصة واقف.`), 'btn pri', 'كلمه على واتساب')));

/* ---- lessons ---- */
const mine = L => me.admin || L.all || L.groups?.some(g => me.groups?.includes(g));
const byOrder = (a, b) => (a.n || 99) - (b.n || 99);
function showList() {
  const P = prog?.L || {};
  const last = lessons.filter(l => P[l.id]?.t).sort((a, b) => P[b.id].t - P[a.id].t)[0];
  const next = last && (P[last.id].p ?? 0) < 1 ? last : lessons.find(l => !P[l.id]) || last || lessons[0];
  const first = me.name.split(' ')[0];
  page(
    h('h1', null, me.admin ? 'كل الدروس المنشورة' : `أهلًا يا ${first}`),
    !lessons.length ? h('p.empty', null, 'لسه مفيش دروس مفتوحة ليك. أول ما ينزل درس هتلاقيه هنا.') : [
      !me.admin && h('a.sign', { href: '#' + next.id },
        node(lessons.indexOf(next) + 1, { pct: P[next.id]?.p, on: !!P[next.id], size: 74 }),
        h('span', null, h('b', null, nm(next.title)), h('small', null, P[next.id] ? `آخر مرة ${ago(P[next.id].t)}` : next.sub)),
        h('span.btn.pri', null, P[next.id] ? 'كمّل' : 'ابدأ')),
      (me.admin || lessons.length > 1) && h('ol.route', null, lessons.map((l, i) => {
        const p = P[l.id];
        return h('li', null, h('a', { href: '#' + l.id }, node(i + 1, { pct: p?.p, on: !!p }),
          h('span', null, h('b', null, nm(l.title)), h('small', null, [l.level, l.sub].filter(Boolean).join('، ')),
            p && h('small.did', null, [p.m ? `ذاكرت ${mins(p.m)}` : 'فتحته', ago(p.t)].join('، ')))));
      })),
    ],
    me.admin && h('p.note', null, 'انت داخل بحساب المدرس. ', h('a', { href: 'admin/' }, 'افتح الداشبورد')));
}

async function showLesson(L) {
  loading('بفتح الدرس…');
  const key = `mm:s:${user.uid}:${L.id}`, track = !me.admin;
  let html, cloud = null, cached = null;
  try {
    [html, cloud] = await limit(Promise.all([B.html(L), track ? B.state(L.id).catch(() => null) : null]), 60000);
  } catch (e) {
    console.error(e);
    page(h('div.one', null, h('h1', null, 'الدرس مفتحش'), h('p', null, e?.code === 'permission-denied' ? 'الدرس ده مش مفتوح لحسابك دلوقتي.' : errText(e)),
      h('div.row', null, h('button.btn.pri', { type: 'button', onclick: () => showLesson(L) }, 'جرّب تاني'), h('a.btn', { href: '#' }, 'الدروس'))));
    return;
  }
  if (location.hash.slice(1) !== L.id) return;                 // left while it was loading
  if (track) try { cached = JSON.parse(localStorage.getItem(key)); } catch {}
  const from = cached && cached.c > (cloud?.c || 0) ? cached : cloud;
  const state = from ? JSON.parse(from.d) : {};

  let t = { open: 1 }, dirty = !!from && from === cached, timer, saving = null;
  const later = ms => { clearTimeout(timer); timer = setTimeout(flush, ms); };
  const put = () => { const r = { d: JSON.stringify(state), c: Date.now() }; try { localStorage.setItem(key, JSON.stringify(r)); } catch {} return r; };
  async function flush() {
    if (!track) return;
    if (saving) return saving.then(flush);
    const part = t, s = dirty && put(); t = {}; dirty = false;
    if (!s && !Object.keys(part).length) return;
    v.say('بيتحفظ…');
    saving = (async () => {
      try {
        if (s && s.d.length < 480000) await B.saveState(L.id, s.d, s.c);
        if (Object.keys(part).length) await B.track(L.id, part, device);
        v.say('محفوظ');
      } catch (e) {
        console.error(e);
        /* keep it and try again: nothing the student did is lost */
        dirty ||= !!s;
        t = { ...part, ...t, open: part.open || t.open, min: (part.min || 0) + (t.min || 0) || undefined,
          quiz: [...(part.quiz || []), ...(t.quiz || [])], miss: { ...part.miss, ...t.miss } };
        v.say('مش متصل، هيتحفظ لما النت يرجع');
        if (e?.code === 'permission-denied') return enter();
        later(20000);
      } finally { saving = null; }
    })();
    return saving;
  }
  const v = show(app, {
    title: L.title, html, state, onClose: () => { location.hash = ''; },
    onTouch() { if (!dirty) { dirty = true; later(6000); } put(); },
    onMinute(n) { t.min = (t.min || 0) + n; flush(); },
    onReport(o) {
      if (Array.isArray(o.items)) t.items = o.items.slice(0, 8).map(i => ({ k: String(i.k), label: String(i.label), v: +i.v || 0, ...(i.of ? { of: +i.of } : {}) }));
      if (o.pct != null) t.pct = Math.max(0, Math.min(1, +o.pct || 0));
      if (o.quiz) t.quiz = [...(t.quiz || []), { s: +o.quiz[0] || 0, n: +o.quiz[1] || 0, t: Date.now() }];
      for (const m of o.miss || []) { t.miss ??= {}; const k = String(m).slice(0, 80); if (k) t.miss[k] = (t.miss[k] || 0) + 1; }
      if (!dirty) later(o.quiz ? 800 : 6000);
    },
  });
  open = { id: L.id, async leave() { clearTimeout(timer); v.close(); open = null; await flush(); clearTimeout(timer); }, flush };
  flush();
}

/* ---- moving around ---- */
async function route() {
  const id = location.hash.slice(1);
  if (open?.id === id) return;
  if (open) { await open.leave(); if (!user) return; prog = await B.progress().catch(() => prog); }
  if (!user || me?.status !== 'active') return;
  const L = lessons.find(l => l.id === id);
  if (L) return showLesson(L);
  if (id) { history.replaceState(null, '', location.pathname + location.search); toast('الدرس ده مش مفتوح لحسابك.', true); }
  showList();
  scrollTo(0, 0);
}
async function enter() {
  clearInterval(poll);
  if (open) { const o = open; open = null; document.querySelector('.viewer')?.remove(); o.flush = () => {}; }
  loading('ثانية واحدة…');
  try {
    me = await limit(B.me());
    if (!me) {
      if (!await limit(B.admin.is())) return showJoin();
      me = { name: 'مينير محمود', status: 'active', admin: true };
    }
    if (me.status === 'pending') return showPending();
    if (me.status !== 'active') return showBlocked();
    [lessons, prog] = await limit(Promise.all([B.lessons(), me.admin ? null : B.progress()]));
    lessons = lessons.filter(mine).sort(byOrder);
    await route();
  } catch (e) {
    console.error(e);
    page(h('div.one', null, h('h1', null, 'مقدرناش نوصل للمنصة'), h('p', null, errText(e)), h('button.btn.pri', { type: 'button', onclick: enter }, 'جرّب تاني')));
  }
}

/* A lesson that reloads itself can land here, inside its own frame. The viewer puts its page back. */
const framed = (() => { try { return window.parent !== window && !!window.parent.__mm; } catch { return false; } })();
if (framed) mount(app);
else if (!B) {
  page(h('div.gate', null, h('div', null, h('h1', null, 'المنصة بتتجهز'), h('p', null, 'الدروس هتفتح هنا قريب.')), signpost([['Hallo', 'A1'], ['Wonen', 'A1'], ['Werken', 'A2']])));
} else {
  addEventListener('hashchange', route);
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') open?.flush(); });
  const code = params.get('mode') === 'resetPassword' && params.get('oobCode');
  loading('ثانية واحدة…');
  B.onUser(u => {
    user = u;
    if (hold) return;
    if (u) return enter();
    clearInterval(poll); me = null;
    if (open) { const o = open; open = null; o.flush = () => {}; }
    code ? showReset(code) : showAuth();
  });
}
