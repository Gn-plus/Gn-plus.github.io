/* Reminders on this device. The browser is asked once; after that they come also while the platform is closed. */
import { h, mount, button, doer, icon, toast, no } from './ui.js';

const CAN = !!window.GN_CONFIG?.push, ios = /iphone|ipad|ipod/i.test(navigator.userAgent), alone = () => matchMedia('(display-mode:standalone)').matches || navigator.standalone === true;
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const here = async () => (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription() ?? null;

/* on, off, blocked (in the browser's own settings), home (an iPhone wants the icon first), or null: this browser cannot */
export async function bellState() {
  if (!CAN) return null;
  if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) return ios && !alone() ? 'home' : null;
  if (Notification.permission === 'denied') return 'blocked';
  return Notification.permission === 'granted' && await here() ? 'on' : 'off';
}
export async function bellOn(api) {
  if (await Notification.requestPermission() !== 'granted') no('المتصفح قافل الإشعارات للموقع ده. افتحها من إعدادات الموقع وجرّب تاني.');
  const key = bytes(await api.pushKey()); await navigator.serviceWorker.register('sw.js'); const r = await navigator.serviceWorker.ready, ask = () => r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  let s; try { s = await ask(); } catch (e) { const old = await r.pushManager.getSubscription(); if (!old) throw e; await old.unsubscribe(); s = await ask(); }      // made with an older key
  await api.savePush(s.toJSON());
}
export async function bellOff(api) { const s = await here(); if (!s) return; await api.dropPush(s.endpoint); await s.unsubscribe(); }
/* after signing in: the browser still wants them, but the platform does not know where to */
export async function bellSync(api, known) { if (!CAN || api.demo || known) return; const s = await here().catch(() => null); if (s && Notification.permission === 'granted') await api.savePush(s.toJSON()); }

const HOME = 'على الآيفون لازم تضيف المنصة للشاشة الرئيسية الأول: من Safari دوس زرار المشاركة، وبعدها «إضافة إلى الشاشة الرئيسية». افتحها من الأيقونة وفعّل التذكير.';
const turnOn = (api, then) => doer('pri sm', 'فعّل التذكير', async () => { await bellOn(api); const r = await api.tryPush().catch(() => null); toast(r?.sent ? 'التذكير اشتغل، وهيوصلك إشعار تجربة' : 'التذكير اشتغل'); then?.(); });

/* a line above the calendar, until it is on or waved away */
export function bellNotice(api) {
  const box = h('div.notice.bell', { hidden: true }); let away = false; try { away = localStorage.getItem('gn:bell') === 'no'; } catch {}
  if (!api.demo && !away) bellState().then(s => {
    if (s !== 'off' && s !== 'home') return;
    const hide = () => { box.remove(); try { localStorage.setItem('gn:bell', 'no'); } catch {} };
    mount(box, icon('bell'), h('p.grow', null, s === 'home' ? HOME : 'التذكير مقفول على الجهاز ده. فعّله وهيوصلك إشعار قبل كل ميعاد، حتى والمنصة مقفولة.'), s === 'off' && turnOn(api, () => box.remove()), button('text sm', 'مش دلوقتي', hide)); box.hidden = false;
  }).catch(() => {});
  return box;
}
/* the same on the account page, with everything it can do */
export function bellPanel(api, about = 'قبل كل حصة بنص ساعة، ولما الإدارة تنزل إعلان.') {
  const box = h('section.panel', { hidden: true }), paint = async () => {
    const s = api.demo ? null : await bellState().catch(() => null); if (!s) return;
    mount(box, h('h2', null, 'التذكير'), h('p', null, s === 'on' ? `شغال على الجهاز ده. بيوصلك إشعار ${about}` : s === 'home' ? HOME : s === 'blocked' ? 'المتصفح قافل الإشعارات للموقع ده. افتحها من إعدادات الموقع في المتصفح، وبعدها حدّث الصفحة.' : `إشعار على الجهاز ده ${about}`),
      h('div.row', null, s === 'off' && turnOn(api, paint), s === 'on' && [doer('', [icon('bell'), 'جرّبه'], async () => { const r = await api.tryPush(); if (!r.sent) no('الإشعار موصلش. وقّف التذكير وفعّله تاني.'); toast('الإشعار في الطريق'); }), doer('text', 'وقّفه', async () => { await bellOff(api); toast('التذكير وقف على الجهاز ده'); paint(); })])); box.hidden = false;
  };
  paint(); return box;
}
