#!/usr/bin/env node
/* npm install && npm run build
   src/ -> assets/ and index.html. Commit the result: GitHub Pages serves it as it is.
   node tools/build.mjs --preview   the same into preview/: a copy to try at https://gn-plus.github.io/preview/ before it goes live.
   It works on the real database, with the real accounts, but takes no part in the app on the phone (no sw.js, no manifest). */
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, cpSync } from 'node:fs';
import QR from 'qrcode';

/* where the platform lives: the code for the camera carries this address. What else changes after a move is in CLAUDE.md */
const SITE = 'https://gn-plus.github.io/';

const TRY = process.argv.includes('--preview'), OUT = TRY ? 'preview/' : '';
const at = p => new URL('../' + p, import.meta.url), path = p => at(p).pathname, to = p => at(OUT + p), toPath = p => to(p).pathname;
mkdirSync(to('assets/fonts'), { recursive: true });
for (const f of ['el-messiri', 'readex-pro']) for (const s of ['arabic', 'latin'])
  copyFileSync(at(`node_modules/@fontsource-variable/${f}/files/${f}-${s}-wght-normal.woff2`), to(`assets/fonts/${f}-${s}.woff2`));
if (TRY) { for (const f of ['icon.svg', 'icon-180.png', 'icon-192.png', 'badge.png']) copyFileSync(at('assets/' + f), to('assets/' + f)); copyFileSync(at('config.js'), to('config.js')); }

/* the reader of PDF files: apart, because it is big and few pages need it. Its names carry their version, for main.js does not go through the page */
const lib = { bundle: true, minify: true, target: ['es2021', 'safari15'], charset: 'utf8', legalComments: 'none' }, ver = f => createHash('sha256').update(readFileSync(to(f))).digest('hex').slice(0, 8);
/* to reach the last page the library looks at every page before it, and so fetches nearly the whole book. When the list of pages is flat (as many entries as pages) the right entry is known */
const flat = { name: 'flat', setup: b => b.onLoad({ filter: /pdf\.worker\.mjs$/ }, ({ path: p }) => {
  const s = readFileSync(p, 'utf8'), at = s.indexOf('if (!Array.isArray(kids)) {', s.indexOf('async getPageDict(')); if (at < 0 || s.indexOf('async getPageDict(') < 0) throw Error('pdfjs-dist changed: look at getPageDict');
  return { contents: s.slice(0, at) + 'if (Array.isArray(kids) && kids.length === count && kids.every(k => k instanceof Ref)) { nodesToVisit.push(kids[pageIndex - currentPageIndex]); currentPageIndex = pageIndex; continue; }\n      ' + s.slice(at), loader: 'js' };
}) };
await build({ ...lib, plugins: [flat], entryPoints: [path('node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs')], outfile: toPath('assets/reader.work.js'), format: 'iife', define: { 'import.meta.url': 'self.location.href' }, external: ['node:*', 'fs', 'path', 'url'] });
await build({ ...lib, entryPoints: [path('src/reader.js')], outfile: toPath('assets/reader.js'), format: 'esm', define: { WORK: JSON.stringify('./reader.work.js?v=' + ver('assets/reader.work.js')) }, loader: { '.svg': 'text', '.txt': 'text' }, external: ['node:*', 'fs', 'path', 'url'] });
await build({ define: { READER: JSON.stringify('./reader.js?v=' + ver('assets/reader.js')) }, external: ['./reader.js*'], entryPoints: [path('src/main.js')], outfile: toPath('assets/app.js'), bundle: true, minify: true, format: 'esm', target: ['es2021', 'safari15'], charset: 'utf8', legalComments: 'none', loader: { '.svg': 'text', '.txt': 'text' } });
await build({ entryPoints: [path('src/early.js')], outfile: toPath('assets/early.js'), minify: true, target: ['es2021', 'safari15'], legalComments: 'none' });      // before the first paint
await build({ stdin: { contents: ['style', 'tableau', 'looks'].map(f => readFileSync(at(`src/${f}.css`), 'utf8')).join('\n'), loader: 'css' }, outfile: toPath('assets/style.css'), minify: true, target: ['safari15'] });

/* a new name for every version, so phones never mix an old file with a new one */
const tag = f => createHash('sha256').update(readFileSync(to(f))).digest('hex').slice(0, 8);
/* what this page may load, and from where: code only from here, data only from our database. Whatever somebody manages to
   smuggle into it stays a text, and nothing it knows can be sent anywhere else. Outside pages only where lessons are played */
const conf = readFileSync(at('config.js'), 'utf8'), base = /url: '(https:\/\/[^/']+)/.exec(conf)[1], stage = /stage: '(https:\/\/[^/']+)/.exec(conf)[1];
const CSP = ["default-src 'none'", "script-src 'self'", "style-src 'self'", "font-src 'self'", `img-src 'self' data: blob: ${base}`, `media-src 'self' blob: ${base}`, `connect-src 'self' ${base}`,
  `frame-src ${stage} https://www.youtube-nocookie.com https://drive.google.com`, "manifest-src 'self'", "worker-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'none'"].join('; ');
const named = f => `${f}?v=${tag(f)}`;
let page = readFileSync(at('src/index.html'), 'utf8').replace('{{csp}}', CSP).replace(/\{\{([^}]+)\}\}/g, (_, f) => named(f));
if (TRY) {                                                              // the copy to try says so, and leads back
  page = page.replace(/<link rel="manifest"[^>]*>\n/, '').replace('<title>GN+‎</title>', '<title>GN+‎ تجربة</title>')
    .replace('<body>\n', '<body>\n<aside class="demo trial" aria-label="نسخة تجربة"><span>دي نسخة التجربة للتحسين الجديد، على نفس حسابك وبياناتك.</span><a href="../">ارجع للمنصة</a></aside>\n');
  writeFileSync(to('index.html'), page);
  cpSync(at('src/designs'), to('designs'), { recursive: true }); cpSync(at('src/logo.svg'), to('designs/logo.svg'));   // design studies to look at
  console.log('preview', (readFileSync(to('assets/app.js')).length / 1024).toFixed(0), 'KB');
  process.exit(0);
}
writeFileSync(at('index.html'), page);
writeFileSync(at('assets/qr.svg'), await QR.toString(SITE + '#app', { type: 'svg', errorCorrectionLevel: 'M', margin: 2, color: { dark: '#0F2350', light: '#ffffff' } }));

/* what the app keeps on the phone: everything the first page needs */
const shell = ['assets/app.js', 'assets/early.js', 'assets/style.css', 'config.js'], still = ['el-messiri-arabic', 'el-messiri-latin', 'readex-pro-arabic', 'readex-pro-latin'].map(f => `assets/fonts/${f}.woff2`).concat('assets/icon.svg', 'assets/icon-192.png');
const sw = readFileSync(at('src/sw.js'), 'utf8'), all = createHash('sha256').update(sw + page); for (const f of [...shell, ...still]) all.update(readFileSync(at(f)));
writeFileSync(at('sw.js'), sw.replace('{{version}}', all.digest('hex').slice(0, 10)).replace('{{files}}', JSON.stringify([...shell.map(named), ...still])).replace('{{mark}}', named('assets/app.js')));
console.log('app', (readFileSync(at('assets/app.js')).length / 1024).toFixed(0), 'KB, style', (readFileSync(at('assets/style.css')).length / 1024).toFixed(0), 'KB');
