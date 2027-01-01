/* Sound, video, pictures, PDF and YouTube lessons, played inside the platform. */
import { h, icon, nm, say, link, limit, toast, errText, busy } from './ui.js';
import { ext, embed } from './shared.js';

const KIND = { pdf: 'pdf', mp3: 'audio', m4a: 'audio', wav: 'audio', ogg: 'audio', aac: 'audio', mp4: 'video', webm: 'video', mov: 'video', jpg: 'image', jpeg: 'image', png: 'image', webp: 'image', gif: 'image' };
export const playable = f => f.kind === 'link' ? !!embed(f.url) : f.kind === 'file' && !!KIND[ext(f.name)];

const PAGE = 'gn:pdf:';
export async function player(host, { api, f, track, close, lost, live, stamp, free }) {
  const pdf = f.kind === 'file' && ext(f.name) === 'pdf';
  const book = pdf && await open(api, f, stamp); if (!live()) { book && book.close(); return null; }
  const web = f.kind === 'link' && embed(f.url), kind = web ? 'web' : KIND[ext(f.name)], src = pdf ? '' : web ? web.src : await limit(api.url(f)); if (!live()) return null;
  let done = !!(f.study?.finished || f.study?.pct >= 1), sec = 0, left = false, t = { open: 1 };
  const flush = async () => {
    if (!track || !Object.keys(t).length) return;
    const part = t; t = {};
    try { await api.track(f.id, part); } catch (e) { if (e?.code === '42501') { if (!left) lost(); return; } t = { ...part, min: (part.min || 0) + (t.min || 0) || undefined }; }
  };
  const tick = h('button.btn', { type: 'button', cls: done ? 'done' : 'pri', onclick: () => busy(tick, () => finish(!done)) });
  const face = () => { tick.replaceChildren(...(done ? [icon('check')] : []), done ? 'خلصته' : 'علّم إني خلصته'); tick.className = 'btn ' + (done ? 'done' : 'pri'); };
  async function finish(yes) { await api.markDone(f.id, yes); done = yes; face(); if (yes) toast('برافو، اتعلّم إنك خلصته'); }
  face();
  const media = pdf ? book : kind === 'web' ? h('iframe', { src, title: f.title, allow: 'autoplay; encrypted-media; fullscreen; picture-in-picture', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin' })
    : kind === 'image' ? h('img', { src, alt: f.title }) : h(kind, { src, controls: true, playsinline: true, preload: 'metadata', onended: () => { if (track && !done) finish(true).catch(e => toast(errText(e), true)); } });
  const box = pdf ? desk() : h('div.viewer.play', null, h('header', null, h('button.btn.quiet', { type: 'button', onclick: () => close() }, icon('back'), 'رجوع'), h('b', null, nm(f.title))),
    h('main.show', null, h('div.stage', { cls: kind }, kind === 'audio' && icon('audio'), media), h('div.under-stage', null, f.note && h('p', null, say(f.note)), h('div.row', null, track && tick, web && link(f.url, 'btn quiet', icon('link'), `افتحه على ${web.site}`)))));
  /* the pages, and under them where you are, bigger and smaller */
  function desk() {
    const at = h('input', { type: 'number', min: 1, max: book.pages, inputMode: 'numeric', dir: 'ltr', 'aria-label': 'رقم الصفحة', onchange: () => { book.go(+at.value || 1); at.blur(); } });
    const less = h('button.btn.square', { type: 'button', 'aria-label': 'صغّر', onclick: () => book.zoom(-.5) }, icon('minus')), more = h('button.btn.square', { type: 'button', 'aria-label': 'كبّر', onclick: () => book.zoom(.5) }, icon('plus'));
    const take = free && h('button.btn.sm.take', { type: 'button', onclick: () => busy(take, async () => { const u = await limit(api.url(f, true)), a = h('a', { href: u, download: f.name }); document.body.append(a); a.click(); a.remove(); }) }, 'نزّله');
    desk.go = () => book.start(+kept() || 1, (n, all, z) => { if (document.activeElement !== at) at.value = n; less.disabled = z <= 1; more.disabled = z >= 3; });
    return h('div.viewer.play.pdf', null, h('header', null, h('button.btn.quiet', { type: 'button', onclick: () => close() }, icon('back'), 'رجوع'), h('b', null, nm(f.title)), take), book.box,
      h('footer.under-pages', null, h('label', null, at, h('span', { dir: 'ltr' }, `/ ${book.pages}`)), h('span.row', null, less, more), track && tick));
  }
  function kept() { try { return localStorage.getItem(PAGE + f.id); } catch { return 0; } }
  host.replaceChildren(box); desk.go?.();
  const clock = setInterval(() => {
    if (document.visibilityState !== 'visible' || (media.paused ?? false)) return;
    if ((sec += 10) >= 60) { sec = 0; t.min = (t.min || 0) + 1; flush(); }
  }, 10000);
  flush();
  return { id: f.id, flush, async leave() { left = true; clearInterval(clock); if (sec >= 30) t.min = (t.min || 0) + 1; media.pause?.(); if (pdf) book.close(); box.remove(); await flush(); } };
}
/* the reader is a file of its own: only a PDF needs it */
async function open(api, f, stamp) {
  const { read } = await limit(import(READER), 30000);
  try { return await read({ size: f.size, stamp, get: (a, b) => limit(api.part(f, a, b), 45000), keep: n => { try { localStorage.setItem(PAGE + f.id, n); } catch {} } }); }
  catch (e) { throw /^(InvalidPDF|Password|MissingPDF|FormatError)/.test(e?.name) ? Object.assign(new Error('pdf'), { error: 'say', say: 'الملف ده مش بيتقري: ممكن يكون تالف أو عليه باسورد.' }) : e; }
}
