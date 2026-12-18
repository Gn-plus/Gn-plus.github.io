/* A logo somebody picked, made ready to hang on the door: without its empty edge, small enough to
   travel along with the page, and on a plate of its own colour when it was drawn in white. */
const W = 480, H = 200, MOST = 190000;
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const hex = (...c) => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const light = (r, g, b) => (.2126 * r + .7152 * g + .0722 * b) / 255;
/* how well two colours can be told apart, 1 to 21 */
const lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, lum = (r, g, b) => .2126 * lin(r) + .7152 * lin(g) + .0722 * lin(b);
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
/* what to write with on this colour */
export const inkOn = c => /^#[0-9a-f]{6}$/i.test(c) && 1.05 / (lum(...rgb(c)) + .05) < 4 ? '#0F2350' : '#fff';
/* the same colour, dark enough for white letters on it */
function firm(c) { let v = rgb(c); for (let i = 0; i < 30 && 1.05 / (lum(...v) + .05) < 4.5; i++) v = v.map(x => x * .93); return hex(...v); }

async function read(file) {
  const url = URL.createObjectURL(file), i = new Image(); i.src = url;
  try { await i.decode(); } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  const w = i.naturalWidth || 600, h = i.naturalHeight || 600, k = Math.min(/svg/.test(file.type) ? 4 : 1, 1000 / Math.max(w, h)), c = canvas(w * k, h * k);      // a drawing may grow, a photo may not
  c.getContext('2d', { willReadFrequently: true }).drawImage(i, 0, 0, c.width, c.height); return c;
}
/* { draw(colour) → data address, colours: what is in it, most first, pale: needs a plate behind it } */
export async function logoOf(file) {
  const c = await read(file), { width: w, height: h } = c, d = c.getContext('2d').getImageData(0, 0, w, h).data, px = (x, y) => (y * w + x) * 4;
  /* what lies behind it: nothing, or the colour of all four corners */
  const corners = [px(0, 0), px(w - 1, 0), px(0, h - 1), px(w - 1, h - 1)], clear = corners.some(o => d[o + 3] < 128), base = corners[0];
  const even = !clear && corners.every(o => [0, 1, 2].every(k => Math.abs(d[o + k] - d[base + k]) < 14)), white = even && light(d[base], d[base + 1], d[base + 2]) > .93;
  const bare = o => d[o + 3] < 20 || (white && [0, 1, 2].every(k => Math.abs(d[o + k] - d[base + k]) < 16));
  let x0 = w, y0 = h, x1 = -1, y1 = -1, sum = 0, n = 0; const tally = new Map();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = px(x, y); if (bare(o)) continue;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    if ((x + y * 3) % 5) continue;                                     // one in five tells enough about the colours
    const [r, g, b] = [d[o], d[o + 1], d[o + 2]]; sum += light(r, g, b); n++;
    if (Math.max(r, g, b) - Math.min(r, g, b) < 40) continue;
    const key = (r >> 5) << 10 | (g >> 5) << 5 | b >> 5, t = tally.get(key) || [0, 0, 0, 0]; t[0]++; t[1] += r; t[2] += g; t[3] += b; tally.set(key, t);
  }
  if (x1 < 0) throw { error: 'say', say: 'الصورة فاضية. جرّب صورة تانية.' };
  const colours = []; for (const [k, r, g, b] of [...tally.values()].sort((a, b) => b[0] - a[0])) {
    const v = [r / k, g / k, b / k]; if (k < n * .02 || colours.some(q => [0, 1, 2].reduce((a, i) => a + Math.abs(q[i] - v[i]), 0) < 110)) continue;
    colours.push(v); if (colours.length === 4) break;
  }
  const pale = clear && sum / n > .8, cut = [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
  return {
    pale, colours: colours.map(v => firm(hex(...v))),
    draw(colour) {
      let out = ''; const pad = pale ? Math.max(cut[2], cut[3]) * .09 : 0, fw = cut[2] + pad * 2, fh = cut[3] + pad * 2;
      for (let k = Math.min(1, W / fw, H / fh); k > .05; k *= .8) {
        const o = canvas(fw * k, fh * k), g = o.getContext('2d'); g.imageSmoothingQuality = 'high';
        if (pale) { g.fillStyle = colour; g.fillRect(0, 0, o.width, o.height); }
        g.drawImage(c, ...cut, pad * k, pad * k, cut[2] * k, cut[3] * k);
        out = o.toDataURL('image/webp', .92); if (!out.startsWith('data:image/webp')) out = o.toDataURL('image/png');
        if (out.length <= MOST) break;
      }
      return out;
    },
  };
}
