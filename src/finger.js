/* The fingerprint of this device (a passkey). Whoever forgot the password shows with it who it is, and needs nobody.
   The phone asks for a finger, a face or the code of its lock; the key behind it never leaves the phone.
   Here all of that is "البصمة". It belongs to one address: after a move everybody switches it on again. */
import { h, mount, doer, button, field, form, sheet, ask, icon, toast, no } from './ui.js';

const HOST = location.hostname, KEYS = window.isSecureContext && window.PublicKeyCredential, CAN = !!(KEYS && navigator.credentials);
const utf = s => new TextEncoder().encode(s), b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), raw = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const box = (key, empty) => ({ get() { try { return JSON.parse(localStorage.getItem(key)) ?? empty; } catch { return empty; } }, set(v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} } });

/* which ones were switched on here, so the front door knows whom to offer it; and who said "not now" */
const here = box('gn:finger', []), later = box('gn:nofinger', false), seen = id => here.set([id, ...here.get().filter(x => x !== id)].slice(0, 6)), lost = id => here.set(here.get().filter(x => x !== id));
export const known = () => CAN && here.get().length > 0;

/* can this device do it? Not without a fingerprint, a face or a code on its lock, nor inside the browser of some other app */
let can = CAN ? null : false;
const look = CAN ? KEYS.isUserVerifyingPlatformAuthenticatorAvailable().then(y => can = !!y, () => can = false) : Promise.resolve(false);
export const able = () => look;

/* the question is fetched before anybody taps: an iPhone shows its sheet only right after a finger */
let next = null;
export function ready(api) {
  if (!next || Date.now() - next.at > 3e5) { const n = next = { at: Date.now(), q: api.account('challenge').then(r => r.challenge) }; n.q.catch(() => { if (next === n) next = null; }); }
  return next.q;
}
const SHY = 'البصمة متأكدتش. لو مشغّلتهاش على المنصة قبل كده، كمّل من غيرها.';
/* a finger gives { code, token }: a code to choose a new password with, and a token that signs in as it is */
export async function touch(api) {
  const q = await ready(api); next = null; let c;
  try { c = await navigator.credentials.get({ publicKey: { challenge: utf(q), rpId: HOST, userVerification: 'required', timeout: 12e4 } }); }
  catch (e) { console.warn(e); ready(api).catch(() => {}); no(SHY); }
  try {
    const r = await api.account('touch', { id: c.id, data: b64(c.response.clientDataJSON), auth: b64(c.response.authenticatorData), sig: b64(c.response.signature) });
    seen(c.id); return r;
  } catch (e) {
    ready(api).catch(() => {}); if (e.error === 'finger') { lost(c.id); KEYS.signalUnknownCredential?.({ rpId: HOST, credentialId: c.id }).catch(() => {}); }
    throw e;
  }
}

/* as heavy as a new password: a session that has been open for a while says the old one first */
const again = api => new Promise(done => {
  let ok = false; const word = field('الباسورد', { type: 'password', autocomplete: 'current-password', required: true, dir: 'ltr' });
  const d = sheet('آخر خطوة', h('p', null, 'اكتب الباسورد مرة واحدة، عشان نتأكد إن الحساب حسابك.'), form('كمّل', async () => { await api.again(word.input.value); ok = true; d.close(); }, word), h('p.hint', null, h('a', { href: '#forgot' }, 'مش فاكر الباسورد؟')));
  d.classList.add('small'); d.addEventListener('close', () => done(ok));
});
export async function enrol(api, me) {
  let c;
  try {
    c = await navigator.credentials.create({ publicKey: {
      rp: { id: HOST, name: 'GN+' }, user: { id: Uint8Array.from(me.id.replace(/-/g, '').match(/../g), x => parseInt(x, 16)), name: me.name, displayName: me.name },
      challenge: crypto.getRandomValues(new Uint8Array(16)), pubKeyCredParams: [-7, -257].map(alg => ({ type: 'public-key', alg })), excludeCredentials: me.fingers.map(id => ({ type: 'public-key', id: raw(id) })),
      authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', requireResidentKey: true, userVerification: 'required' }, timeout: 12e4 } });
  } catch (e) {
    if (e.name === 'InvalidStateError') { seen(me.fingers[0]); return true; }      // it was on already, only this browser had forgotten
    console.warn(e); no('البصمة متشغّلتش. جرّب تاني.');
  }
  const key = c.response.getPublicKey?.(); if (!key) no('المتصفح ده قديم. حدّثه وجرّب تاني.');
  const card = { id: c.id, key: b64(key), alg: c.response.getPublicKeyAlgorithm() };
  try { await api.account('enrol', card); } catch (e) { if (e.error !== 'stale') throw e; if (!await again(api)) return false; await api.account('enrol', card); }
  me.fingers.push(c.id); seen(c.id); later.set(false); return true;
}
const turnOn = (api, me, then) => doer('pri sm', 'شغّل البصمة', async () => { if (await enrol(api, me)) { toast('البصمة اشتغلت على الجهاز ده'); then(); } });

/* a line on the first page, until it is on or waved away */
export function fingerNotice(api, me) {
  const line = h('div.notice.calm', { hidden: true }); if (api.demo || !me.fingers || me.fingers.length || later.get()) return null;
  const show = () => { if (!can) return; mount(line, icon('finger'), h('p.grow', null, h('b', null, 'ادخل ببصمتك.'), ' ولو نسيت الباسورد، تختار واحد جديد بنفسك.'), turnOn(api, me, () => line.remove()), button('text sm', 'مش دلوقتي', () => { later.set(true); line.remove(); })); line.hidden = false; };
  if (can !== null) show(); else look.then(show); return line;
}
/* the same on the account page, with everything it can do */
export function fingerPanel(api, me, about) {
  if (api.demo || !me.fingers) return null;
  const panel = h('section.panel'), paint = () => {
    const on = me.fingers.length > 0, this_one = me.fingers.some(id => here.get().includes(id));
    mount(panel, h('h2', null, 'البصمة'), h('p', null, this_one ? 'شغالة على الجهاز ده. بتدخل بيها من غير باسورد، ولو نسيته تختار واحد جديد بنفسك.' : on ? 'شغالة على جهاز تاني من أجهزتك.' : 'تدخل بيها من غير باسورد، ولو نسيته تختار واحد جديد بنفسك من غير ما تستنى حد.', about && [' ', about]),
      !this_one && h('p.hint', null, can ? 'تنفع بصمة الصباع أو الوش أو رقم قفل الجهاز. الجهاز ممكن يسميها «مفتاح مرور».' : 'الجهاز أو المتصفح ده مش بيفتح بيها. اتأكد إن الجهاز عليه قفل شاشة ببصمة أو رقم، وافتح المنصة من Chrome أو Safari.'),
      h('div.row', null, !this_one && can && turnOn(api, me, paint), on && button('text', 'وقّف البصمة', async () => {
        if (!await ask('توقّف البصمة؟', 'هتقف على كل أجهزتك، والدخول هيبقى بالباسورد بس.', 'وقّفها')) return;
        try { await api.account('unlearn'); } catch (e) { console.error(e); toast('متوقفتش. جرّب تاني.', true); return; }
        KEYS?.signalAllAcceptedCredentials?.({ rpId: HOST, userId: b64(Uint8Array.from(me.id.replace(/-/g, '').match(/../g), x => parseInt(x, 16))), allAcceptedCredentialIds: [] }).catch(() => {});
        me.fingers.forEach(lost); me.fingers.length = 0; toast('البصمة وقفت'); paint();
      })));
  };
  if (can !== null) paint(); else look.then(paint); return panel;
}
