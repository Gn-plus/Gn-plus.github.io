/* Everybody's way in: the kinds of accounts with their signs and sign-up links, who asked for one,
   who still needs a link, who forgot the password, and who is in already. */
import { h, mount, button, doer, field, form, chips, sheet, ask, tag, empty, kv, icon, toast, copy, link, wa, showPhone, first, nm, W, ago, errText, avatar, meter, busy } from './ui.js';
import { crest, oneOf } from './shared.js';
import { logoOf } from './picture.js';
import { appShare } from './phone.js';

const ROOT = location.origin + location.pathname.replace(/\/preview\/$/, '/');      // links made in the copy to try lead to the platform itself
const KIND = { student: 'طالب', instructor: 'انستراكتور', admin: 'إدارة' };
const JOIN = `أهلًا بيك.\nاعمل حسابك على منصة GN+\u200e من هنا:\n${ROOT}#new\n\nاختار نوع حسابك واكتب بياناتك، وأول ما نوافق هتلاقي كورساتك ومواعيدك.`;
const joinAs = a => `أهلًا بيك.\nاعمل حسابك ${a ? a.plain ? '' : `كطالب ${a.name} ` : 'كانستراكتور '}على منصة GN+\u200e من هنا:\n${ROOT}#new-${a ? a.slug : 'instructor'}\n\nاكتب بياناتك واختار باسورد، وأول ما نوافق هتلاقي ${a ? 'كورساتك ومواعيدك' : 'مجموعاتك'}.`;
const letter = (p, url) => p.login ? `أهلًا يا ${first(p.name)}، ده لينك تختار منه باسورد جديد لحسابك على منصة GN+\u200e:\n${url}\n\nاللينك شخصي وشغال 14 يوم.`
  : `أهلًا يا ${first(p.name)}، حسابك على منصة GN+\u200e جاهز. افتح اللينك واختار باسورد:\n${url}\n\nبعد كده الدخول برقم موبايلك والباسورد. اللينك شخصي وشغال 14 يوم.`;
const WORDS = 'tulp kaas fiets molen water appel bloem school zomer winter groen oranje haven brug vogel boot lamp tafel trein markt'.split(' ');
const easy = () => { const [a, b] = crypto.getRandomValues(new Uint32Array(2)); return `${WORDS[a % WORDS.length]}-${String(b % 1e6).padStart(6, '0')}`; };
/* a short name for the link: "Call Center Academy" becomes call-center-academy */
const slugOf = (name, taken) => { const s = name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20).replace(/-+$/, '') || 'a' + Math.random().toString(36).slice(2, 6); let out = s; for (let i = 2; taken.includes(out) || ['instructor', 'student', 'gn'].includes(out); i++) out = `${s}-${i}`; return out; };

export function accounts(X) {
  const { api, redraw, go, put, drop, az, G, A } = X, S = () => X.S;
  const known = r => S().people.find(p => p.phone === r.phone), fits = r => { const k = known(r); return !k || k.kind === r.kind; };
  const make = async p => { const url = `${ROOT}#go-${await api.invite(p.id)}`; p.invited = new Date().toISOString(); p.forgot_at = null; return url; };
  const lack = () => S().people.filter(p => p.status === 'active' && !p.login).sort(az);
  /* who asked for a link on the page for a forgotten password */
  const stuck = () => S().people.filter(p => p.forgot_at && p.status === 'active' && p.phone && p.id !== X.me.id).sort((a, b) => b.forgot_at.localeCompare(a.forgot_at));
  const send = (title, text, about, ...more) => { const d = sheet(title, about && h('p', null, about), h('p.letter', null, text), h('div.row', null, more)); d.classList.add('small'); return d; };

  /* the link with which somebody picks a password */
  async function sendLink(p) {
    const text = letter(p, await make(p));
    const d = send(`لينك ${first(p.name)}`, text, `اللينك ده لـ ${first(p.name)} بس. بيفتح صفحة اختيار الباسورد، وبيشتغل مرة واحدة.${p.fingers ? ' البصمة هتتشغل من جديد بعدها.' : ''}`, link(wa(p.phone, text), 'btn pri', icon('chat'), 'ابعته على واتساب'), button('', 'انسخ الرسالة', () => copy(text, 'الرسالة اتنسخت')));
    d.addEventListener('close', redraw);
  }
  /* or the office picks it, for whoever does not get along with links */
  function setPassword(p) {
    const word = field('الباسورد', { dir: 'ltr', required: true, minLength: 8, maxLength: 72, autocomplete: 'off', value: easy() }, '8 حروف أو أكتر. تقدر تكتب غيره.');
    const d = sheet(`باسورد ${first(p.name)}`, p.login && h('p', null, 'الباسورد القديم هيبطل يشتغل.'), form('احفظه', async () => {
      const pass = word.value; await api.account('set', { person: p.id, password: pass }); p.login = true; p.invited = p.forgot_at = null; p.fingers = 0; d.close(); redraw();
      const text = `أهلًا يا ${first(p.name)}، دي بيانات دخولك على منصة GN+\u200e:\n${ROOT}\n\nالرقم: ${p.phone.replace(/^20(1\d{9})$/, '0$1')}\nالباسورد: ${pass}\n\nتقدر تغيّر الباسورد من «حسابي».`;
      send('الحساب جاهز', text, null, link(wa(p.phone, text), 'btn pri', icon('chat'), 'ابعتها على واتساب'), button('', 'انسخها', () => copy(text, 'الرسالة اتنسخت')));
    }, word)); d.classList.add('small');
  }
  /* WhatsApp takes one person at a time, so the next one is ready when you come back */
  function sendAll(list) {
    let i = 0, sent = 0; const box = h('div.queue'), d = sheet('ابعت لينكات الدخول', box); d.classList.add('small'); d.addEventListener('close', redraw);
    async function show() {
      const p = list[i], n = i; if (!d.isConnected) return;
      if (!p) { mount(box, h('p.big', null, sent ? `فتحت واتساب لـ ${sent} من ${list.length}` : 'مبعتش لحد'), h('p', null, 'أول ما حد يفتح لينكه ويختار باسورد، حسابه هينتقل لـ «شغالة».'), button('pri wide', 'تمام', () => d.close())); return; }
      const next = () => { i++; show(); }, head = [h('p.under', null, `${i + 1} من ${list.length}`), meter(i, list.length, 'التقدم'), h('div.whois', null, avatar(p.name, 'big'), h('div', null, h('h3', null, p.name), h('p.under', null, showPhone(p.phone))))];
      mount(box, head, h('p.under', { role: 'status' }, 'بجهز اللينك…'));
      try {
        const a = link(wa(p.phone, letter(p, await make(p))), 'btn pri wide', icon('chat'), `ابعت لـ ${first(p.name)} على واتساب`);
        a.addEventListener('click', () => setTimeout(() => { if (i === n) { sent++; next(); } }, 400));
        if (d.isConnected && i === n) mount(box, head, a, button('text', 'اللي بعده', next));
      } catch (e) { if (d.isConnected && i === n) mount(box, head, h('p.err', { role: 'alert' }, icon('alert'), h('span', null, errText(e))), h('div.row', null, button('pri', 'جرّب تاني', show), button('', 'اللي بعده', next))); }
    }
    show();
  }
  const batch = list => list.filter(p => p.phone && !p.login && p.status === 'active');

  /* ---- the kinds of accounts ---- */
  const pupils = a => S().people.filter(p => p.kind === 'student' && p.status !== 'left' && p.academy_id === a.id);
  const which = (value, label = 'نوع الحساب') => field(label, { tag: 'select', options: X.kinds(value).map(a => [a.id, oneOf(a)]), value: value ?? S().academies.find(a => a.plain)?.id });
  function joinLink(a) {
    const text = joinAs(a), url = `${ROOT}#new-${a ? a.slug : 'instructor'}`;
    const d = send(a ? `لينك تسجيل ${a.plain ? 'الطلاب العاديين' : 'طلاب ' + a.name}` : 'لينك تسجيل الانستراكتورز', text, !a ? 'الطلب بيظهرلك هنا عشان توافق.' : a.plain ? 'اللي يفتحه بيلاقي خانات التسجيل على طول. الطلب بيظهرلك هنا عشان توافق.' : `اللي يفتحه بيلاقي شعار ${a.name} وخانات التسجيل. الطلب بيظهرلك هنا عشان توافق.`,
      link(`https://wa.me/?text=${encodeURIComponent(text)}`, 'btn pri', icon('chat'), 'ابعته على واتساب'), button('', 'انسخ الرسالة', () => copy(text, 'الرسالة اتنسخت')), button('', 'انسخ اللينك بس', () => copy(url, 'اللينك اتنسخ')), a && !a.plain && a.slug !== 'gn' && button('', 'انسخ لينك الدخول', () => copy(`${ROOT}#in-${a.slug}`, 'لينك الدخول اتنسخ')), button('text', [icon('eye'), 'شوف الصفحة'], () => { d.close(); go(`door-${a ? a.slug : 'instructor'}`); }));
  }
  function kinds() {
    const card = (sign, t, n, a) => h('li.kind', null, h('div.kind-top', null, sign, a && h('button.icon', { type: 'button', 'aria-label': `عدّل ${t}`, onclick: () => editAcademy(a) }, icon('edit'))), h('b', null, nm(t)), h('small', null, n, a && !a.listed && '، مش ظاهر في التسجيل'), button('sm', [icon('link'), 'لينك التسجيل'], () => joinLink(a)));
    const more = X.flag('academies');
    return h('section', null, h('div.head', null, h('h2', null, 'أنواع الحسابات'), more && button('sm', [icon('plus'), 'ضيف أكاديمية'], () => editAcademy())),
      h('p.under', null, 'كل نوع له لينك تسجيل. ', more || X.kinds().length > 2 ? 'طالب الأكاديمية بيلاقي شعارها وهو بيسجل، وبعدها فوق في المنصة.' : ['الأكاديميات مخفية، وبترجع من ', h('a', { href: '#settings' }, 'التحكم'), '.']),
      h('ul.kindset', null, X.kinds().map(a => { const n = pupils(a).length; return card(crest(a) || h('span.sign', null, icon('user')), oneOf(a), h('a', { href: `#students/${a.slug}~` }, n ? W.student(n) : 'لسه مفيش'), a); }),
        card(h('span.sign.lesson', null, icon('teacher')), 'انستراكتور', h('a', { href: '#instructors' }, S().people.some(p => p.kind === 'instructor') ? W.teacher(S().people.filter(p => p.kind === 'instructor' && p.status !== 'left').length) : 'لسه مفيش'), null)),
      h('div.row', null, link(`https://wa.me/?text=${encodeURIComponent(JOIN)}`, 'btn sm', icon('chat'), 'ابعت لينك واحد للكل'), button('sm', 'انسخ رسالته', () => copy(JOIN, 'الرسالة اتنسخت')), h('span.note', null, 'وكل واحد يختار نوعه بنفسه.')));
  }
  function editAcademy(a) {
    let art = null, logo = a?.logo ?? null, touched = !!a; const gn = a?.slug === 'gn';
    const name = field('اسم الأكاديمية', { required: true, maxLength: 40, value: a?.name ?? '', autocomplete: 'off', placeholder: 'الاسم زي ما الطلبة عارفينه' });
    const color = field('لون الأكاديمية', { type: 'color', value: a?.color ?? '#21468B' }, 'بيظهر في التقويم، وورا الشعار لو الشعار أبيض.'), tips = h('div.swatches'); color.append(tips);
    const pic = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/svg+xml', hidden: true, onchange: async () => { const x = pic.files[0]; pic.value = ''; if (!x) return; try { art = await logoOf(x); if (!touched && art.colours[0]) color.value = art.colours[0]; face(); } catch (e) { console.error(e); toast(e.say || 'الصورة دي مفتحتش. جرّب صورة PNG أو JPG.', true); } } });
    const show = h('div.crestbox'), face = () => {
      if (art) logo = art.draw(color.value);
      mount(show, crest({ slug: a?.slug, name: name.value || 'الاسم', color: color.value, logo }, 'big'), h('div.row', null, button('sm', [icon('image'), logo ? 'غيّر الشعار' : 'ارفع الشعار'], () => pic.click()), logo && button('text sm', gn ? 'رجّع شعار GN+\u200e' : 'شيله', () => { art = logo = null; face(); })));
      mount(tips, (art?.colours || []).map(c => h('button', { type: 'button', vars: { c }, 'aria-label': `لون من الشعار ${c}`, onclick: () => { color.value = c; touched = true; face(); } })));
    };
    color.input.addEventListener('input', () => { touched = true; face(); }); name.input.addEventListener('input', face); face();
    const codes = field('بتكتبها إزاي في التقويم', { dir: 'ltr', maxLength: 80, value: a?.codes ?? '', autocomplete: 'off', placeholder: 'Fr' }, 'الاختصار اللي في أول عنوان الميعاد. لو أكتر من واحد، سيب بينهم مسافة.'), pay = field('سعر ساعتك هناك بالجنيه', { type: 'number', min: 0, step: 'any', inputMode: 'decimal', value: +a?.pay || '' }, 'التقويم بيحسب بيه شغلك. محدش بيشوفه غير الإدارة.');
    const open = h('input', { type: 'checkbox', checked: a?.open ?? false }), listed = h('input', { type: 'checkbox', checked: a?.listed ?? true }), shelf = S().courses.filter(c => c.audience === 'groups'), had = a ? shelf.filter(c => c.academies.includes(a.id)).map(c => c.id) : [], cs = shelf.length > 0 && chips('الكورسات المفتوحة للنوع ده', shelf.map(c => ({ id: c.id, name: nm(c.title) })), had, { hint: 'أي طالب من النوع ده بيفتحها، حتى لو مش في مجموعة.' });
    const d = sheet(a ? a.plain ? 'الطلاب العاديين' : `عدّل ${a.name}` : 'أكاديمية جديدة', form('احفظ', async () => {
      const row = put(S().academies, await api.put('academies', { ...(a ? { id: a.id } : { slug: slugOf(name.value, S().academies.map(x => x.slug)), pos: Math.max(0, ...S().academies.map(x => x.pos)) + 1 }), ...(a?.plain ? {} : { name: name.value, color: color.value, logo, codes: codes.value.toLowerCase() }), pay: +pay.value || 0, listed: listed.checked, ...(a?.plain || gn ? {} : { open: open.checked }) }));
      if (cs) for (const c of shelf) { const on = cs.value.includes(c.id); if (on !== had.includes(c.id)) put(S().courses, await api.put('courses', { id: c.id, academies: on ? [...c.academies, row.id] : c.academies.filter(x => x !== row.id) })); }
      d.close(); toast(a ? 'اتحفظ' : 'الأكاديمية اتضافت'); redraw(); if (!a) joinLink(row);
    }, !a?.plain && [show, pic, name, color], cs, !a?.plain && codes, pay, h('label.check', null, listed, h('span', null, 'يظهر في صفحة التسجيل', h('small', null, 'لو شلت العلامة، التسجيل بيبقى باللينك بتاعه بس.'))), !a?.plain && !gn && h('label.check', null, open, h('span', null, 'مفتوحة حتى لو باقي الأكاديميات مخفية', h('small', null, 'بتفضل في الدخول والتسجيل من غير ما تشغّل «طلاب الأكاديميات».')))),
      a && !a.plain && !gn && button('text', [icon('trash'), 'امسح الأكاديمية'], async () => {
        const n = pupils(a).length; if (!await ask(`تمسح ${a.name}؟`, n ? `طلابها (${n}) هيفضلوا، بس هيبقوا طلاب عاديين. مواعيدك معاها هتفضل في التقويم من غير لونها.` : 'الشعار ولينك التسجيل هيتمسحوا.', 'امسحها', true)) return;
        try { await api.del('academies', { id: a.id }); d.close(); await X.reload(); toast('اتمسحت'); redraw(); } catch (e) { toast(errText(e), true); }
      }));
  }

  /* ---- people who asked for an account ---- */
  function request(r) {
    const k = known(r), pupil = r.kind === 'student', noted = k && !A(k.academy_id)?.plain, gs = pupil && !k && S().groups.some(g => g.open) && field('المجموعة', { tag: 'select', options: [['', 'من غير مجموعة دلوقتي'], ...S().groups.filter(g => g.open).sort(az).map(g => [g.id, g.name])] }), type = pupil && which(noted ? k.academy_id : r.academy_id);
    return h('li.req', null, h('div.whois', null, avatar(r.name), h('div.grow', null, h('h3', null, r.name), h('p.under', null, pupil ? nm(oneOf(A(r.academy_id))) : KIND[r.kind], r.level && `، ${r.level}`, `، سجل ${ago(r.created_at)}`)), pupil && crest(A(r.academy_id))),
      kv([['الموبايل', showPhone(r.phone)], r.note && ['كتب', r.note]]),
      k && h('p.note', null, fits(r) ? ['الرقم ده عندك باسم ', h('b', null, k.name), '، وهيتربط ببياناته.'] : `الرقم ده عندك باسم ${k.name} كـ${KIND[k.kind]}. لو ده حد تاني، عدّل الرقم القديم الأول.`), fits(r) && h('div.two', null, type, gs),
      h('div.row', null, doer('pri', 'اقبل', async () => {
        const id = await api.approve(r.id, r.kind, gs ? gs.value : null); await X.reload();
        if (type && X.P(id)?.academy_id !== type.value) put(S().people, await api.put('people', { id, academy_id: type.value })); redraw();
        const d = sheet('اتقبل', h('p', null, `حساب ${r.name} اتفتح.`), h('div.row', null, link(wa(r.phone, `أهلًا يا ${first(r.name)}، حسابك على منصة GN+\u200e اتفعّل. ادخل من هنا: ${ROOT}`), 'btn pri', icon('chat'), 'ابعت رسالة على واتساب'), button('', 'افتح الصفحة', () => { d.close(); go(`${r.kind}/${id}`); }))); d.classList.add('small');
      }, { disabled: !fits(r) }), button('', 'ارفض', async () => {
        if (await ask(`ترفض ${r.name}؟`, 'الطلب والحساب هيتمسحوا.', 'ارفض', true)) try { await api.account('remove', { request: r.id }); drop(S().requests, x => x.id === r.id); toast('اترفض'); redraw(); } catch (e) { toast(errText(e), true); }
      }), link(wa(r.phone, `أهلًا يا ${first(r.name)}، `), 'btn quiet', icon('chat'), 'واتساب')));
  }
  async function approveKnown(list) {
    let n = 0; try { for (const r of list) { await api.approve(r.id, r.kind, null); n++; } } finally { if (n) { await X.reload(); redraw(); } } toast(`اتقبل ${n}`);
  }

  /* ---- the page ---- */
  let some = '';
  function page() {
    const reqs = [...S().requests].sort((a, b) => b.created_at.localeCompare(a.created_at)), safe = reqs.filter(r => known(r) && fits(r)), off = lack(), lost = stuck(), ready = off.filter(p => p.phone), mute = off.filter(p => !p.phone), inn = S().people.filter(p => p.login && p.status === 'active').sort((a, b) => (b.seen_at || '').localeCompare(a.seen_at || '') || az(a, b));
    const open = S().groups.filter(g => g.open && ready.some(p => g.members.includes(p.id))).sort(az), types = S().academies.filter(a => ready.some(p => p.kind === 'student' && p.academy_id === a.id)), crew = ready.some(p => p.kind !== 'student'); if (some !== 'crew' && ![...open, ...types].some(g => g.id === some)) some = '';
    const list = ready.filter(p => !some || (some === 'crew' ? p.kind !== 'student' : G(some) ? G(some).members.includes(p.id) : p.kind === 'student' && p.academy_id === some)), chip = (v, t) => h('button.chip', { type: 'button', 'aria-pressed': String(some === v), onclick: () => { some = v; redraw(); } }, t);
    return [h('h1', null, 'الحسابات'), h('p', null, 'كل طالب وكل انستراكتور بيدخل برقم موبايله وباسورد.'),
      h('dl.sums', null, [['حسابات شغالة', inn.length], ['لسه من غير حساب', off.length], ['طلبات مستنية', reqs.length]].map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v)))),
      reqs.length > 0 && h('section', null, h('div.head', null, h('h2', null, 'طلبات مستنية موافقتك'), safe.length > 1 && doer('sm', `اقبل الـ ${safe.length} اللي أرقامهم عندي`, () => approveKnown(safe))), h('ul.list', null, reqs.map(request))),
      lost.length > 0 && h('section', null, h('h2', null, 'محتاجين لينك جديد'), h('p.under', null, 'نسيوا الباسورد وطلبوا لينك من صفحة الدخول.'), h('ul.list', null, lost.map(p => h('li.file', null, avatar(p.name), h(p.kind === 'admin' ? 'span.grow' : 'a.grow', p.kind === 'admin' ? null : { href: `#${p.kind}/${p.id}` }, h('b', null, p.name), h('small', null, p.kind === 'student' ? nm(oneOf(A(p.academy_id))) : KIND[p.kind], `، الطلب ${ago(p.forgot_at)}`)), doer('pri sm', 'ابعت اللينك', () => sendLink(p)),
        h('button.icon', { type: 'button', 'aria-label': `امسح طلب ${p.name}`, title: 'امسح الطلب', onclick: e => busy(e.currentTarget, async () => { put(S().people, await api.put('people', { id: p.id, forgot_at: null })); redraw(); }) }, icon('x')))))),
      kinds(), appShare(),
      ready.length > 0 && h('section', null, h('div.head', null, h('h2', null, 'ابعت لينك الدخول'), list.length > 0 && button('pri sm', [icon('chat'), list.length === 1 ? 'ابعته' : `ابعت لـ ${list.length} ورا بعض`], () => sendAll(list))), h('p.under', null, 'للي انت ضفتهم بنفسك: كل واحد بيوصله لينك باسمه يختار منه الباسورد.'),
        (open.length > 0 || types.length > 1 || crew) && h('div.filter', { role: 'group', 'aria-label': 'فلتر' }, chip('', 'الكل'), crew && chip('crew', 'الانستراكتورز'), types.length > 1 && types.map(a => chip(a.id, a.plain ? 'عاديين' : nm(a.name))), open.map(g => chip(g.id, nm(g.name)))),
        h('ul.list', null, list.map(p => h('li.file', null, avatar(p.name), h('a.grow', { href: `#${p.kind === 'student' ? 'student' : 'instructor'}/${p.id}` }, h('b', null, p.name), h('small', null, p.kind === 'student' ? nm(oneOf(A(p.academy_id))) : KIND[p.kind], p.invited ? `، آخر لينك ${ago(p.invited)}` : '، لسه من غير لينك')), doer(p.invited ? 'sm' : 'pri sm', p.invited ? 'لينك جديد' : 'ابعت', () => sendLink(p)))))),
      mute.length > 0 && h('section', null, h('h2', null, 'ناقصهم رقم موبايل'), h('ul.list', null, mute.map(p => h('li.file', null, avatar(p.name), h('span.grow', null, h('b', null, p.name), h('small', null, KIND[p.kind])), button('sm', 'ضيف الرقم', () => X.editPerson(p.kind, p)))))),
      inn.length > 0 && h('details', null, h('summary', null, `الحسابات الشغالة (${inn.length})`), h('ul.list', null, inn.map(p => h('li.file', null, avatar(p.name), h(p.kind === 'admin' ? 'span.grow' : 'a.grow', p.kind === 'admin' ? null : { href: `#${p.kind}/${p.id}` }, h('b', null, p.name), h('small', null, p.kind === 'student' ? nm(oneOf(A(p.academy_id))) : KIND[p.kind], p.seen_at ? `، آخر دخول ${ago(p.seen_at)}` : '، لسه مدخلش')), p.id === X.me.id ? tag('انت') : p.phone && doer('sm', 'باسورد جديد', () => sendLink(p)))))),
      !reqs.length && !off.length && !lost.length && inn.length < 2 && empty('لسه مفيش حد غيرك. ابعت لينك التسجيل لكل نوع، أو ضيف الطلبة بنفسك وابعت لكل واحد لينك دخوله.', h('div.row', null, h('a.btn', { href: '#import' }, 'استورد الطلبة من Excel'), h('a.btn', { href: '#instructors' }, 'ضيف انستراكتور')))];
  }
  return { page, sendLink, sendAll, setPassword, batch, lack, stuck, which };
}
