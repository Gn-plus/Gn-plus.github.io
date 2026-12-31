/* The platform as an app: its own icon, a window without an address bar, a start that does not wait for the network.
   Android and computers can install it with one tap, an iPhone wants three. What it keeps on the phone is in sw.js. */
import { h, mount, button, icon, toast, copy, link, sheet, nm } from './ui.js';

const UA = navigator.userAgent, ios = /iphone|ipad|ipod/i.test(UA) || (/macintosh/i.test(UA) && navigator.maxTouchPoints > 1), android = /android/i.test(UA), phone = ios || android;
/* the little browser inside a chat or a feed cannot install anything, nor can the browsers that some phones come with */
const inside = /FBA[NV]|Instagram|Line\/|Snapchat|TikTok|musical_ly|; wv\)|MiuiBrowser|HeyTapBrowser|VivoBrowser|UCBrowser|PHX\//i.test(UA) || (ios && !/Safari\//.test(UA));
export const alone = () => matchMedia('(display-mode:standalone)').matches || navigator.standalone === true || document.referrer.startsWith('android-app://');
const PLUS = 'GN+\u200e', LINK = location.origin + location.pathname + '#app', CHROME = `intent://${location.host}${location.pathname}#app#Intent;scheme=https;package=com.android.chrome;end`;

/* what the browser offers, and whether the app is there already (`file`: the one for Android that did not come from the browser) */
let offer = null, has = false, file = false; const watch = new Set(), tell = () => { for (const f of watch) if (f() === false) watch.delete(f); };
addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; has = file; tell(); });
addEventListener('appinstalled', () => { offer = null; has = true; tell(); toast(`التطبيق اتثبّت. هتلاقي أيقونة ${PLUS} مع تطبيقاتك`); });
if (phone && !alone()) navigator.getInstalledRelatedApps?.().then(l => { if (l.length) { has = true; file = l.some(a => a.platform === 'play'); tell(); } }).catch(() => {});
async function install() {
  const o = offer; if (!o) { location.hash = 'app'; return; }
  offer = null; await o.prompt(); await o.userChoice; tell();          // one offer is good for one answer
}

const steps = list => h('ol.ways', null, list.map(([i, ...t]) => h('li', null, h('span.sign', null, icon(i)), h('span', null, t))));
/* how to get it on this device; it repaints itself when the browser makes up its mind */
export function installer() {
  const box = h('div.installer'), paint = () => {
    const word = t => h('p', null, t);
    mount(box, has ? word(`التطبيق متثبّت على الجهاز ده. افتحه من أيقونة ${PLUS}.`)
      : offer ? button('pri wide', [icon('install'), phone ? 'ثبّت التطبيق' : 'ثبّته على الكمبيوتر'], install)
      : inside && android ? [word('عشان التطبيق يتثبّت، لازم الصفحة دي تتفتح في Chrome.'), h('a.btn.pri.wide', { href: CHROME }, 'افتح الصفحة في Chrome')]
      : inside ? [word('المتصفح اللي فاتح بيه مش بيثبّت تطبيقات. انسخ اللينك وافتحه في Safari.'), button('pri wide', 'انسخ اللينك', () => copy(LINK, 'اللينك اتنسخ'))]
      : ios ? [steps([['share', 'دوس زرار المشاركة في Safari. لو مش ظاهر، دوس ••• الأول.'], ['addbox', 'انزل واختار «إضافة إلى الشاشة الرئيسية».'], ['check', `دوس «إضافة». أيقونة ${PLUS} هتظهر مع تطبيقاتك.`]]), h('p.hint', null, 'أول مرة تفتحها هتسجل دخولك مرة واحدة.')]
      : android ? steps([['dots', 'افتح قايمة المتصفح من النقط اللي فوق.'], ['install', 'اختار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».'], ['check', `دوس «تثبيت». أيقونة ${PLUS} هتظهر مع تطبيقاتك.`]])
      : word('على الكمبيوتر: افتح المنصة من Chrome أو Edge، وهتلاقي علامة التثبيت في آخر خانة العنوان.'),
    !phone && [h('p.or', null, h('span', null, 'على الموبايل')), h('div.qr', null, h('img', { src: 'assets/qr.svg', alt: 'كود بيفتح صفحة التطبيق', width: 148, height: 148 }), word('افتح كاميرا الموبايل ووجّهها على الكود.'))]);
    return box.isConnected || !box.seen;
  };
  watch.add(paint); paint(); requestAnimationFrame(() => { box.seen = true; }); return box;
}
export const appCard = () => h('div.appcard', null, h('img', { src: 'assets/icon-192.png', alt: '', width: 64, height: 64 }), h('div', null, h('b', null, PLUS), h('small', null, 'هولندي وألماني')));

/* a line on the first page of a phone, until it is there or waved away */
const KEY = 'gn:noapp'; let away = false; try { away = localStorage.getItem(KEY) === '1'; } catch {}
export function appNotice(demo) {
  if (demo || !phone || away || has || alone()) return null;
  const line = h('div.notice.calm', null, icon('phone'), h('p.grow', null, h('b', null, `نزّل تطبيق ${PLUS}.`), ' بيفتح على طول من أيقونة على موبايلك.'), button('pri sm', 'نزّله', install), button('text sm', 'مش دلوقتي', () => { away = true; try { localStorage.setItem(KEY, '1'); } catch {} line.remove(); }));
  watch.add(() => { if (has) line.remove(); return line.isConnected; }); return line;
}
/* the same on the account page */
export const appPanel = demo => demo || alone() ? null : h('section.panel', null, h('h2', null, `تطبيق ${PLUS}`), h('p', null, 'بيفتح بأيقونة لوحده زي أي تطبيق، ومش بياخد مساحة.'), installer());

/* the office hands it out: one link for every kind of phone. Android also has a file (branch `android` of this repository) */
const LETTER = `نزّل تطبيق ${PLUS} على موبايلك من هنا:\n${LINK}\n\nشغال على الأندرويد والآيفون، ومن غير متجر.`;
export const appShare = () => h('section', null, h('h2', null, `تطبيق ${PLUS}`), h('p.under', null, 'لينك واحد للأندرويد والآيفون. اللي يفتحه بيلاقي طريقة التثبيت على موبايله.'),
  h('div.row', null, link(`https://wa.me/?text=${encodeURIComponent(LETTER)}`, 'btn', icon('chat'), 'ابعت لينك التطبيق'), button('', 'انسخ اللينك', () => copy(LINK, 'اللينك اتنسخ')), button('', [icon('qr'), 'كود للكاميرا'], () => {
    const d = sheet(`تطبيق ${PLUS}`, h('p', null, 'اعرضه في الحصة على الشاشة. اللي يوجّه كاميرا موبايله عليه بيفتحله صفحة التطبيق.'), h('img.qrbig', { src: 'assets/qr.svg', alt: 'كود بيفتح صفحة التطبيق', width: 280, height: 280 }), h('p.hint', { dir: 'ltr' }, nm(LINK))); d.classList.add('small');
  })),
  h('p.hint', null, 'محتاج التطبيق كملف؟ ', h('a', { href: 'gn-plus.apk', download: 'gn-plus.apk' }, 'نزّل ملف الأندرويد (APK)'), '. للطلبة اللينك أسهل.'));

/* a newer version is taken when somebody comes back to the app and is not in the middle of something */
export function keepFresh(idle) {
  const sw = navigator.serviceWorker; if (!sw || /\/preview\/$/.test(location.pathname)) return; let reg = null, other = false, asked = Date.now();      // the copy to try (tools/build.mjs --preview) leaves the app alone
  const start = () => sw.register('sw.js').then(r => { reg = r; }).catch(e => console.warn(e)); if (document.readyState === 'complete') start(); else addEventListener('load', () => setTimeout(start, 800));      // the page itself goes first
  sw.addEventListener('controllerchange', () => { other = true; });
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible') return;
    if (other && idle() && !await caches.match(import.meta.url).catch(() => true) && idle()) location.reload();      // what is kept now is not what runs here
    else if (Date.now() - asked > 18e5) { asked = Date.now(); reg?.update().catch(() => {}); }
  });
}
