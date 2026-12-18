/* Shows a lesson page inside the platform.
   A lesson is a page with code of its own, so it is played at another address (stage.txt): there it does what it was written
   for, and reaches nothing of the platform. Its localStorage is a copy that belongs to this student and this lesson; every
   change of it comes here as a message, and so do its results: window.MM?.report({ quiz:[17,20], miss:['النفي'], items:[...], pct:.4 }) */
import { h, icon, nm } from './ui.js';

const STAGE = window.GN_CONFIG?.stage || 'https://mahmoudsparrow1.github.io/stage/', THERE = new URL(STAGE).origin;
/* the page may not send the platform itself somewhere else */
const MAY = 'allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads allow-presentation allow-orientation-lock allow-pointer-lock';

export async function show(host, { title, html, state = {}, note, onClose, onTouch, onReport, onMinute }) {
  const status = h('span.saved', { role: 'status' }, 'بفتح الدرس…');
  const frame = h('iframe', { title, sandbox: MAY, allow: 'microphone; autoplay; clipboard-write; fullscreen', src: STAGE });
  const box = h('div.viewer', null,
    h('header', null,
      h('button.btn.quiet', { type: 'button', onclick: () => onClose() }, icon('back'), 'رجوع'),
      h('b', null, nm(title)), status),
    frame);

  const say = o => frame.contentWindow?.postMessage({ gn: 1, ...o }, THERE), on = Object.create(null);
  const once = (what, ms) => new Promise(ok => { on[what] = ok; setTimeout(() => ok('late'), ms); });
  let seen = Date.now(), sec = 0;
  const hear = e => {
    if (e.source !== frame.contentWindow || e.origin !== THERE || e.data?.gn !== 1) return;
    const { do: what, k, v, o } = e.data;
    if (what === 'ready') say({ do: 'lesson', html, state, title });      // it comes again when the whole page reloads itself
    else if (what === 'set') { state[String(k)] = String(v); onTouch?.(); }
    else if (what === 'del') { delete state[String(k)]; onTouch?.(); }
    else if (what === 'clear') { for (const x of Object.keys(state)) delete state[x]; onTouch?.(); }
    else if (what === 'report') onReport?.(o && typeof o === 'object' ? o : {});
    else if (what === 'alive') seen = Date.now();
    on[what]?.();
  };
  addEventListener('message', hear);
  const ready = once('ready', 20000); host.replaceChildren(box);
  if (await ready === 'late') { removeEventListener('message', hear); throw Object.assign(new Error('the stage did not open'), { code: 'slow' }); }
  status.textContent = note || '';

  /* Count study time only while the page is visible and somebody is using it. */
  const STEP = 10;
  const clock = setInterval(() => {
    if (document.visibilityState !== 'visible' || Date.now() - seen > 90000) return;
    sec += STEP;
    if (sec >= 60) { sec -= 60; onMinute?.(1); }
  }, STEP * 1000);

  return {
    say: t => { status.textContent = t; },
    /* what it wrote down at the last moment is still on its way: wait for its last word */
    async close() {
      clearInterval(clock); box.inert = true;
      const word = once('bye', 300); say({ do: 'bye' }); await word;
      removeEventListener('message', hear);
      if (sec >= 30) onMinute?.(1);
      box.remove();
    },
  };
}
