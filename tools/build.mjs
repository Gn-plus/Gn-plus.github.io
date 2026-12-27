#!/usr/bin/env node
/* npm install && npm run build
   src/ -> assets/ and index.html. Commit the result: GitHub Pages serves it as it is. */
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import QR from 'qrcode';

/* where the platform lives: the code for the camera carries this address. What else changes after a move is in CLAUDE.md */
const SITE = 'https://gn-plus.github.io/';

const at = p => new URL('../' + p, import.meta.url), path = p => at(p).pathname;
mkdirSync(at('assets/fonts'), { recursive: true });
for (const f of ['el-messiri', 'readex-pro']) for (const s of ['arabic', 'latin'])
  copyFileSync(at(`node_modules/@fontsource-variable/${f}/files/${f}-${s}-wght-normal.woff2`), at(`assets/fonts/${f}-${s}.woff2`));

await build({ entryPoints: [path('src/main.js')], outfile: path('assets/app.js'), bundle: true, minify: true, format: 'esm', target: ['es2021', 'safari15'], charset: 'utf8', legalComments: 'none', loader: { '.svg': 'text', '.txt': 'text' } });
await build({ entryPoints: [path('src/early.js')], outfile: path('assets/early.js'), minify: true, target: ['es2021', 'safari15'], legalComments: 'none' });      // before the first paint
await build({ stdin: { contents: ['style', 'tableau'].map(f => readFileSync(at(`src/${f}.css`), 'utf8')).join('\n'), loader: 'css' }, outfile: path('assets/style.css'), minify: true, target: ['safari15'] });

/* a new name for every version, so phones never mix an old file with a new one */
const tag = f => createHash('sha256').update(readFileSync(at(f))).digest('hex').slice(0, 8);
/* what this page may load, and from where: code only from here, data only from our database. Whatever somebody manages to
   smuggle into it stays a text, and nothing it knows can be sent anywhere else. Outside pages only where lessons are played */
const conf = readFileSync(at('config.js'), 'utf8'), base = /url: '(https:\/\/[^/']+)/.exec(conf)[1], stage = /stage: '(https:\/\/[^/']+)/.exec(conf)[1];
const CSP = ["default-src 'none'", "script-src 'self'", "style-src 'self'", "font-src 'self'", `img-src 'self' data: blob: ${base}`, `media-src 'self' blob: ${base}`, `connect-src 'self' ${base}`,
  `frame-src ${stage} https://www.youtube-nocookie.com https://drive.google.com`, "manifest-src 'self'", "worker-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'none'"].join('; ');
const named = f => `${f}?v=${tag(f)}`, page = readFileSync(at('src/index.html'), 'utf8').replace('{{csp}}', CSP).replace(/\{\{([^}]+)\}\}/g, (_, f) => named(f));
writeFileSync(at('index.html'), page);
writeFileSync(at('assets/qr.svg'), await QR.toString(SITE + '#app', { type: 'svg', errorCorrectionLevel: 'M', margin: 2, color: { dark: '#0F2350', light: '#ffffff' } }));

/* what the app keeps on the phone: everything the first page needs */
const shell = ['assets/app.js', 'assets/early.js', 'assets/style.css', 'config.js'], still = ['el-messiri-arabic', 'el-messiri-latin', 'readex-pro-arabic', 'readex-pro-latin'].map(f => `assets/fonts/${f}.woff2`).concat('assets/icon.svg', 'assets/icon-192.png');
const sw = readFileSync(at('src/sw.js'), 'utf8'), all = createHash('sha256').update(sw + page); for (const f of [...shell, ...still]) all.update(readFileSync(at(f)));
writeFileSync(at('sw.js'), sw.replace('{{version}}', all.digest('hex').slice(0, 10)).replace('{{files}}', JSON.stringify([...shell.map(named), ...still])).replace('{{mark}}', named('assets/app.js')));
console.log('app', (readFileSync(at('assets/app.js')).length / 1024).toFixed(0), 'KB, style', (readFileSync(at('assets/style.css')).length / 1024).toFixed(0), 'KB');
