/* A row of canal houses that says something: every house is a day, a unit or a lesson, and the light in it is what has
   been done there. The big row hangs on the first page and above a course, a small one stands on the card of a course. */
import { h, draw, icon, mount } from './ui.js';
import { B, house, fachwerk, tree, mill, cloud, gull } from './tableau.js';
import { isNight } from './theme.js';

/* the hour of the house, in its two languages */
const GREET = { morning: ['Goedemorgen', 'Guten Morgen', 'صباح الخير'], day: ['Goedemiddag', 'Guten Tag', 'نهارك سعيد'], evening: ['Goedenavond', 'Guten Abend', 'مساء الخير'] };
const hour = () => new Date().getHours();
export const part = () => hour() >= 5 && hour() < 12 ? 'morning' : hour() >= 12 && hour() < 18 ? 'day' : 'evening';
export const greeting = () => GREET[part()];
export const dark = () => isNight() || part() === 'evening';

/* what the houses look like, one after the other: gable, colour, windows across, floors, height */
const ROW = [['step', 'a', 3, 3, 214], ['neck', 'b', 2, 3, 206], ['hout', '', 0, 0, 158], ['bell', 'c', 3, 3, 212], ['spout', 'd', 3, 2, 172], ['step', 'c', 2, 3, 226], ['neck', 'a', 3, 3, 192], ['bell', 'b', 2, 3, 218], ['point', 'c', 3, 2, 180], ['step', 'd', 3, 3, 200]];
const W = 96, TOP = 484;
const star = ([x, y], i) => { const s = i % 3 + 2.4; return `<path d="M${x} ${y - s - 1.6}l1.6 ${s} ${s} 1.6-${s} 1.6-1.6 ${s}-1.6-${s}-${s}-1.6 ${s}-1.6z"/>`; };
/* list: [{ lit: 0 to 1, later: it has not come yet }]; the first one stands on the right, as we read.
   On a wide screen moon and stars, or cloud and gulls, stand between the gables: beside the words they were in the way of a long name.
   sky: 'nacht' or 'dag', nothing for a row on paper */
export function row(list, sky) {
  const n = list.length, all = list.map((d, i) => {
    const [kind, c, cols, rows, high] = ROW[i % ROW.length], x = (n - 1 - i) * W + 1, lit = d.later ? 0 : d.lit;
    return `<g class="huis${d.later ? ' later' : ''}${lit > 0 ? ' licht' : ''}">${kind === 'hout' ? fachwerk(x + 4, W - 10, high, lit) : house(x, W - 3, high, kind, c, cols, rows, lit)}</g>`;
  }).join('');
  return draw(`<svg class="tableau straatje" viewBox="0 ${TOP} ${n * W} ${B - TOP}" aria-hidden="true">${sky && n > 4 ? sky === 'nacht' ? `<g class="breed ster"><path class="maan" d="M${(n - 5) * W + 46} ${B - 300}a33 33 0 1 0 38 38 27 27 0 0 1-38-38z"/>${[[96, 512], [282, 500], [384, 520], [440, 498], [577, 506]].map(star).join('')}</g>` : `<g class="breed">${cloud((n - 5) * W - 6, 508, .72)}${gull(n * W - 262, 520, .72)}${gull(n * W - 232, 533, .5)}</g>` : ''}${all}</svg>`);
}

/* the sky over it */
const STARS = [[70, 60], [150, 130], [236, 40], [322, 214], [404, 48], [690, 62], [770, 150], [840, 48], [196, 220], [90, 270], [720, 240]];
const sky = night => [night && draw(`<svg class="tableau hemel" viewBox="0 0 900 420" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><g class="ster">${STARS.map(star).join('')}</g></svg>`),
  /* on a phone: beside the name, over the greeting. The words leave this corner free (.doek h1 and .under) */
  draw(night ? '<svg class="tableau luchtje" viewBox="0 0 80 80" aria-hidden="true"><path class="maan" d="M31.400 2.600a38 38 0 1 0 44 44 31 31 0 0 1-44-44z"/></svg>' : `<svg class="tableau luchtje" viewBox="-12 -10 156 74" aria-hidden="true">${cloud(0, 0, 1)}</svg>`)];
/* where there is room for it, the mill of the front door stands at the end of the street */
const molen = () => draw(`<svg class="tableau molentje" viewBox="0 300 392 ${B - 300}" aria-hidden="true">${tree(356, .8)}${mill()}</svg>`);

/* The painting: who comes in, the row of houses, and the canal with their names.
   say: what stands on the left of it · days: [{ t, sub, lit, now, later, tell }] · line: what the water says until a house is touched */
let shown = false;
export function painting({ say, days, line, label }) {
  const night = dark(), word = h('p.zin', { 'aria-live': 'polite' }, line), all = days.map(d => h('button', { type: 'button', cls: [d.now && 'now', d.lit > 0 && !d.later && 'licht', d.later && 'later'].filter(Boolean).join(' '), 'aria-pressed': 'false', 'aria-label': `${d.name || d.t}: ${d.tell}`, onclick: e => {
    const on = e.currentTarget.getAttribute('aria-pressed') === 'true'; for (const b of all) b.setAttribute('aria-pressed', 'false');
    if (on) { mount(word, line); return; } e.currentTarget.setAttribute('aria-pressed', 'true'); mount(word, h('b', null, d.name || d.t), ': ', d.tell);
  } }, h('b', null, d.t), h('small', null, d.sub || '\u00a0')));
  const first = !shown; shown = true;                                  // the lamps go on once, not every time the page is drawn again
  return h('div.doek', { cls: `${night ? 'nacht' : 'dag'} ${first ? 'aansteken' : ''}`, vars: { n: days.length } }, sky(night),
    h('div.doek-in', null, h('div.spr', null, say), molen(), h('figure.straat', { 'aria-hidden': 'true' }, row(days, night ? 'nacht' : 'dag'))),
    h('div.gracht', null, h('div.gracht-in', null, h('div.dagen', { role: 'group', 'aria-label': label }, all)), word));
}

/* the voice of the browser; nothing happens where there is none */
export const canSpeak = 'speechSynthesis' in window;
export function speak(list) {
  const s = window.speechSynthesis; if (!s) return;
  s.cancel();
  for (const [text, lang, rate] of list) { const u = new SpeechSynthesisUtterance(text); u.lang = lang; u.rate = rate || .85; const v = s.getVoices().find(v => v.lang.replace('_', '-').startsWith(lang.slice(0, 2))); if (v) u.voice = v; s.speak(u); }
}
/* the greeting of the hour, which can be heard */
export function hello(langs = ['nl', 'de']) {
  const [nl, de] = greeting(), words = [['nl', nl, 'nl-NL'], ['de', de, 'de-DE']].filter(x => langs.includes(x[0]));
  return h(canSpeak ? 'button.hoi' : 'span.hoi', canSpeak ? { type: 'button', 'aria-label': `اسمع ${words.map(w => w[1]).join('، ')}`, onclick: () => speak(words.map(w => [w[1], w[2]])) } : null, words.map(w => h('span', { lang: w[0] }, w[1])), canSpeak && icon('sound'));
}

/* a small row instead of a bar: how far somebody is. Every house is a part of the whole, the last lit one may be half on */
const MINI = [['step', 44], ['neck', 38], ['point', 34], ['bell', 42], ['spout', 32], ['step', 40], ['neck', 46], ['bell', 36]];
export function houses(done, of, label) {
  const n = Math.min(8, Math.max(3, of)), p = of ? done / of * n : 0;
  const one = (i) => {
    const [kind, high] = MINI[i % MINI.length], x = (n - 1 - i) * 30 + 1, w = 28, y = 64 - high, m = x + w / 2, on = Math.max(0, Math.min(1, p - i));
    const top = kind === 'step' ? `V${y - 4}h5v-4h5v-4h8v4h5v4h5V64` : kind === 'neck' ? `C${x + 1} ${y - 5} ${m - 5} ${y - 2} ${m - 5} ${y - 10}V${y - 13}L${m} ${y - 17}L${m + 5} ${y - 13}V${y - 10}C${m + 5} ${y - 2} ${x + w - 1} ${y - 5} ${x + w} ${y}V64` : kind === 'bell' ? `C${x} ${y - 9} ${m - 6} ${y - 7} ${m - 5} ${y - 13}C${m - 4} ${y - 17} ${m + 4} ${y - 17} ${m + 5} ${y - 13}C${m + 6} ${y - 7} ${x + w} ${y - 9} ${x + w} ${y}V64` : `L${m} ${y - 13}L${x + w} ${y}V64`;
    const rows = high > 38 ? 3 : 2, panes = []; for (let j = 0; j < rows; j++) for (let k = 0; k < 2; k++) panes.push([x + 6 + k * 10, y + 5 + j * 10]);
    const lit = Math.round(on * panes.length);
    return `<g class="${on > 0 ? 'licht' : ''}"><path class="muur" d="M${x} 64V${y}${top}z"/>${panes.map(([a, b], k) => `<rect class="${k < lit ? 'aan' : 'uit'}" x="${a}" y="${b}" width="6" height="7" rx="1"/>`).join('')}</g>`;
  };
  const s = draw(`<svg class="rijtje" viewBox="0 0 ${n * 30} 66" role="img">${Array.from({ length: n }, (_, i) => one(i)).join('')}</svg>`); s.setAttribute('aria-label', label); return s;
}
