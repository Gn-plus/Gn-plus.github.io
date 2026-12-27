/* The picture on the front door: a Dutch tile tableau, painted in cobalt by day and
   in white on cobalt at night, when the lamps are on. Drawn here, not borrowed.
   street.js uses its houses again, with the light only where something was done. */
import { draw } from './ui.js';

export const B = 810;                                                // the quay
const r = n => Math.round(n * 10) / 10;

/* ---- canal houses ---- */
export function gable(kind, x, w, y) {                                      // the outline from the left shoulder to the right one, at height y
  const m = x + w / 2;
  if (kind === 'step') {
    const n = 5, dx = w / 2 / (n + .7), dy = 15; let p = '';
    for (let i = 0; i < n; i++) p += `V${r(y - dy * (i + 1))}H${r(x + dx * (i + 1))}`;
    p += `V${r(y - dy * (n + 1.2))}H${r(x + w - dx * n)}`;
    for (let i = n; i > 0; i--) p += `V${r(y - dy * i)}H${r(x + w - dx * (i - 1))}`;
    return p;
  }
  if (kind === 'neck') return `C${r(x + 4)} ${y - 20} ${r(m - w * .2)} ${y - 8} ${r(m - w * .2)} ${y - 44}V${y - 74}L${r(m)} ${y - 94}L${r(m + w * .2)} ${y - 74}V${y - 44}C${r(m + w * .2)} ${y - 8} ${r(x + w - 4)} ${y - 20} ${r(x + w)} ${y}`;
  if (kind === 'bell') return `C${r(x + 2)} ${y - 34} ${r(m - w * .22)} ${y - 26} ${r(m - w * .2)} ${y - 62}C${r(m - w * .18)} ${y - 84} ${r(m + w * .18)} ${y - 84} ${r(m + w * .2)} ${y - 62}C${r(m + w * .22)} ${y - 26} ${r(x + w - 2)} ${y - 34} ${r(x + w)} ${y}`;
  if (kind === 'spout') return `L${r(m - 11)} ${y - 66}V${y - 82}H${r(m + 11)}V${y - 66}L${r(x + w)} ${y}`;
  return `L${r(m)} ${y - 78}L${r(x + w)} ${y}`;
}
function panes(x, y, w, h, on = '') { return `<rect class="raam${on}" x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}"/><path class="roede" d="M${r(x + w / 2)} ${r(y)}v${r(h)}M${r(x)} ${r(y + h * .38)}h${r(w)}"/>`; }
/* lit, from 0 to 1: how many of its windows are on, or { n }: exactly so many. Without it the hour decides, as on the front door */
function lamps(lit, n) {
  if (lit === undefined) return () => '';
  const on = typeof lit === 'object' ? lit.n : lit > 0 ? Math.min(n, Math.max(2, Math.round(lit * n))) : 0, first = Array.from({ length: n }, (_, i) => i).sort((a, b) => a * 7 % n - b * 7 % n || a - b).slice(0, on); let i = 0;
  return () => first.includes(i++) ? ' aan' : ' uit';
}
export function house(x, w, h, kind, cls, cols, rows, lit) {
  const lamp = lamps(lit, cols * rows + 2), y = B - h, m = x + w / 2, gap = w / (cols + (cols + 1) * .55), pad = gap * .55, rh = (h - 78) / rows; let s = '';
  s += `<path class="gevel ${cls}" d="M${x} ${B}V${y}${gable(kind, x, w, y)}V${B}z"/>`;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) s += panes(x + pad + i * (gap + pad), y + 12 + j * rh, gap, rh * .66, lamp());
  if (kind === 'neck' || kind === 'bell') s += panes(m - 8, y - 44, 16, 22, lamp()) + `<path class="lijn" d="M${r(m)} ${y - 58}v-8"/>`;
  else if (kind === 'step' || kind === 'spout') s += panes(m - 9, y - 38, 18, 24, lamp()) + `<path class="balk" d="M${r(m)} ${y - 54}v-9"/>`;
  /* the street floor: a door with steps, and a shop window */
  const d = x + pad, dw = Math.max(18, gap * .9);
  s += `<path class="lijst" d="M${x} ${B - 60}h${w}"/><path class="deur" d="M${r(d)} ${B}v-38a${r(dw / 2)} ${r(dw / 2)} 0 0 1 ${r(dw)} 0v38z"/><circle class="knop" cx="${r(d + dw * .76)}" cy="${B - 18}" r="1.6"/>`;
  s += panes(d + dw + pad, B - 46, w - dw - pad * 3, 30, lamp());
  return s;
}
/* the German neighbour: half-timbered, with a steep roof */
export function fachwerk(x, w, h, lit) {
  const lamp = lamps(lit, 2), y = B - h, m = x + w / 2, a = h * .5; let s = `<path class="pan" d="M${x - 10} ${y + 4}L${m} ${y - 92}L${x + w + 10} ${y + 4}z"/><path class="leien" d="M${r(m - 18)} ${y - 60}h36M${r(m - 32)} ${y - 42}h64M${r(m - 47)} ${y - 24}h94M${r(m - 60)} ${y - 8}h120"/><rect class="pleister" x="${x}" y="${y + 4}" width="${w}" height="${h - 4}"/>`;
  s += `<path class="hout" d="M${x + 3} ${y + 4}V${B}M${x + w - 3} ${y + 4}V${B}M${x} ${y + 8}h${w}M${x} ${y + a}h${w}M${x} ${y + a + 12}h${w}M${r(x + w * .33)} ${y + 8}V${y + a}M${r(x + w * .67)} ${y + 8}V${y + a}M${x + 4} ${y + a}L${r(x + w * .33)} ${y + 10}M${x + w - 4} ${y + a}L${r(x + w * .67)} ${y + 10}M${r(x + w * .4)} ${y + a + 12}V${B}"/>`;
  s += panes(x + w * .39, y + 22, w * .22, a * .52, lamp()) + panes(x + w * .5, y + a + 30, w * .36, 38, lamp()) + `<path class="deur" d="M${r(x + w * .1)} ${B}v-58h${r(w * .22)}v58z"/><circle class="knop" cx="${r(x + w * .27)}" cy="${B - 26}" r="1.6"/>`;
  return s;
}

/* ---- the mill ---- */
const HX = 196, HY = 492;
export function mill() {
  const at = (y, o) => { const t = (y - 512) / (B - 512); return r(34 + 38 * t + o); };                // half the width of the body at height y
  let s = `<path class="dijk" d="M40 ${B}c40-26 92-34 156-34s116 8 156 34z"/>`;
  s += `<path class="molen" d="M${HX - at(786, 0)} 786L${HX - at(512, 0)} 512H${HX + at(512, 0)}L${HX + at(786, 0)} 786z"/>`;
  s += `<path class="riet" d="M${HX - 14} 520L${HX - 26} 640M${HX + 14} 520L${HX + 26} 640M${HX} 520V640"/>`;
  s += `<path class="kap" d="M${HX - 42} 514c0-40 18-56 42-56s42 16 42 56z"/><path class="lijn" d="M${HX - 42} 514h84"/>`;
  s += panes(HX - 9, 566, 18, 26) + panes(HX - 34, 690, 17, 26) + panes(HX + 17, 690, 17, 26) + `<path class="deur" d="M${HX - 14} 786v-42a14 14 0 0 1 28 0v42z"/>`;
  s += `<path class="stelling" d="M${HX - 104} 652H${HX + 104}M${HX - 104} 630H${HX + 104}${Array.from({ length: 14 }, (_, i) => `M${HX - 104 + i * 16} 630v22`).join('')}M${HX - 92} 652L${HX - at(706, 0)} 706M${HX + 92} 652L${HX + at(706, 0)} 706M${HX - 60} 652L${HX - at(690, 0)} 690M${HX + 60} 652L${HX + at(690, 0)} 690"/>`;
  const wing = `<path class="roe" d="M0 0V-176"/><path class="zeil" d="M5-44h34v128h-34z" transform="translate(0 -128)"/><path class="hek" d="M5-172h34M5-156h34M5-140h34M5-124h34M5-108h34M5-92h34M5-76h34M5-60h34M5-44h34M16-172V-44M28-172V-44M39-172V-44"/>`;
  s += `<g transform="translate(${HX} ${HY})"><g class="wieken">${[0, 90, 180, 270].map(a => `<g transform="rotate(${a})">${wing}</g>`).join('')}<circle class="as" r="7"/></g></g>`;
  return s;
}

/* ---- sky, water, flowers ---- */
export const cloud = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><path class="wolk" d="M8 60C-12 58-12 30 12 30 10 8 40 2 50 18 62-8 104-4 106 24c26-8 44 18 26 36z"/><path class="krul" d="M50 18c6 6 8 12 6 18M106 24c-4 4-12 6-18 4M12 30c8-2 14 0 18 6M30 60h86"/></g>`;
export const gull = (x, y, k) => `<path class="meeuw" transform="translate(${x} ${y}) scale(${k})" d="M-16-4C-10-12-4-10 0 0 4-10 10-12 16-4"/>`;
const waves = () => { let s = ''; for (let j = 0; j < 7; j++) for (let x = -40 + (j % 2) * 46; x < 940; x += 92) s += `M${x} ${832 + j * 18}q11.5-8 23 0t23 0`; return `<path class="golf" d="${s}"/>`; };
const boat = () => `<g transform="translate(560 872)"><path class="zeil2" d="M4-128C40-96 52-58 54-22H4zM-4-116C-26-84-34-54-36-24H-4z"/><path class="mast" d="M0 0V-134M0-22h56M0-24h-38"/><path class="vlag" d="M0-134l22-6-4 8 6 7-24 3z"/><path class="romp" d="M-66-14C-40-6 40-6 74-16 70 8 52 18 26 18h-60c-18 0-28-12-32-32z"/><path class="boord" d="M-60-2C-30 5 40 5 68-4"/></g>`;
function tulip(x, y, h, cls = '') {
  return `<g transform="translate(${x} ${y})"><path class="steel" d="M0 0C-2 ${-h * .4} 2 ${-h * .7} 0 ${-h}"/><path class="blad" d="M0-2C-26 ${-h * .22}-24 ${-h * .52}-30 ${-h * .62}-8 ${-h * .5}-2 ${-h * .3} 0-2zM0-2C24 ${-h * .18} 24 ${-h * .44} 32 ${-h * .54} 8 ${-h * .46} 3 ${-h * .26} 0-2z"/><g transform="translate(0 ${-h})"><path class="kelk ${cls}" d="M0 6C-20 6-22-14-17-36-10-32-5-26 0-38 5-26 10-32 17-36 22-14 20 6 0 6z"/><path class="nerf" d="M0-38C-6-24-8-8-4 4M0-38C6-24 8-8 4 4"/></g></g>`;
}
const tulips = () => [[24, 96], [78, 74], [130, 104], [186, 82], [238, 100], [296, 72], [350, 98], [404, 80], [458, 108, 'rode'], [514, 76], [566, 100], [622, 84], [674, 104], [730, 74], [784, 98], [836, 82], [882, 102]].map(([x, h, c]) => tulip(x, 1088, h, c)).join('');
const bike = () => `<g class="fiets" transform="translate(806 ${B - 15})"><circle r="15"/><circle cx="50" r="15"/><path d="M0 0L14-26H38L50 0M14-26L24 0H0M24 0L38-26M38-26l-3-9h9M14-26l-3-7M5-34h12"/><circle class="knop" cx="24" r="3"/></g>`;
export const tree = (x, k) => `<g transform="translate(${x} ${B}) scale(${k})"><path class="stam" d="M0 0V-70M0-46l-14-16M0-52l13-15"/><path class="kruin" d="M0-62C-34-58-44-92-24-106-26-134 18-142 24-114 48-104 38-62 0-62z"/></g>`;
const sky = () => { const at = [[70, 120], [148, 60], [236, 168], [318, 92], [402, 40], [470, 150], [556, 84], [640, 188], [716, 52], [790, 138], [852, 76], [96, 300], [420, 300], [520, 384], [690, 330], [846, 300]]; return `<g class="ster">${at.map(([x, y], i) => `<path d="M${x} ${y - (i % 3 + 4)}l1.6 ${i % 3 + 2.4} ${i % 3 + 2.4} 1.600-${i % 3 + 2.4} 1.600-1.600 ${i % 3 + 2.4}-1.600-${i % 3 + 2.4}-${i % 3 + 2.4}-1.600 ${i % 3 + 2.4}-1.600z"/>`).join('')}</g><path class="maan" d="M706 250a54 54 0 1 0 62 62 44 44 0 0 1-62-62z"/>`; };

/* a glaze that is never quite even, and the joints between the tiles */
function glaze(x0, y0, w, h, T) {
  let s = '', seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let y = y0; y < y0 + h; y += T) for (let x = x0; x < x0 + w; x += T) { const v = rnd(); s += `<rect class="${v < .5 ? 'mat' : 'glans'}" opacity="${(v < .5 ? v * .1 : (v - .5) * .34).toFixed(3)}" x="${x}" y="${y}" width="${T}" height="${T}"/>`; }
  let d = ''; for (let x = x0; x <= x0 + w; x += T) d += `M${x} ${y0}v${h}`; for (let y = y0; y <= y0 + h; y += T) d += `M${x0} ${y}h${w}`;
  return s + `<path class="voeg" d="${d}"/>`;
}

/* `wide` is the strip above the form on a phone; otherwise the tall picture beside it */
export function tableau({ night, wide }) {
  const [y, H] = wide ? [300, 600] : [0, 1080];
  const houses = [house(392, 92, 226, 'step', 'a', 3, 3), house(486, 84, 262, 'neck', 'b', 2, 4), fachwerk(574, 116, 168), house(694, 88, 244, 'bell', 'c', 3, 3), house(784, 100, 206, 'spout', 'd', 3, 3)].join('');
  return draw(`<svg class="tableau ${night ? 'nacht' : 'dag'}" viewBox="0 ${y} 900 ${H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <rect class="lucht" width="900" height="1080"/>${night ? sky() : wide ? cloud(392, 372, .62) : cloud(640, 84, 1) + cloud(470, 262, 1.15) + cloud(716, 352, .85)}
    ${night ? '' : wide ? gull(560, 420, .9) + gull(598, 442, .7) : gull(424, 392, 1) + gull(472, 412, .8) + gull(400, 340, .7) + gull(838, 264, .8)}
    ${tree(372, .95)}${houses}${mill()}<rect class="kade" y="${B}" width="900" height="12"/><path class="lijn" d="M0 ${B}h900M0 ${B + 12}h900"/>${bike()}
    <rect class="water" y="${B + 12}" width="900" height="270"/>${waves()}${wide ? '' : boat()}<path class="oever" d="M0 966C160 944 320 958 450 954S740 940 900 962V1080H0z"/>${tulips()}
    ${glaze(0, wide ? 300 : 0, 900, wide ? 600 : 1080, 90)}</svg>`);
}
