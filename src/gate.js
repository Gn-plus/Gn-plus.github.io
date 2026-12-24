/* The front door: signing in, asking for an account, a forgotten password, picking a new one, waiting for the office.
   Beside it hangs a tile tableau that follows the clock: painted by day, lit up at night. */
import { $, h, mount, field, form, button, doer, link, wa, first, toast, errText, offline, limit, phoneOf, showPhone, icon, nm, no } from './ui.js';
import { logo, crest, weak, weigh } from './shared.js';
import { tableau } from './tableau.js';
import { able, known, ready, touch } from './finger.js';
import { alone, appCard, installer } from './phone.js';

const LEVELS = ['A0', 'A1', 'A2', 'B1', 'B2', 'C1'];
/* the greeting of the hour, in the two languages of the house */
const GREET = { morning: ['Goedemorgen', 'Guten Morgen', 'صباح الخير'], day: ['Goedemiddag', 'Guten Tag', 'نهارك سعيد'], evening: ['Goedenavond', 'Guten Abend', 'مساء الخير'] };
const hour = () => new Date().getHours(), part = () => hour() >= 5 && hour() < 12 ? 'morning' : hour() >= 12 && hour() < 18 ? 'day' : 'evening';
const phone = matchMedia('(max-width:899px)');

function speak(list) {
  const s = window.speechSynthesis; if (!s) return;
  s.cancel();
  for (const [text, lang] of list) { const u = new SpeechSynthesisUtterance(text); u.lang = lang; u.rate = .85; const v = s.getVoices().find(v => v.lang.replace('_', '-').startsWith(lang.slice(0, 2))); if (v) u.voice = v; s.speak(u); }
}
function picture() {
  const [nl, de, ar] = GREET[part()], night = part() === 'evening', hear = 'speechSynthesis' in window, box = h('div.pic-in');
  const paint = () => mount(box, tableau({ night, wide: phone.matches }));
  paint(); phone.addEventListener('change', () => box.isConnected && paint());
  return h('div.pic', { cls: night ? 'night' : '' }, box,
    h(hear ? 'button.groet' : 'div.groet', { ...(hear ? { type: 'button', onclick: () => speak([[nl, 'nl-NL'], [de, 'de-DE']]) } : {}) },
      h('span.nl', { lang: 'nl' }, nl), h('span.de', { lang: 'de' }, de), h('span.ar', null, hear && icon('sound'), ar)));
}

/* the sign of the academy of whoever was here last: it hangs on the door before anybody signs in */
const CARD = 'gn:card';
const card = () => { try { return JSON.parse(localStorage.getItem(CARD)); } catch { return null; } };
export const keepCard = a => { try { a && !a.plain ? localStorage.setItem(CARD, JSON.stringify(a)) : localStorage.removeItem(CARD); } catch {} };

export function door({ app, api, office, bar, enter, leave, clearHash, who, away }) {
  const say = text => wa(office.phone, text), name = () => who()?.name || '', route = () => location.hash.slice(1);
  let trial = false;                                                   // the office is only looking what the sign-up page is like
  let offered = false;                                                 // did this person come by the list of kinds, or by the link of one academy?
  const contact = () => [h('span', null, 'إدارة GN+\u200e: ', h('bdi', { dir: 'auto' }, office.name)), link(wa(office.phone), '', showPhone(office.phone))];
  /* the picture stays where it is while the page beside it changes */
  function paint({ low, menu, sign, of } = {}, ...body) {
    let f = $('.front', app); const fresh = !f || f.trial !== trial;
    if (fresh) { f = h('div.front', null, h('main.door', null, h('div.door-top'), h('div.door-in'), h('footer.door-foot')), picture()); f.trial = trial; mount(app, trial ? h('aside.demo.mask', { 'aria-label': 'معاينة' }, h('span', null, 'دي صفحة التسجيل زي ما بتظهر للناس.'), button('sm', 'ارجع للإدارة', away)) : bar?.(), f);
      if (trial) f.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (!a) return; e.preventDefault(); const m = /^#new(?:-(.+))?$/.exec(a.getAttribute('href')); if (m) location.hash = 'door' + (m[1] ? '-' + m[1] : ''); }); }
    mount($('.door-top', f), logo(), crest(sign) && sign.slug !== 'gn' && [h('i', { 'aria-hidden': 'true' }), crest(sign)]); mount($('.door-foot', f), contact());
    f.classList.toggle('low', !!low);
    mount($('.door-in', f), menu && h('nav.switch', { 'aria-label': 'الدخول أو حساب جديد' }, [[of ? 'in-' + of.slug : '', 'دخول', 'in'], [of ? 'new-' + of.slug : 'new', 'حساب جديد', 'new']].map(([r, t, k]) => h('a', { href: '#' + r, 'aria-current': k === menu ? 'page' : null }, t))), body);
    if (!fresh) { scrollTo(0, 0); const t = $('.door h1', f); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); } }
  }
  const passField = (label, isNew) => field(label, { type: 'password', sign: 'lock', autocomplete: isNew ? 'new-password' : 'current-password', required: true, dir: 'ltr', ...(isNew ? { minLength: 8, maxLength: 72 } : {}) }, isNew && '8 حروف أو أكتر. مثلا 3 كلمات ورا بعض.');
  const phoneField = () => field('رقم الموبايل', { type: 'tel', sign: 'phone', inputMode: 'tel', autocomplete: 'username', name: 'username', required: true, dir: 'ltr', maxLength: 22, placeholder: '01012345678' });

  /* an academy of its own right: neither the plain kind nor the house itself */
  const guest = a => a && !a.plain && a.slug !== 'gn' ? a : null;
  /* its sign over the whole width, above signing in and signing up alike */
  const plate = (a, ...under) => h('div.plate', { vars: { c: a.color } }, crest(a, 'big'), h('div.under', null, under));

  /* slug: the academy whose students come in here; without one it is everybody's door */
  async function signIn(slug) {
    trial = false; weak(false); let a = null;
    if (slug) {
      const at = route(), was = card(); if (was?.slug === slug) a = guest(was);
      if (!a) { paint({ menu: 'in' }, h('h1', null, 'أهلًا وسهلًا'), h('p.lead', { role: 'status' }, 'ثانية واحدة…')); try { a = guest((await facts(slug, true)).academies.find(x => x.slug === slug)); } catch (e) { console.error(e); } if (route() !== at) return; }
    }
    const tel = phoneField(), pass = passField('الباسورد'), hello = h('p.notice', { hidden: true }), finger = known();
    const word = form('دخول', async () => { await api.signIn(tel.value, pass.input.value); if (!api.demo) weigh(api, pass.input.value); }, tel, pass); if (finger) { ready(api).catch(() => {}); word.lastChild.classList.remove('pri'); }      // one main button on a page
    const next = h('div', { hidden: true });
    paint({ menu: 'in', sign: a ? null : card(), of: a }, a ? plate(a, h('h1', null, nm(`أهلًا بطلاب ${a.name}`))) : h('h1', null, 'أهلًا وسهلًا في GN+\u200e'), h('p.lead', null, finger ? 'ادخل ببصمتك، أو برقم موبايلك والباسورد.' : 'ادخل برقم موبايلك والباسورد.'), hello,
      finger && [h('div.quickly', null, form([icon('finger'), 'ادخل بالبصمة'], async () => {
        const r = await touch(api); if (r.token) try { return await api.signInWith(r.token); } catch (e) { console.error(e); }
        location.hash = 'go-' + r.code;                                // the finger was right all the same: a new password opens the door too
      })), h('p.or', null, h('span', null, 'أو بالباسورد'))],
      word, h('p.help', null, h('a', { href: '#forgot' }, 'نسيت الباسورد؟'), !alone() && h('a', { href: '#app' }, 'نزّل التطبيق')), a ? h('p.help', null, h('a', { href: '#' }, nm(`مش طالب في ${a.name}؟`))) : next);
    facts(slug || null, !a).then(d => {
      if (!hello.isConnected) return; if (office.hello) { mount(hello, office.hello); hello.hidden = false; }
      const list = a || !d.join.student ? [] : d.academies.filter(guest); if (!list.length) return;
      mount(next, h('h2.kindhead', null, 'طالب في أكاديمية؟'), h('div.kinds', null, list.map(x => h('a.kindcard', { href: '#in-' + x.slug }, crest(x), h('span', null, h('b', null, nm(`طلاب ${x.name}`)), h('small', null, 'الدخول والتسجيل من هنا')))))); next.hidden = false;
    }).catch(() => {});
  }
  /* whoever forgot the password picks a new one after a fingerprint, or lets the office know that a link is wanted */
  async function forgot() {
    trial = false; const at = route(), finger = await able(); if (route() !== at) return;
    if (finger) ready(api).catch(() => {});
    const tel = phoneField(), wish = form('اطلب لينك من الإدارة', async () => {
      const n = phoneOf(tel.value); if (!/^\d{8,15}$/.test(n)) throw { error: 'phone' };
      if (n === phoneOf(office.phone)) no('ده رقم الإدارة نفسها، ومفيش حد يبعتلها لينك. لو البصمة مش متشغّلة، اطلب اللينك من المحادثة اللي اتعملت فيها المنصة.');
      await api.account('forgot', { phone: n });
      paint({ sign: card() }, h('h1', null, 'طلبك وصل للإدارة'), h('p.lead', null, 'لو الرقم ', showPhone(n), ' عليه حساب، هيوصلك لينك على واتساب تختار منه باسورد جديد.'),
        h('div.stack', null, link(say(`أهلًا، نسيت الباسورد بتاع منصة GN+\u200e وطلبت لينك جديد. رقمي ${n.replace(/^20(1\d{9})$/, '0$1')}.`), 'btn wide', icon('chat'), 'فكّر الإدارة على واتساب')), h('p.help', null, h('a', { href: '#' }, 'رجوع')));
    }, tel);
    if (finger) wish.lastChild.classList.remove('pri');
    paint({ sign: card() }, h('h1', null, 'نسيت الباسورد؟'),
      finger ? [h('p.lead', null, 'أكّد ببصمتك واختار باسورد جديد على طول.'), form([icon('finger'), 'أكّد بالبصمة'], async () => { const r = await touch(api); location.hash = 'go-' + r.code; }), h('p.hint', null, 'تنفع لو شغّلت البصمة على المنصة قبل كده: الصباع أو الوش أو رقم قفل الجهاز.'), h('p.or', null, h('span', null, 'أو من الإدارة'))]
        : h('p.lead', null, 'اكتب رقم موبايلك، وهيوصلك لينك على واتساب تختار منه باسورد جديد.'),
      wish, h('p.help', null, h('a', { href: '#' }, 'رجوع')));
  }
  /* the page that goes round: how to get the app on this very phone */
  const getApp = () => { trial = false; paint({ low: true }, h('h1', null, 'تطبيق GN+\u200e'), h('p.lead', null, 'كورساتك ومواعيدك من أيقونة على موبايلك. مجاني، ومن غير متجر.'), appCard(), installer(), h('p.help', null, h('a', { href: '#' }, 'افتح المنصة من المتصفح'))); };
  /* what the office wrote for the front door */
  async function facts(want, logos) {
    const d = await limit(api.door(want, logos)); for (const k of ['name', 'phone', 'hello']) if (d.office?.[k]) office[k] = d.office[k];
    const f = $('.door-foot', app); if (f) mount(f, contact()); return d;
  }

  /* '' is the list of kinds, 'instructor', or the short name of an academy */
  async function signUp(slug, look = false) {
    trial = look; const at = route(); paint({ menu: 'new', low: true }, h('h1', null, 'اعمل حسابك'), h('p.lead', { role: 'status' }, 'ثانية واحدة…'));
    let d; try { d = await facts(slug, true); } catch (e) { if (route() === at) { console.error(e); paint({ menu: 'new', low: true }, h('h1', null, 'اعمل حسابك'), h('p.lead', null, errText(e)), button('pri wide', 'جرّب تاني', () => signUp(slug, look))); } return; }
    if (route() !== at) return;
    const a = d.academies.find(x => x.slug === slug), open = slug === 'instructor' ? d.join.instructor : d.join.student;
    if (slug ? !open : !d.join.student && !d.join.instructor) return paint({ menu: 'new', low: true, sign: a }, h('h1', null, 'التسجيل مقفول دلوقتي'), h('p.lead', null, 'كلم الإدارة وهي تعملك حساب.'), link(say('أهلًا، عايز حساب على منصة GN+\u200e.'), 'btn pri wide', icon('chat'), 'كلم الإدارة على واتساب'));
    if (slug === 'instructor' || a) join(a); else choose(d);
  }
  function choose({ academies, join: open }) {
    offered = true; const one = (to, sign, t, sub) => h('a.kindcard', { href: '#new-' + to }, sign, h('span', null, h('b', null, t), sub && h('small', null, sub))), plain = academies.find(a => a.plain), home = academies.find(a => a.slug === 'gn'), others = academies.filter(a => a !== plain && a !== home);
    paint({ menu: 'new', low: true }, h('h1', null, 'اعمل حسابك'), h('p.lead', null, 'اختار نوع حسابك.'),
      open.student && h('div.kinds', null, plain && one(plain.slug, h('span.sign', null, icon('user')), 'طالب عادي', others.length > 0 && 'مش تبع أكاديمية'), home && one(home.slug, crest(home), 'طالب GN+\u200e')),
      open.student && others.length > 0 && [h('h2.kindhead', null, 'طالب في أكاديمية'), h('div.kinds.many', null, others.map(a => one(a.slug, crest(a), a.name)))],
      open.instructor && h('div.kinds', null, one('instructor', h('span.sign.lesson', null, icon('teacher')), 'انستراكتور', 'بتدرّس معانا')));
  }
  function join(a) {
    const pupil = !!a, full = field('الاسم بالكامل', { sign: 'user', autocomplete: 'name', required: true, minLength: 2, maxLength: 80 }), tel = phoneField(), pass = passField('اختار باسورد', true);
    const more = pupil ? field('المستوى', { tag: 'select', options: [['', 'لسه مش عارف'], ...LEVELS.map(x => [x, x])] }) : field('بتدرّس إيه', { maxLength: 60, required: true, placeholder: 'هولندي A1-B1' }), note = field('رسالة للإدارة', { maxLength: 300, placeholder: pupil ? 'اسم المجموعة أو الميعاد' : 'مواعيدك المناسبة' }, 'اختياري.');
    const trap = h('input', { name: 'site', tabIndex: -1, autocomplete: 'off', 'aria-hidden': 'true', cls: 'trap' }), as = !pupil ? 'انستراكتور' : a.plain ? 'طالب عادي' : `طالب ${a.name}`, change = offered && [' ', h('a', { href: '#new' }, 'غيّر')];
    paint({ menu: 'new', low: true, of: guest(a) }, guest(a) ? plate(a, h('h1', null, 'اعمل حسابك'), h('p.lead', null, nm(as), change)) : h('div.joining', null, crest(a, 'big') || h('span.sign', { cls: pupil ? '' : 'lesson' }, icon(pupil ? 'user' : 'teacher')), h('div.grow', null, h('h1', null, 'اعمل حسابك'), h('p.lead', null, nm(as), change))), form('اعمل الحساب', async () => {
      if (trial) no('دي معاينة بس، فمفيش حساب بيتعمل.'); if (!/^\d{8,15}$/.test(phoneOf(tel.value))) throw { error: 'phone' };
      await api.account('join', { kind: pupil ? 'student' : 'instructor', academy: a?.id, name: full.value, phone: tel.value, password: pass.input.value, level: more.value, note: note.value, site: trap.value });
      keepCard(a); clearHash(); await api.signIn(tel.value, pass.input.value);
    }, full, tel, pass, more, note, trap), h('p.note', null, 'الإدارة بتراجع الطلب، وبعدها حسابك بيفتح.'));
  }

  async function claim(code) {
    trial = false;
    await leave(); loading();
    let p; try { p = await limit(api.account('hello', { code })); }
    catch (e) {
      const dead = e.error === 'link';
      paint({}, h('h1', null, dead ? 'اللينك مش شغال' : 'اللينك مفتحش'), h('p.lead', null, errText(e)), h('div.stack', null, dead ? h('a.btn.pri.wide', { href: '#forgot' }, 'هات لينك جديد') : button('pri wide', 'جرّب تاني', () => claim(code)), h('a.btn.wide', { href: '#' }, 'صفحة الدخول')));
      return;
    }
    const user = h('input', { type: 'text', autocomplete: 'username', value: p.phone, readOnly: true, tabIndex: -1, 'aria-hidden': 'true', cls: 'trap' }), pass = passField(p.again ? 'الباسورد الجديد' : 'اختار باسورد', true);
    keepCard(p.academy);
    paint({ sign: p.academy }, h('h1', null, `أهلًا يا ${first(p.name)}`), h('p.lead', null, p.again ? 'اختار باسورد جديد لحسابك.' : 'فاضل خطوة واحدة وحسابك يفتح.', ' بعد كده الدخول برقم ', showPhone(p.phone), '.'),
      form('احفظ وادخل', async () => { const r = await api.account('claim', { code, password: pass.input.value }); clearHash(); await api.signIn(r.phone, pass.input.value); }, user, pass));
  }

  function waiting(look) {
    paint({ sign: who()?.academy }, h('h1', null, 'طلبك وصل'), h('ol.steps', null, [['done', 'سجلت بياناتك'], ['now', 'الإدارة بتراجع الطلب'], ['', 'المنصة بتفتح هنا لوحدها']].map(([c, t]) => h('li', { cls: c }, h('span', { 'aria-hidden': 'true' }, c === 'done' && icon('check')), t))),
      h('div.stack', null, link(say(`أهلًا، أنا ${name()}. سجلت على منصة GN+\u200e ومستني الموافقة.`), 'btn pri wide', icon('chat'), 'فكّر الإدارة على واتساب'), doer('wide', 'شوف لو وافقوا', () => look(true)), button('text', 'ادخل بحساب تاني', () => api.signOut())));
  }
  function held({ state, code }) {
    const out = button('text', 'ادخل بحساب تاني', () => api.signOut());
    if (state === 'refused') return paint({}, h('h1', null, 'الجهاز ده مقفول'), h('p.lead', null, 'اتقفل من جهاز تاني على نفس الحساب.'), h('div.stack', null, out));
    paint({}, h('h1', null, 'الجهاز ده محتاج موافقة'), h('p.lead', null, 'افتح المنصة على جهاز داخل بحسابك، ووافق من هناك. لازم تلاقي نفس الرقم ده:'), h('p.match', { role: 'status' }, code), h('p.note', null, 'الصفحة هتفتح لوحدها بعد الموافقة.'), h('div.stack', null, out));
  }
  const stopped = () => paint({ sign: who()?.academy }, h('h1', null, 'حسابك واقف دلوقتي'), h('p.lead', null, 'كلم الإدارة عشان يرجع. شغلك كله محفوظ.'), h('div.stack', null, link(say(`أهلًا، أنا ${name()}. حسابي على منصة GN+\u200e واقف.`), 'btn pri wide', icon('chat'), 'كلم الإدارة على واتساب'), button('text', 'ادخل بحساب تاني', () => api.signOut())));
  const soon = roles => paint({}, h('h1', null, 'منصة GN+\u200e'), h('p.lead', null, 'المنصة لسه بتتجهز. شوف شكلها ببيانات وهمية:'), h('div.stack', null, roles.map(([r, t], i) => h('a.btn.wide', { href: `?demo=${r}`, cls: i ? '' : 'pri' }, t))));
  const loading = () => { if ($('.front', app)) return; mount(app, h('div.load', { role: 'status' }, logo(), h('p', null, 'ثانية واحدة…'))); };
  const trouble = e => { const cut = offline(e); if (!cut) console.error(e); paint({ sign: card() }, h('h1', null, cut ? 'مفيش اتصال' : 'الصفحة مفتحتش'), h('p.lead', null, cut ? 'المنصة هتفتح لوحدها أول ما النت يرجع.' : errText(e)), h('div.stack', null, button('pri wide', 'جرّب تاني', () => cut ? location.reload() : enter()))); };
  return { signIn, signUp, forgot, getApp, claim, waiting, held, stopped, soon, loading, trouble, toast };
}
