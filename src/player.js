/* Sound, video, pictures and YouTube lessons, played inside the platform. */
import { h, icon, nm, say, link, limit, toast, errText, busy } from './ui.js';
import { ext, embed } from './shared.js';

const KIND = { mp3: 'audio', m4a: 'audio', wav: 'audio', ogg: 'audio', aac: 'audio', mp4: 'video', webm: 'video', mov: 'video', jpg: 'image', jpeg: 'image', png: 'image', webp: 'image', gif: 'image' };
export const playable = f => f.kind === 'link' ? !!embed(f.url) : f.kind === 'file' && !!KIND[ext(f.name)];

export async function player(host, { api, f, track, close, lost, live }) {
  const web = f.kind === 'link' && embed(f.url), kind = web ? 'web' : KIND[ext(f.name)], src = web ? web.src : await limit(api.url(f)); if (!live()) return null;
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
  const media = kind === 'web' ? h('iframe', { src, title: f.title, allow: 'autoplay; encrypted-media; fullscreen; picture-in-picture', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin' })
    : kind === 'image' ? h('img', { src, alt: f.title }) : h(kind, { src, controls: true, playsinline: true, preload: 'metadata', onended: () => { if (track && !done) finish(true).catch(e => toast(errText(e), true)); } });
  const box = h('div.viewer.play', null, h('header', null, h('button.btn.quiet', { type: 'button', onclick: () => close() }, icon('back'), 'رجوع'), h('b', null, nm(f.title))),
    h('main.show', null, h('div.stage', { cls: kind }, kind === 'audio' && icon('audio'), media), h('div.under-stage', null, f.note && h('p', null, say(f.note)), h('div.row', null, track && tick, web && link(f.url, 'btn quiet', icon('link'), `افتحه على ${web.site}`)))));
  host.replaceChildren(box);
  const clock = setInterval(() => {
    if (document.visibilityState !== 'visible' || (media.paused ?? false)) return;
    if ((sec += 10) >= 60) { sec = 0; t.min = (t.min || 0) + 1; flush(); }
  }, 10000);
  flush();
  return { id: f.id, flush, async leave() { left = true; clearInterval(clock); if (sec >= 30) t.min = (t.min || 0) + 1; media.pause?.(); box.remove(); await flush(); } };
}
