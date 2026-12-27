/* node tools/course.mjs dump.json   reads a course as it came out of the database and names what is wrong in it.
   The file is what the query in COURSE.md gives, also with the text of the connector around it. */
import { readFileSync } from 'node:fs';
let raw = readFileSync(process.argv[2], 'utf8'); try { const o = JSON.parse(raw); if (typeof o.result === 'string') raw = o.result; else if (Array.isArray(o)) raw = JSON.stringify(o); } catch {}
const rows = JSON.parse(raw.slice(raw.indexOf('[{'), raw.lastIndexOf('}]') + 2)), bad = [], say = (p, t) => bad.push(`${p}: ${t}`), AR = /[\u0600-\u06ff]/;
const ask = (p, l) => l.forEach(([q, o, w], i) => { const at = `${p} question ${i + 1}`; if (!q || !Array.isArray(o) || o.length < 2) say(at, 'is not a question'); else if (new Set(o.map(x => x.trim())).size < o.length) say(at, 'has an answer twice: ' + o); if (!w || !AR.test(w)) say(at, 'has no Arabic with it'); });
const seen = new Map(); let words = 0, asked = 0;
for (const { path, data: d } of rows) {
  const b = d.body;
  if (d.k === 'words') for (const [w, a, x, y] of b) { words++; const core = w.replace(/^(de|het|der|die|das|zich|sich) /i, '').split(/[ /,(]/)[0].toLowerCase(); if (!AR.test(a) || !AR.test(y)) say(path, w + ': no Arabic'); if (!x.toLowerCase().includes(core.slice(0, 2))) say(path, `"${w}" does not stand in "${x}"`); if (seen.has(w)) say(path, `"${w}" was already in ${seen.get(w)}`); seen.set(w, path); }
  if (d.k === 'grammar') for (const g of b) { if (!g.say?.length || !g.ex?.length || g.do?.length < 3) say(path, g.t + ': not complete'); if (g.table && new Set(g.table.map(r => r.length)).size > 1) say(path, g.t + ': rows of the table differ'); ask(path + ' ' + g.t, g.do || []); asked += g.do.length; }
  if (d.k === 'talk') { if (b.who.length !== 2) say(path, 'two speakers'); for (const [w, t, a] of b.lines) if (![0, 1].includes(w) || !t || !AR.test(a)) say(path, 'line ' + t); for (const [a, t] of b.say) if (!AR.test(a) || AR.test(t)) say(path, 'to say: ' + t); }
  if (d.k === 'read') { for (const [t, a] of b.text) if (AR.test(t) || !AR.test(a)) say(path, t); ask(path, b.ask); asked += b.ask.length; }
  if (d.k === 'test') { ask(path, b); asked += b.length; }
}
console.log(`${rows.length} lessons, ${words} words, ${asked} questions`); console.log(bad.length ? bad.join('\n') : 'nothing wrong'); process.exitCode = bad.length ? 1 : 0;
