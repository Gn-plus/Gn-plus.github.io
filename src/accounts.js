/* Everybody's way in: who asked for an account, who still needs a link, and who is in already. */
import { h, mount, button, doer, field, sheet, ask, tag, empty, kv, icon, toast, copy, link, wa, showPhone, first, W, ago, errText, avatar, meter } from './ui.js';

const ROOT = location.origin + location.pathname;
const KIND = { student: 'طالب', instructor: 'انستراكتور', admin: 'إدارة' };
const JOIN = `أهلًا بيك في GN+\u200e.\nاعمل حسابك على المنصة من هنا:\n${ROOT}#new\n\nاكتب بياناتك واختار باسورد، وأول ما نوافق هتلاقي كورساتك ومواعيدك.`;
const letter = (p, url) => p.login ? `أهلًا يا ${first(p.name)}، ده لينك تختار منه باسورد جديد لحسابك على منصة GN+\u200e:\n${url}\n\nاللينك شخصي وشغال 14 يوم.`
  : `أهلًا يا ${first(p.name)}، حسابك على منصة GN+\u200e جاهز. افتح اللينك واختار باسورد:\n${url}\n\nبعد كده الدخول برقم موبايلك والباسورد. اللينك شخصي وشغال 14 يوم.`;

export function accounts(X) {
  const { api, redraw, go, drop, az, G } = X, S = () => X.S;
  const known = r => S().people.find(p => p.phone === r.phone), fits = r => { const k = known(r); return !k || k.kind === r.kind; };
  const make = async p => { const url = `${ROOT}#go-${await api.invite(p.id)}`; p.invited = new Date().toISOString(); return url; };
  const lack = () => S().people.filter(p => p.status === 'active' && !p.login).sort(az);

  /* the link with which somebody picks a password */
  async function sendLink(p) {
    const text = letter(p, await make(p));
    sheet(`لينك ${first(p.name)}`, h('p', null, `اللينك ده لـ ${first(p.name)} بس. بيفتح صفحة اختيار الباسورد، وبيشتغل مرة واحدة.`), h('p.letter', null, text),
      h('div.row', null, link(wa(p.phone, text), 'btn pri', icon('chat'), 'ابعته على واتساب'), button('', 'انسخ الرسالة', () => copy(text, 'الرسالة اتنسخت')))).classList.add('small');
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

  /* ---- people who asked for an account ---- */
  function request(r) {
    const k = known(r), gs = r.kind === 'student' && S().groups.some(g => g.open) && field('المجموعة', { tag: 'select', options: [['', 'من غير مجموعة دلوقتي'], ...S().groups.filter(g => g.open).sort(az).map(g => [g.id, g.name])] });
    return h('li.req', null, h('div.whois', null, avatar(r.name), h('div.grow', null, h('h3', null, r.name), h('p.under', null, KIND[r.kind], r.level && `، ${r.level}`, `، سجل ${ago(r.created_at)}`))),
      kv([['الموبايل', showPhone(r.phone)], r.note && ['كتب', r.note]]),
      k && h('p.note', null, fits(r) ? ['الرقم ده عندك باسم ', h('b', null, k.name), '، وهيتربط ببياناته.'] : `الرقم ده عندك باسم ${k.name} كـ${KIND[k.kind]}. لو ده حد تاني، عدّل الرقم القديم الأول.`), !k && gs,
      h('div.row', null, doer('pri', 'اقبل', async () => {
        const id = await api.approve(r.id, r.kind, gs && !k ? gs.value : null); await X.reload(); redraw();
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
    const reqs = [...S().requests].sort((a, b) => b.created_at.localeCompare(a.created_at)), safe = reqs.filter(r => known(r) && fits(r)), off = lack(), ready = off.filter(p => p.phone), mute = off.filter(p => !p.phone), inn = S().people.filter(p => p.login && p.status === 'active').sort(az);
    const open = S().groups.filter(g => g.open && ready.some(p => g.members.includes(p.id))).sort(az); if (some !== 'crew' && !open.some(g => g.id === some)) some = '';
    const list = ready.filter(p => !some || (some === 'crew' ? p.kind !== 'student' : G(some).members.includes(p.id))), chip = (v, t) => h('button.chip', { type: 'button', 'aria-pressed': String(some === v), onclick: () => { some = v; redraw(); } }, t);
    return [h('h1', null, 'الحسابات'), h('p', null, 'كل طالب وكل انستراكتور بيدخل برقم موبايله وباسورد يختاره بنفسه.'),
      h('dl.sums', null, [['حسابات شغالة', inn.length], ['لسه من غير حساب', off.length], ['طلبات مستنية', reqs.length]].map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v)))),
      reqs.length > 0 && h('section', null, h('div.head', null, h('h2', null, 'طلبات مستنية موافقتك'), safe.length > 1 && doer('sm', `اقبل الـ ${safe.length} اللي أرقامهم عندي`, () => approveKnown(safe))), h('ul.list', null, reqs.map(request))),
      ready.length > 0 && h('section', null, h('div.head', null, h('h2', null, 'ابعت لينك الدخول'), list.length > 0 && button('pri sm', [icon('chat'), list.length === 1 ? 'ابعته' : `ابعت لـ ${list.length} ورا بعض`], () => sendAll(list))), h('p.under', null, 'كل واحد بيوصله لينك باسمه يختار منه الباسورد.'),
        (open.length > 0 || ready.some(p => p.kind !== 'student')) && h('div.filter', { role: 'group', 'aria-label': 'فلتر' }, chip('', 'الكل'), ready.some(p => p.kind !== 'student') && chip('crew', 'الانستراكتورز'), open.map(g => chip(g.id, g.name))),
        h('ul.list', null, list.map(p => h('li.file', null, avatar(p.name), h('a.grow', { href: `#${p.kind === 'student' ? 'student' : 'instructor'}/${p.id}` }, h('b', null, p.name), h('small', null, KIND[p.kind], p.invited ? `، آخر لينك ${ago(p.invited)}` : '، لسه من غير لينك')), doer(p.invited ? 'sm' : 'pri sm', p.invited ? 'لينك جديد' : 'ابعت', () => sendLink(p)))))),
      h('section.panel', null, h('h2', null, 'أو خليهم يسجلوا بنفسهم'), h('p', null, 'ابعت الرسالة دي في جروب الواتساب. كل واحد يكتب بياناته ويختار باسورد، وطلبه يظهرلك هنا عشان توافق.'),
        h('div.row', null, link(`https://wa.me/?text=${encodeURIComponent(JOIN)}`, 'btn pri', icon('chat'), 'ابعتها على واتساب'), button('', 'انسخ رسالة الطلبة', () => copy(JOIN, 'الرسالة اتنسخت')), button('', 'انسخ لينك الانستراكتورز', () => copy(`${ROOT}#new-instructor`, 'اللينك اتنسخ')))),
      mute.length > 0 && h('section', null, h('h2', null, 'ناقصهم رقم موبايل'), h('ul.list', null, mute.map(p => h('li.file', null, avatar(p.name), h('span.grow', null, h('b', null, p.name), h('small', null, KIND[p.kind])), button('sm', 'ضيف الرقم', () => X.editPerson(p.kind, p)))))),
      inn.length > 0 && h('details', null, h('summary', null, `الحسابات الشغالة (${inn.length})`), h('ul.list', null, inn.map(p => h('li.file', null, avatar(p.name), h('span.grow', null, h('b', null, p.name), h('small', null, KIND[p.kind], p.phone && ['، ', showPhone(p.phone)])), p.id === X.me.id ? tag('انت') : p.phone && doer('sm', 'باسورد جديد', () => sendLink(p)))))),
      !reqs.length && !off.length && inn.length < 2 && empty('لسه مفيش حد غيرك. ضيف الطلبة والانستراكتورز، وارجع هنا تبعت لكل واحد لينك دخوله.', h('div.row', null, h('a.btn', { href: '#import' }, 'استورد الطلبة من Excel'), h('a.btn', { href: '#instructors' }, 'ضيف انستراكتور')))];
  }
  return { page, sendLink, sendAll, batch, lack };
}
