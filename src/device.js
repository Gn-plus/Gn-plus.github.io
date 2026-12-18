/* The office opens on known devices only. Number and password bring a new phone or computer no further than a screen that
   waits; an old device of the same person sees the question and says yes or no. The rule itself is in the database (app.let_in):
   this file only asks and answers. The fingerprint that was just given needs no question. */
import { h, mount, doer, sheet, ask, icon, toast, ago, errText } from './ui.js';

/* what makes this browser this device: a long number that only it knows */
const KEY = 'gn:device'; let mine = null;
function secret() {
  if (!mine) try { mine = localStorage.getItem(KEY); } catch {}
  if (!/^[0-9a-f]{64}$/.test(mine || '')) { mine = [...crypto.getRandomValues(new Uint8Array(32))].map(x => x.toString(16).padStart(2, '0')).join(''); try { localStorage.setItem(KEY, mine); } catch {} }
  return mine;
}
async function called() {
  const u = navigator.userAgent, pick = list => list.find(([r]) => r.test(u))?.[1];
  const what = pick([[/iphone/i, 'iPhone'], [/ipad/i, 'iPad'], [/android/i, 'Android'], [/windows/i, 'Windows'], [/mac os/i, 'Mac'], [/linux|cros/i, 'Linux']]) || 'جهاز', how = pick([[/edg/i, 'Edge'], [/samsungbrowser/i, 'Samsung'], [/firefox|fxios/i, 'Firefox'], [/chrome|crios/i, 'Chrome'], [/safari/i, 'Safari']]);
  const model = await navigator.userAgentData?.getHighEntropyValues?.(['model']).then(x => x.model, () => '');
  return [model ? `${what} ${model}` : what, how].filter(Boolean).join(', ').slice(0, 60);
}
export const knock = async rpc => rpc('knock', { secret: secret(), called: await called() });

/* on an old device: is somebody waiting? */
const asked = new Set();
export function watch(api) {
  const look = async () => {
    if (document.visibilityState !== 'visible' || document.querySelector('dialog[open]')) return;
    const d = (await api.devices()).find(x => !x.ok && !asked.has(x.id + x.code)); if (!d || document.querySelector('dialog[open]')) return;
    asked.add(d.id + d.code); question(api, d);
  }, t = setInterval(() => look().catch(() => {}), 8000), back = () => look().catch(() => {});
  document.addEventListener('visibilitychange', back); back();
  return () => { clearInterval(t); document.removeEventListener('visibilitychange', back); };
}
function question(api, d) {
  const s = sheet('جهاز جديد عايز يدخل حسابك', h('p', null, h('bdi', { dir: 'ltr' }, d.name)), h('p', null, 'وافق بس لو الجهاز معاك دلوقتي، وعلى شاشته نفس الرقم ده:'), h('p.match', null, d.code), h('p.err', { role: 'alert', hidden: true }),
    h('div.row', null, doer('pri', 'أيوه، ده جهازي', async () => { if (await say(true)) { s.close(); toast('الجهاز دخل'); } }), doer('', 'لأ، اقفله', async () => { if (await say(false)) mount(s.querySelector('.match').parentElement, h('h2', null, 'الجهاز اتقفل'), h('p', null, 'اللي عليه عارف الباسورد بتاعك. غيّره دلوقتي من «التحكم».'), h('div.row', null, h('a.btn.pri', { href: '#settings', onclick: () => s.close() }, 'غيّر الباسورد'))); })));
  s.classList.add('small'); let told = false; s.addEventListener('close', () => { if (!told) setTimeout(() => asked.delete(d.id + d.code), 15000); });      // waved away is not an answer
  const say = async yes => { try { await api.answerDevice(d.id, yes); return told = true; } catch (e) { const l = s.querySelector('.err'); l.hidden = false; l.textContent = e?.code === 'P0002' ? 'الطلب ده انتهى. ادخل من الجهاز التاني مرة كمان.' : errText(e); return false; } };
}

/* the list on the page "التحكم" */
export function devicePanel(api) {
  if (api.demo) return null;
  const list = h('ul.plain'), show = async () => { const l = (await api.devices()).filter(d => d.ok); mount(list, l.map(d => h('li.line', null, h('span.grow', null, h('bdi', { dir: 'ltr' }, d.name || 'جهاز'), h('small', null, d.here ? 'الجهاز اللي معاك دلوقتي' : `آخر دخول ${ago(d.seen)}`)), !d.here && doer('sm', 'اقفله', async () => {
    if (await ask('تقفل الجهاز ده؟', 'هيخرج من حسابك على طول، ومش هيدخل تاني غير بموافقتك.', 'اقفله', true)) { await api.answerDevice(d.id, false); await show(); toast('الجهاز اتقفل'); }
  })))); };
  show().catch(e => mount(list, h('li', null, errText(e))));
  return h('section.panel', null, h('h2', null, 'أجهزة الإدارة'), h('p', null, 'حسابك بيفتح على الأجهزة دي بس. أي جهاز جديد بيستنى موافقتك من هنا، حتى لو معاه الرقم والباسورد.'), list);
}
