/* The covers of the courses (31 Dec 2026, the academy look): one drawing for each kind of course, on a colour of its own.
   Drawn here, original art: a mill with tulips, canal houses, a headset, two speech bubbles, the waves of a voice, a gate.
   Which one a course gets follows from its language, its level and the words of its title, so nothing has to be stored. */
import { draw } from './ui.js';

const ART = {
  mill: c => `<g fill="${c}"><path d="M198 172V96l-9-2 4-22h22l4 22-9 2v76z"/><g transform="rotate(18 205 72)"><rect x="203" y="10" width="4" height="124" rx="2"/><rect x="143" y="70" width="124" height="4" rx="2"/><rect x="207" y="14" width="13" height="52" rx="1.5" opacity=".75"/><rect x="190" y="78" width="13" height="52" rx="1.5" opacity=".75"/><rect x="149" y="55" width="52" height="13" rx="1.5" opacity=".75"/><rect x="209" y="76" width="52" height="13" rx="1.5" opacity=".75"/></g><circle cx="205" cy="72" r="6"/></g>`
    + [40, 70, 100, 262, 292].map((x, i) => `<path d="M${x} 180v-30M${x} 152l-10-8" stroke="${c}" stroke-width="3"/><path d="M${x - 9} 142c0-12 4-16 9-16s9 4 9 16c0 7-4 10-9 10s-9-3-9-10z" fill="${['#FF6B4A', '#FFD34D', '#FF8FB1', '#FFD34D', '#FF6B4A'][i]}"/>`).join(''),
  canal: c => `<g fill="${c}">${[[16, 70, 64], [86, 52, 84], [140, 60, 72], [202, 48, 90], [252, 62, 70]].map(([x, w, hi]) => `<path d="M${x} 150V${150 - hi + 18}l${w / 2} -18l${w / 2} 18V150z"/>${[0, 1].map(r => [0, 1].map(k => `<rect x="${x + 9 + k * (w / 2 - 4)}" y="${150 - hi + 28 + r * 24}" width="${w / 2 - 14}" height="14" rx="2" fill="#FFE9A8" opacity=".9"/>`).join('')).join('')}`).join('')}</g><path d="M0 154h320v26H0z" fill="${c}" opacity=".35"/><path d="M0 164q20-6 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0" stroke="#fff" stroke-opacity=".5" stroke-width="2" fill="none"/>`,
  headset: c => `<path d="M110 128v-24a50 50 0 0 1 100 0v24" fill="none" stroke="${c}" stroke-width="12" stroke-linecap="round"/><rect x="92" y="112" width="32" height="46" rx="12" fill="${c}"/><rect x="196" y="112" width="32" height="46" rx="12" fill="${c}"/><path d="M212 158q0 18-30 18h-14" stroke="${c}" stroke-width="6" fill="none" stroke-linecap="round"/><rect x="204" y="24" width="104" height="44" rx="14" fill="#fff" opacity=".95"/><path d="M222 68l-6 14 18-14z" fill="#fff" opacity=".95"/><text x="256" y="52" font-size="16" font-weight="700" text-anchor="middle" fill="${c}">Goedemiddag!</text>`,
  mouth: c => `<g fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round">${[16, 34, 58, 82, 50, 96, 64, 38, 74, 46, 26, 40, 14].map((hi, i) => `<path d="M${64 + i * 16} ${100 - hi / 2}v${hi}"/>`).join('')}</g><text x="160" y="160" font-size="26" font-weight="800" text-anchor="middle" fill="${c}" letter-spacing="2">ui · eu · ij · g</text>`,
  gate: c => `<g fill="${c}"><rect x="70" y="64" width="180" height="16" rx="3"/><path d="M92 64l68-26 68 26z"/>${[0, 1, 2, 3, 4, 5].map(i => `<rect x="${80 + i * 32}" y="84" width="14" height="74" rx="3"/>`).join('')}<rect x="62" y="158" width="196" height="12" rx="3"/></g><rect x="214" y="96" width="90" height="40" rx="14" fill="#fff" opacity=".95"/><text x="259" y="123" font-size="18" font-weight="700" text-anchor="middle" fill="${c}">Guten Tag</text>`,
  talk: c => `<rect x="40" y="40" width="130" height="64" rx="22" fill="#fff" opacity=".95"/><path d="M70 104l-8 20 26-20z" fill="#fff" opacity=".95"/><text x="105" y="80" font-size="21" font-weight="800" text-anchor="middle" fill="${c}">Hoe gaat het?</text><rect x="150" y="96" width="136" height="58" rx="22" fill="${c}"/><path d="M250 154l8 18-26-18z" fill="${c}"/><text x="218" y="132" font-size="20" font-weight="800" text-anchor="middle" fill="#fff">Goed, dank je!</text>`,
};
const PAINT = { mill: ['#6E9BFF', '#2B59C3', '#123076'], canal: ['#FCD34D', '#F59E0B', '#6B3A05'], headset: ['#FFA06B', '#F05A2E', '#6E1A0B'], talk: ['#5EEAD4', '#14B8A6', '#0B4F49'], mouth: ['#C084FC', '#7C3AED', '#2E0B66'], gate: ['#64748B', '#1E293B', '#020617'] };

/* which drawing a course gets */
export function kindOfCover(c) {
  const t = `${c.title || ''} ${c.about || ''}`;
  if (/كول|call|سنتر|klant/i.test(t)) return 'headset';
  if (/محادث|كلام|gesprek|spreken|conversation/i.test(t)) return 'talk';
  if (/نطق|uitspraak|aussprache/i.test(t)) return 'mouth';
  if (c.lang === 'de') return 'gate';
  return /^(A2|B|C)/.test(c.level || '') ? 'canal' : 'mill';
}
let n = 0;
export function cover(c, { tag = true } = {}) {
  const k = kindOfCover(c), [a, b, ink] = PAINT[k], id = 'cv' + ++n, level = tag && /^[ABC][0-2]$/.test(c.level || '') ? c.level : '';
  return draw(`<svg class="cover" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" style="direction:ltr" font-family="Segoe UI,Helvetica,Arial,sans-serif" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="320" height="180" fill="url(#${id})"/><circle cx="290" cy="20" r="70" fill="#fff" opacity=".07"/><circle cx="30" cy="190" r="60" fill="#fff" opacity=".06"/>${ART[k](ink)}${level ? `<text x="300" y="40" text-anchor="end" font-size="26" font-weight="900" fill="#fff" opacity=".95">${level}</text>` : ''}</svg>`);
}
