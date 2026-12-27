/* Papers that leave the platform as a picture: the report of a student and the certificate of a course.
   Drawn on a canvas on this device, with the letters of the platform; nothing goes over the network. */
import { h, mount, button, doer, field, sheet, icon, toast, draw, iso, dayFrom, longDay, monthName, mins, plus, first } from './ui.js';
import { B, house, tree } from './tableau.js';
import { row } from './street.js';
import { LANG } from './shared.js';
import LOGO from './logo.svg';

const INK = '#0F2350', KOBALT = '#21468B', MIST = '#4C618A', LAMP = '#FFBE4A', LINE = '#CCDCF0', ARAB = /[\u0600-\u06ff]/;
const ready = () => Promise.all([['700 60px "El Messiri"', 'شهادة'], ['700 60px "El Messiri"', 'GN+ Certificaat'], ['500 30px "Readex Pro"', 'تقرير'], ['500 30px "Readex Pro"', 'Certificaat'], ['400 30px "Readex Pro"', 'تقرير'], ['400 30px "Readex Pro"', 'Certificaat']].map(([f, t]) => document.fonts.load(f, t)));
const picture = code => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(code)}`; });
/* a drawing of ours gets its colours from the stylesheet: write them into it, so it can stand on its own */
async function inked(svg, cls, w, high) {
  const host = h('div.doek', { cls, 'aria-hidden': 'true' }, svg); host.classList.add('hidden-ink'); document.body.append(host);
  const all = [...svg.querySelectorAll('*')].map(e => { const s = getComputedStyle(e); return [e, ['fill', 'stroke', 'stroke-width', 'opacity', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray'].map(k => [k, s.getPropertyValue(k)])]; });
  for (const [e, l] of all) { for (const [k, v] of l) if (v) e.setAttribute(k, v); e.removeAttribute('class'); }
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); svg.setAttribute('width', w); svg.setAttribute('height', high); const code = new XMLSerializer().serializeToString(svg); host.remove(); return picture(code);
}
function pen(w, high) {
  const c = h('canvas', { width: w, height: high }); c.width = w; c.height = high; const x = c.getContext('2d');
  const write = (text, at, y, { size = 30, face = 'Readex Pro', weight = 400, color = INK, align = 'right', width, rtl } = {}) => {
    x.font = `${weight} ${size}px "${face}"`; x.direction = (rtl ?? ARAB.test(text)) ? 'rtl' : 'ltr'; x.textAlign = align; x.fillStyle = color; let s = size; while (width && x.measureText(text).width > width && s > 12) x.font = `${weight} ${s -= 2}px "${face}"`; x.fillText(text, at, y); return x.measureText(text).width;
  };
  const lines = (text, width, font) => { x.font = font; const out = []; for (const part of String(text).split('\n')) { let l = ''; for (const w of part.split(/\s+/)) { const t = l ? l + ' ' + w : w; if (x.measureText(t).width > width && l) { out.push(l); l = w; } else l = t; } out.push(l); } return out; };
  const box = (a, b, w, high, r, color) => { x.beginPath(); x.roundRect ? x.roundRect(a, b, w, high, r) : x.rect(a, b, w, high); x.fillStyle = color; x.fill(); };      // an older iPhone draws them square
  return { c, x, write, lines, box };
}

/* ---- how it leaves: shared on a phone, saved, or printed ---- */
function offer(title, make, name, fields, text, look = fields) {
  const show = h('div.sheetpaper', { role: 'status' }), say = h('p.note', null, 'ثانية واحدة، بنرسمها…'); let blob = null, busy = 0, d;
  const file = () => new File([blob], name() + '.png', { type: 'image/png' });
  const paint = async () => { const me = ++busy; try { const c = await make(); if (me !== busy) return; blob = await new Promise(ok => c.toBlob(ok, 'image/png')); if (me !== busy) return; c.setAttribute('role', 'img'); c.setAttribute('aria-label', title); mount(show, c); say.textContent = ''; } catch (e) { console.error(e); say.textContent = 'الصورة متعملتش. جرّب تاني.'; } };
  let t; for (const f of fields) f?.input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(paint, 350); });
  const save = () => { const u = URL.createObjectURL(blob), a = h('a', { href: u, download: name() + '.png' }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000); toast('الصورة نزلت على جهازك'); };
  const share = !!navigator.canShare && (() => { try { return navigator.canShare({ files: [new File([new Blob(['x'])], 'x.png', { type: 'image/png' })] }); } catch { return false; } })();
  d = sheet(title, look, show, say, h('div.row', null, share && doer('pri', [icon('share'), 'ابعتها'], async () => { if (!blob) return; try { await navigator.share({ files: [file()], text: text?.() }); } catch (e) { if (e.name !== 'AbortError') throw e; } }), doer(share ? '' : 'pri', [icon('save'), 'نزّلها صورة'], async () => blob && save()),
    button('', [icon('print'), 'اطبعها'], () => { if (!blob) return; const u = URL.createObjectURL(blob), i = h('img', { src: u, alt: title }), p = h('div', { id: 'print' }, i); i.onload = () => { document.body.append(p); document.body.classList.add('printing'); window.print(); setTimeout(() => { document.body.classList.remove('printing'); p.remove(); URL.revokeObjectURL(u); }, 500); }; })));
  d.classList.add('paper'); paint(); return d;
}
const safe = s => s.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'GN';

/* ================================================================ the certificate */
const WORDS = {
  nl: { head: 'Certificaat', gives: 'GN+ verklaart hierbij dat', course: l => `de cursus Nederlands, niveau ${l}, met goed gevolg heeft afgerond.`, teacher: 'Docent', date: 'nl-NL' },
  de: { head: 'Zertifikat', gives: 'GN+ bestätigt hiermit, dass', course: l => `den Deutschkurs, Niveau ${l}, erfolgreich abgeschlossen hat.`, teacher: 'Kursleitung', date: 'de-DE' },
  en: { head: 'Certificate', gives: 'GN+ hereby certifies that', course: l => `has successfully completed the English course, level ${l}.`, teacher: 'Teacher', date: 'en-GB' },
};
const LEVELS = ['A0', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
/* the tiles of the frame: a flower, a boat, a house and a mill, all in one brush */
const CORNER = '<path d="M0 0C7 .8 11 4.5 11.5 11.5 4.5 11 .8 7 0 0z" fill="#21468B"/>', TILE = art => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="200" height="200"><rect width="100" height="100" fill="#FBFDFF"/>${[0, 90, 180, 270].map(r => `<g transform="rotate(${r} 50 50) translate(5 5) scale(1.25)">${CORNER}</g>`).join('')}<g fill="none" stroke="#21468B" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${art}</g><rect x="1" y="1" width="98" height="98" fill="none" stroke="#C6D8ED" stroke-width="2"/></svg>`;
const ART = [
  '<path d="M50 78V52M50 74C40 70 37 62 36 56 44 58 49 64 50 72 51 62 56 57 64 55 63 63 60 71 50 74"/><path d="M50 52C39 52 37 41 40 27 44 29 47 33 50 25 53 33 56 29 60 27 63 41 61 52 50 52z" fill="#A9C1E5"/>',
  '<path d="M30 62C40 68 60 68 72 60 70 72 62 76 54 76H44C36 76 32 70 30 62z" fill="#21468B"/><path d="M50 60V24M54 30C66 38 70 48 70 56H54zM46 34C38 42 35 50 34 56H46z" fill="#A9C1E5"/>',
  '<path d="M34 76V46h5v-6h5v-6h5v-7h7v7h5v6h5v6h5v30z" fill="#A9C1E5"/><path d="M42 54h7v9h-7zM56 54h7v9h-7zM48 76V66h9v10" fill="#FBFDFF"/>',
  '<path d="M42 78l3-32h10l3 32z" fill="#A9C1E5"/><path d="M50 44L30 26M50 44L70 24M50 44L68 62M50 44L32 60" stroke-width="4"/><path d="M27 31l8-9M65 21l9 8M64 67l9-8M29 55l7 9"/>',
];
async function certificate({ name, lang, level, day, by }) {
  await ready(); const W = 2000, H = 1414, T = 100, { c, x, write } = pen(W, H), w = WORDS[lang], tiles = await Promise.all(ART.map(a => picture(TILE(a)))), logo = await picture(LOGO.replace('<svg ', '<svg width="888" height="350" '));
  x.fillStyle = '#FBFDFF'; x.fillRect(0, 0, W, H);
  const th = (H - 2 * T) / 12, put = (i, a, b, tw, hh) => x.drawImage(tiles[i % 4], a, b, tw, hh); let k = 0;
  for (let i = 0; i < W / T; i++) put(k++, i * T, 0, T, T); for (let j = 0; j < 12; j++) { put(j + 1, W - T, T + j * th, T, th); put(j + 3, 0, T + j * th, T, th); } k = 1; for (let i = 0; i < W / T; i++) put(k++, i * T, H - T, T, T);
  x.lineWidth = 5; x.strokeStyle = KOBALT; x.strokeRect(T + 14, T + 14, W - 2 * T - 28, H - 2 * T - 28); x.lineWidth = 2; x.strokeRect(T + 25, T + 25, W - 2 * T - 50, H - 2 * T - 50);
  /* the street, faint, at the foot of the page */
  const kinds = [['step', 'a', 3, 3, 150], ['neck', 'b', 2, 3, 168], ['bell', 'c', 3, 3, 142], ['spout', 'd', 3, 2, 120], ['step', 'c', 2, 3, 172], ['neck', 'a', 3, 3, 150], ['bell', 'b', 2, 3, 160], ['point', 'c', 3, 2, 126]], n = 23;
  const street = draw(`<svg class="tableau straatje" viewBox="0 ${B - 262} ${n * 96} 262">${Array.from({ length: n }, (_, i) => { const [g, q, a, b, high] = kinds[i % kinds.length]; return house(i * 96 + 1, 93, high, g, q, a, b, 0); }).join('')}</svg>`), sw = W - 2 * T - 54, sh = sw * 262 / (n * 96);
  const row = await inked(street, 'dag', sw, sh); x.globalAlpha = .3; x.drawImage(row, T + 27, H - T - 27 - sh, sw, sh); x.globalAlpha = 1;
  const m = W / 2, mid = { align: 'center' }; x.drawImage(logo, m - 178, 158, 356, 140);
  write(w.head, m, 414, { ...mid, size: 116, face: 'El Messiri', weight: 700, color: KOBALT, rtl: false }); write('شهادة إتمام', m, 484, { ...mid, size: 46, face: 'El Messiri', weight: 700, color: MIST });
  write(w.gives, m, 580, { ...mid, size: 36, color: MIST, rtl: false });
  write(name, m, 706, { ...mid, size: 104, face: 'El Messiri', weight: 700, color: INK, width: 1500 }); x.fillStyle = LAMP; x.fillRect(m - 330, 742, 660, 7);
  write(w.course(level), m, 826, { ...mid, size: 38, weight: 500, width: 1560, rtl: false }); write(`تشهد GN+\u200e بإتمام كورس ال${LANG[lang]}، مستوى ${level}، بنجاح.`, m, 890, { ...mid, size: 36, color: MIST });
  const on = new Date(day + 'T12:00:00'), foot = 990; x.strokeStyle = LINE; x.lineWidth = 3;
  for (const [at, big, small] of [[m + 440, on.toLocaleDateString(w.date, { day: 'numeric', month: 'long', year: 'numeric' }), on.toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' })], [m - 440, by, w.teacher]]) { write(big, at, foot, { ...mid, size: 38, face: 'El Messiri', weight: 700, color: KOBALT, width: 560, rtl: false }); x.beginPath(); x.moveTo(at - 250, foot + 18); x.lineTo(at + 250, foot + 18); x.stroke(); write(small, at, foot + 56, { ...mid, size: 28, color: MIST }); }
  return c;
}
/* p: the student · lang, level: of the group · by: who signs */
export function certify(p, { lang = 'nl', level = 'A1', by }) {
  const name = field('الاسم على الشهادة', { value: p.name, maxLength: 60, required: true }, 'بالعربي أو بالإنجليزي، زي ما هو مكتوب في البطاقة.'), l = field('اللغة', { tag: 'select', options: Object.entries(LANG), value: lang }), v = field('المستوى', { tag: 'select', options: LEVELS.map(x => [x, x]), value: LEVELS.includes(level) ? level : 'A1' }), day = field('التاريخ', { type: 'date', value: iso(), required: true }), who = field('بتوقيع', { value: by, maxLength: 60 });
  return offer('شهادة إتمام', () => certificate({ name: name.value || p.name, lang: l.value, level: v.value, day: day.value || iso(), by: who.value || by }), () => safe(`شهادة ${name.value} ${v.value}`), [name, l, v, day, who], () => plus(`مبروك يا ${first(p.name)}! شهادة إتمام مستوى ${v.value} من GN+`), [name, h('div.two', null, l, v), h('div.two', null, day, who)]);
}

/* ================================================================ the report */
async function report({ name, where, days, facts, hard, word, by, span }) {
  await ready(); const W = 1080, H = 1700, QUAY = 806, { c, x, write, lines, box } = pen(W, H), logo = await picture(LOGO.replace('<svg ', '<svg width="444" height="175" ')), R = W - 64;
  x.fillStyle = '#EDF3FB'; x.fillRect(0, 0, W, H); x.fillStyle = '#132C5C'; x.fillRect(0, 0, W, QUAY + 78);
  x.fillStyle = '#FFE3B0'; x.beginPath(); x.arc(150, 190, 62, 0, 7); x.fill(); x.fillStyle = '#132C5C'; x.beginPath(); x.arc(178, 172, 56, 0, 7); x.fill();
  x.fillStyle = '#E7F0FD'; for (const [a, b, s] of [[300, 90, 4], [420, 210, 3], [560, 70, 3], [90, 330, 3], [360, 330, 4], [700, 150, 3], [250, 260, 3]]) { x.beginPath(); x.moveTo(a, b - s * 2.4); x.lineTo(a + s * .7, b - s * .7); x.lineTo(a + s * 2.4, b); x.lineTo(a + s * .7, b + s * .7); x.lineTo(a, b + s * 2.4); x.lineTo(a - s * .7, b + s * .7); x.lineTo(a - s * 2.4, b); x.lineTo(a - s * .7, b - s * .7); x.fill(); }
  box(R - 232, 44, 232, 104, 20, '#fff'); x.drawImage(logo, R - 214, 56, 196, 77);
  write('تقرير المتابعة', R, 224, { size: 34, weight: 500, color: '#B4C7EA' }); write(name, R, 300, { size: 74, face: 'El Messiri', weight: 700, color: '#fff', width: 800 }); write([where, span].filter(Boolean).join('، '), R, 352, { size: 30, color: '#D3E1F5', width: 900 });
  const svg = row(days), box7 = svg.viewBox.baseVal, sw = 860, sh = sw * box7.height / box7.width, img = await inked(svg, 'nacht', sw, sh), left = (W - sw) / 2; x.drawImage(img, left, QUAY - sh, sw, sh);
  x.fillStyle = '#0D2048'; x.fillRect(0, QUAY, W, 78); x.fillStyle = '#4B78C8'; x.fillRect(0, QUAY - 2, W, 4); days.forEach((d, i) => write(d.t, left + sw - (i + .5) * sw / 7, QUAY + 50, { size: 27, weight: d.now ? 700 : 400, align: 'center', color: d.lit ? '#FFC95F' : '#B4C7EA' }));
  let y = QUAY + 114; const gap = 20, half = (W - 128 - gap) / 2, last = Math.min(4, facts.length) - 1;
  facts.slice(0, 4).forEach(([big, small], i) => { const alone = i === last && !(i % 2), tw = alone ? W - 128 : half, a = i % 2 || alone ? 64 : 64 + half + gap, b = y + (i >> 1) * 160; box(a, b, tw, 140, 24, '#fff'); write(big, a + tw - 28, b + 68, { size: 52, face: 'El Messiri', weight: 700, color: KOBALT, width: tw - 56 }); write(small, a + tw - 28, b + 112, { size: 27, color: MIST, width: tw - 56 }); });
  y += Math.ceil(Math.min(4, facts.length) / 2) * 160 + 14;
  const said = word ? lines(word, W - 200, '500 31px "Readex Pro"').slice(0, 6) : [];
  if (hard.length) { write('للمراجعة', R, y + 34, { size: 32, face: 'El Messiri', weight: 700 }); let a = R; for (const t of hard.slice(0, 4)) { x.font = '500 27px "Readex Pro"'; const tw = x.measureText(t).width + 44; if (a - tw < 64) break; box(a - tw, y + 56, tw, 56, 16, '#FFEFCB'); write(t, a - 22, y + 93, { size: 27, weight: 500, color: '#7A4300' }); a -= tw + 12; } y += 140; }
  if (said.length) { const high = 84 + said.length * 48; box(64, y, W - 128, high, 24, '#fff'); box(W - 64 - 10, y + 22, 10, high - 44, 5, LAMP); write('كلمة المدرّس', R - 30, y + 48, { size: 28, face: 'El Messiri', weight: 700, color: MIST }); said.forEach((l, i) => write(l, R - 30, y + 98 + i * 48, { size: 31, weight: 500 })); y += high + 20; }
  /* as long as it has to be, no longer */
  const end = Math.max(1180, y + 100), out = pen(W, end); out.x.drawImage(c, 0, 0); out.x.fillStyle = KOBALT; out.x.fillRect(0, end - 76, W, 76); out.write(by, W - 64, end - 28, { size: 28, face: 'El Messiri', weight: 700, color: '#fff', width: 560, rtl: false }); out.write(longDay(iso()) + ' ' + iso().slice(0, 4), 64, end - 28, { size: 25, color: '#D3E1F5', align: 'left' }); return out.c;
}
/* data(days): what there is to say about the last so many days */
export function reportOn(p, { where, by, data }) {
  const span = field('عن مدة', { tag: 'select', options: [['30', 'آخر 30 يوم'], ['7', 'آخر أسبوع'], ['90', 'آخر 3 شهور']], value: '30' }), word = field('كلمة منك', { tag: 'textarea', rows: 2, maxLength: 260, placeholder: 'مستوى النطق اتحسن، محتاجين نركز على ترتيب الجملة' }, 'اختياري. بتظهر جوه التقرير.');
  return offer(`تقرير ${first(p.name)}`, () => { const r = data(+span.value); return report({ name: p.name, where, by, word: word.value, span: span.input.selectedOptions[0].text, ...r }); }, () => safe(`تقرير ${p.name}`), [span, word], () => plus(`تقرير متابعة ${first(p.name)} من GN+`));
}
