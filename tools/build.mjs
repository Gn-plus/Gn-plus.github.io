#!/usr/bin/env node
/* npm install && node tools/build.mjs
   src/ -> assets/ and the three pages. Commit the result: GitHub Pages serves it as is. */
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';

const at = p => new URL('../' + p, import.meta.url);
const text = p => readFileSync(at(p), 'utf8');
const site = JSON.parse(text('site.json'));          // { rulesVersion, codeHash }

const rules = text('src/firestore.rules.tpl')
  .replace('__CODE_HASH__', site.codeHash).replace('__RULES_VERSION__', site.rulesVersion);
writeFileSync(at('firestore.rules'), rules);

mkdirSync(at('assets/fonts'), { recursive: true });
for (const [pkg, f] of [
  ['@fontsource-variable/alexandria', 'alexandria-arabic-wght-normal'],
  ['@fontsource-variable/alexandria', 'alexandria-latin-wght-normal'],
  ['@fontsource/ibm-plex-sans-arabic', 'ibm-plex-sans-arabic-arabic-400-normal'],
  ['@fontsource/ibm-plex-sans-arabic', 'ibm-plex-sans-arabic-arabic-600-normal'],
  ['@fontsource/ibm-plex-sans-arabic', 'ibm-plex-sans-arabic-latin-400-normal'],
  ['@fontsource/ibm-plex-sans-arabic', 'ibm-plex-sans-arabic-latin-600-normal'],
]) copyFileSync(at(`node_modules/${pkg}/files/${f}.woff2`), at(`assets/fonts/${f}.woff2`));

await build({
  entryPoints: ['portal', 'admin', 'setup'].map(n => at(`src/${n}.js`).pathname),
  outdir: at('assets').pathname, bundle: true, minify: true, format: 'esm', target: ['es2021', 'safari15'],
  charset: 'utf8', legalComments: 'none',
  define: { __RULES_TEXT__: JSON.stringify(rules) },
  plugins: [{
    name: 'version',
    setup(b) {
      b.onLoad({ filter: /src\/backend\.js$/ }, a => ({
        contents: readFileSync(a.path, 'utf8').replace('__RULES_VERSION__', site.rulesVersion), loader: 'js',
      }));
    },
  }],
});
await build({ entryPoints: [at('src/style.css').pathname], outfile: at('assets/style.css').pathname, minify: true });

const tag = f => createHash('sha256').update(readFileSync(at(f))).digest('hex').slice(0, 8);
for (const [src, out, js, up] of [
  ['portal', 'index.html', 'portal', ''], ['admin', 'admin/index.html', 'admin', '../'], ['setup', 'setup/index.html', 'setup', '../'],
]) {
  if (out.includes('/')) mkdirSync(at(out.split('/')[0]), { recursive: true });
  writeFileSync(at(out), text(`src/pages/${src}.html`)
    .replaceAll('{{up}}', up).replaceAll('{{css}}', `${up}assets/style.css?v=${tag('assets/style.css')}`)
    .replaceAll('{{js}}', `${up}assets/${js}.js?v=${tag(`assets/${js}.js`)}`)
    .replaceAll('{{config}}', `${up}config.js?v=${tag('config.js')}`));
}
for (const f of ['portal', 'admin', 'setup']) console.log(f, (readFileSync(at(`assets/${f}.js`)).length / 1024).toFixed(0) + ' KB');
