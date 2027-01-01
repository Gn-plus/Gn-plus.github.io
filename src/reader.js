/* A PDF inside the platform, page by page on a canvas: no tab with a download button, no address that can be passed on.
   Over every page, inside the picture itself, stands who is reading. Built apart (assets/reader.js, assets/reader.work.js):
   only who opens a PDF loads it. It asks for the parts of the file it needs, not for all of it: a book of 700 pages opens at once.
   What it is not: a lock. A photo of the screen always works, and whoever knows how can still get at the file. */
import { getDocument, GlobalWorkerOptions, PDFDataRangeTransport } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { h } from './ui.js';

const PIECE = 262144, MOST = 6e6;                                      // of a canvas: more pixels than this and an iPhone gives up
let worker;

/* get(from, to) answers { data, whole }; whole: the server sent everything instead of a part */
export async function read({ get, size, stamp, keep }) {
  worker ||= new Worker(new URL(WORK, import.meta.url)); GlobalWorkerOptions.workerPort = worker;
  const first = await get(0, Math.min(PIECE, size)), base = { isEvalSupported: false, disableAutoFetch: true, disableStream: true, rangeChunkSize: PIECE, verbosity: 0 };
  let bad = () => {}; const lost = new Promise((_, no) => { bad = no; }); lost.catch(() => {});
  let task;
  if (first.whole || size <= PIECE) task = getDocument({ ...base, data: first.data });
  else {
    const range = new PDFDataRangeTransport(size, new Uint8Array(first.data));
    range.requestDataRange = async (a, b) => {
      for (let n = 0; ; n++) try { const r = await get(a, b); return range.onDataRange(a, new Uint8Array(r.whole ? r.data.slice(a, b) : r.data)); }
      catch (e) { if (n >= 3 || task.destroyed) return bad(e); await new Promise(ok => setTimeout(ok, 800 * (n + 1))); }
    };
    task = getDocument({ ...base, range });
  }
  const doc = await Promise.race([task.promise, lost]), one = await Promise.race([doc.getPage(1), lost]), shape = one.getViewport({ scale: 1 });

  const box = h('div.sheets', { dir: 'ltr', tabIndex: 0, role: 'document', oncontextmenu: e => e.preventDefault() }), sheets = [], near = new Set();
  let zoom = 1, wide = 0, seen = Date.now(), at = 1, onpage = () => {}, over = false;
  const width = () => Math.max(200, Math.min(box.clientWidth - 16, 900) * zoom);
  const size1 = s => { s.el.style.width = wide + 'px'; s.el.style.height = Math.round(wide * s.tall) + 'px'; };
  for (let i = 1; i <= doc.numPages; i++) { const s = { n: i, tall: shape.height / shape.width, el: h('div.leaf', { 'aria-label': `صفحة ${i}` }) }; s.el.n = s; sheets.push(s); }

  function mark(g, w, t) {
    if (!stamp) return;
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = .11; g.fillStyle = '#0F2350'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
    const px = Math.max(11, w * .034); g.font = `600 ${px}px "Readex Pro",system-ui,sans-serif`;
    const gap = w * .46; let row = 0;
    for (let y = gap * .4; y < t + gap / 2; y += gap * .62, row++) for (let x = row % 2 ? 0 : gap / 2; x <= w + 1; x += gap) {
      g.save(); g.translate(x, y); g.rotate(-.42); stamp.forEach((line, i) => g.fillText(line, 0, (i - (stamp.length - 1) / 2) * px * 1.35)); g.restore();
    }
    g.restore();
  }
  const drop = s => { s.job?.cancel(); s.job = null; s.w = 0; if (s.c) { s.c.width = s.c.height = 0; s.c.remove(); s.c = null; } };
  async function paint(s) {
    if (over || s.w === wide || s.busy === wide) return;
    const w = s.busy = wide; s.job?.cancel();
    try {
      const page = await doc.getPage(s.n), v = page.getViewport({ scale: 1 }); if (over || !near.has(s) || w !== wide) return;
      const tall = v.height / v.width; if (Math.abs(tall - s.tall) > .002) { s.tall = tall; const was = s.el.offsetTop + s.el.offsetHeight < box.scrollTop, before = s.el.offsetHeight; size1(s); if (was) box.scrollTop += s.el.offsetHeight - before; }
      const k = Math.min(devicePixelRatio || 1, 2.5, Math.sqrt(MOST / (w * w * tall))), c = h('canvas'); c.width = Math.round(w * k); c.height = Math.round(w * tall * k);
      const g = c.getContext('2d', { alpha: false }); s.job = page.render({ canvasContext: g, viewport: page.getViewport({ scale: c.width / v.width }) });
      await s.job.promise; s.job = null; mark(g, c.width, c.height); page.cleanup();
      if (over || !near.has(s) || w !== wide) { c.width = c.height = 0; return; }
      if (s.c) { s.c.width = 0; s.c.remove(); } s.c = c; s.w = w; s.el.replaceChildren(c);
    } catch (e) { if (e?.name !== 'RenderingCancelledException') { console.error(e); if (!s.c) s.el.textContent = 'الصفحة دي مفتحتش'; } }
    finally { if (s.busy === w) s.busy = 0; if (!over && near.has(s) && s.w !== wide && w !== wide) paint(s); }
  }
  const eye = new IntersectionObserver(list => list.forEach(({ target: { n: s }, isIntersecting }) => { if (isIntersecting) { near.add(s); paint(s); } else { near.delete(s); drop(s); } }), { root: box, rootMargin: '900px 0px' });

  const go = n => { const s = sheets[Math.min(Math.max(1, n | 0), sheets.length) - 1]; box.scrollTop = s.el.offsetTop - 8; };
  /* which page is in the middle: they are in order, so look in halves */
  function look() { const y = box.scrollTop + box.clientHeight / 2; let a = 0, b = sheets.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (sheets[m].el.offsetTop <= y) a = m; else b = m - 1; } if (a + 1 !== at) { at = a + 1; keep?.(at); } onpage(at, sheets.length, zoom); }
  function lay() {
    if (over || !box.clientWidth) return; const w = Math.round(width()); if (w === wide) return;
    const s = sheets[at - 1], part = wide ? (box.scrollTop - s.el.offsetTop) / Math.max(1, s.el.offsetHeight) : 0, mid = box.scrollWidth > box.clientWidth ? (box.scrollLeft + box.clientWidth / 2) / box.scrollWidth : .5;
    wide = w; sheets.forEach(size1); box.scrollTop = s.el.offsetTop + part * s.el.offsetHeight; box.scrollLeft = mid * box.scrollWidth - box.clientWidth / 2; near.forEach(paint);
  }
  const wait = new ResizeObserver(() => lay());
  box.addEventListener('scroll', () => { seen = Date.now(); look(); }, { passive: true });
  box.append(...sheets.map(s => s.el));
  return {
    box, pages: doc.numPages, go,
    start(page, tell) { onpage = tell; lay(); go(page); sheets.forEach(s => eye.observe(s.el)); wait.observe(box); look(); tell(at, sheets.length, zoom); },
    zoom(d) { zoom = Math.min(3, Math.max(1, zoom + d)); seen = Date.now(); lay(); look(); },
    get paused() { return Date.now() - seen > 240000; },                // left open and not read
    close() { over = true; eye.disconnect(); wait.disconnect(); sheets.forEach(drop); task.destroy(); },
  };
}
