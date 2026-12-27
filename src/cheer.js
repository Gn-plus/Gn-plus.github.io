/* A handful of tulip petals when something is finished. Nobody who asked for less movement gets them. */
import { h } from './ui.js';

const calm = matchMedia('(prefers-reduced-motion:reduce)'), TINT = ['#AE1C28', '#FFBE4A', '#F58220', '#4F78BE', '#fff'];
export function cheer(from, many = 14) {
  if (calm.matches || !from?.getBoundingClientRect) return;
  const r = from.getBoundingClientRect(), box = h('div.petals', { 'aria-hidden': 'true', vars: { x: `${r.left + r.width / 2}px`, y: `${r.top + r.height / 2}px` } },
    Array.from({ length: many }, (_, i) => { const a = i / many * 2 * Math.PI + Math.random() * .5, far = 46 + Math.random() * (many > 20 ? 170 : 70); return h('i', { vars: { c: TINT[i % TINT.length], dx: `${Math.cos(a) * far}px`, dy: `${Math.sin(a) * far - 30}px`, r: `${Math.round(Math.random() * 540 - 270)}deg`, d: `${(Math.random() * .12).toFixed(2)}s` } }); }));
  document.body.append(box); setTimeout(() => box.remove(), 1600);
}
