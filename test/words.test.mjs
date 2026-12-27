/* node test/words.test.mjs   The lists of words, and the questions that are made out of them. */
import { build } from 'esbuild';
import { readFileSync, rmSync } from 'node:fs';

/* words.js draws and speaks as well: give it as much of a page as it asks for while it loads */
globalThis.window = globalThis; globalThis.matchMedia = () => ({ matches: false, addEventListener() {} }); globalThis.document = { documentElement: { dataset: {} }, createElement: () => ({ content: {} }) }; globalThis.localStorage = { getItem: () => null, setItem() {} };
const out = new URL('./.words.mjs', import.meta.url).pathname;
await build({ entryPoints: [new URL('../src/words.js', import.meta.url).pathname], outfile: out, bundle: true, format: 'esm', loader: { '.svg': 'text', '.txt': 'text' }, logLevel: 'error' });
const { parse, questions, wordOf, poolOf, ALL } = await import(out); rmSync(out);
let n = 0, bad = 0; const check = (what, ok, more = '') => { n++; if (!ok) { bad++; console.log('FAIL', what, more); } };

const all = Object.values(ALL).flatMap(l => Object.values(l)).flat(), lines = readFileSync(new URL('../src/words.txt', import.meta.url), 'utf8').split('\n').filter(l => l.trim() && !/^[#[]/.test(l));
check('every line became a word', all.length === lines.length, `${all.length} of ${lines.length}`);
check('no word twice', new Set(all.map(w => w.id)).size === all.length);
check('four parts, none of them empty', all.every(w => w.w && w.ar && w.s && w.sar), all.filter(w => !(w.w && w.ar && w.s && w.sar)).map(w => w.w).join());
check('every word stands in its sentence', all.every(w => new RegExp(`(^|[^\\p{L}])${w.bare}(?![\\p{L}])`, 'u').test(w.s)), all.filter(w => !w.s.includes(w.bare)).map(w => w.w).join());
check('nouns carry their article', all.filter(w => w.art).length > 100 && all.every(w => !/^(de|het|der|die|das) /.test(w.bare)));
check('the Arabic is Arabic, the rest is not', all.every(w => /[\u0621-\u064a]/.test(w.ar + w.sar) && !/[\u0621-\u064a]/.test(w.w + w.s)));
for (const [lang, levels] of Object.entries(ALL)) for (const [level, pool] of Object.entries(levels)) {
  check(`${lang} ${level}: one meaning is not two words`, new Set(pool.map(w => w.ar)).size === pool.length, pool.map(w => w.ar).filter((x, i, l) => l.indexOf(x) !== i).join());
  for (let k = 0; k < 60; k++) {
    const q = questions(pool, {}, { ear: k % 2 === 0 });
    check(`${lang} ${level}: ten questions about ten words`, q.length === 10 && new Set(q.map(x => x.w.id)).size === 10);
    check(`${lang} ${level}: the answer is there, once`, q.every(x => x.options.filter(o => o === x.right).length === 1 && new Set(x.options).size === x.options.length), JSON.stringify(q.find(x => x.options.filter(o => o === x.right).length !== 1)));
    check(`${lang} ${level}: enough to choose from`, q.every(x => x.type === 'art' ? x.options.length === (lang === 'nl' ? 2 : 3) : x.options.length === 4));
    check(`${lang} ${level}: the gap is not filled in already`, q.filter(x => x.type === 'gap').every(x => x.w.s.split(x.right).length === 2), JSON.stringify(q.filter(x => x.type === 'gap' && x.w.s.split(x.right).length !== 2).map(x => x.w.s)));
  }
}
/* where the right answer stands may not give it away */
const at = [0, 0, 0, 0]; for (let k = 0; k < 400; k++) for (const x of questions(ALL.nl.A1)) if (x.options.length === 4) at[x.options.indexOf(x.right)]++; const sum = at.reduce((a, b) => a + b); check('the right answer stands anywhere', at.every(v => v / sum > .2 && v / sum < .3), at.join());
/* what went wrong comes back first, what is known waits */
const pool = ALL.nl.A2, seen = Object.fromEntries(pool.map((w, i) => [w.id, i < 4 ? [0, '2026-01-01'] : [3, '2099-01-01']])), again = questions(pool, seen, { today: '2026-12-27' }); check('wrong ones come back first', pool.slice(0, 4).every(w => again.some(q => q.w.id === w.id)));
check('the same word for everybody on a day, another one tomorrow', wordOf(pool, '2026-12-27').id === wordOf(pool, '2026-12-27').id && wordOf(pool, '2026-12-27').id !== wordOf(pool, '2026-12-28').id);
check('every level has a list', ['A0', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2', '', undefined].every(l => poolOf('nl', l).length > 30 && poolOf('de', l).length > 15) && poolOf('en', 'A1').length === 0);
console.log(`${n - bad} of ${n} word checks passed`); process.exit(bad ? 1 : 0);
