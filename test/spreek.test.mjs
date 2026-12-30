/* node test/spreek.test.mjs   Speaking: how much of a sentence came across, and which sentences come back. */
import { build } from 'esbuild';
import { rmSync, readFileSync } from 'node:fs';

globalThis.window = globalThis; globalThis.matchMedia = () => ({ matches: false, addEventListener() {} }); globalThis.document = { documentElement: { dataset: {} }, createElement: () => ({ content: {} }) }; globalThis.localStorage = { getItem: () => null, setItem() {} };
const out = new URL('./.spreek.mjs', import.meta.url).pathname;
await build({ stdin: { contents: "export * from './src/spreek.js'; export { ALL } from './src/words.js';", resolveDir: new URL('..', import.meta.url).pathname }, outfile: out, bundle: true, format: 'esm', loader: { '.svg': 'text', '.txt': 'text' }, logLevel: 'error' });
const { bits, match, bestOf, round, ALL, TALK, lines } = await import(out); rmSync(out);
let n = 0, bad = 0; const check = (what, ok, more = '') => { n++; if (!ok) { bad++; console.log('FAIL', what, more); } };

const all = Object.values(ALL).flatMap(l => Object.values(l)).flat();
check('every sentence has words', all.every(w => bits(w.s, w.lang).length > 1));
check('every sentence said as written is all right', all.every(w => match(w.s, w.s, w.lang).pct === 1));
check('said in small letters without marks, too', all.every(w => match(w.s, w.s.toLowerCase().replace(/[.,?!]/g, ''), w.lang).pct === 1));
/* the page colours the sentence piece by piece: the pieces have to add up to the whole */
check('pieces add up', all.every(w => w.s.split(/\s+/).reduce((s, p) => s + bits(p, w.lang).length, 0) === bits(w.s, w.lang).length), all.filter(w => w.s.split(/\s+/).reduce((s, p) => s + bits(p, w.lang).length, 0) !== bits(w.s, w.lang).length).map(w => w.s).join(' | '));
let m = match('De trein komt over vijf minuten.', 'de trein komt over minuten');
check('a word left out is red, the rest green', m.hit.join() === 'true,true,true,true,false,true' && Math.abs(m.pct - 5 / 6) < 1e-9, JSON.stringify(m));
check('a number written as digits counts', match('De trein komt over vijf minuten.', 'De trein komt over 5 minuten').pct === 1);
check('één is een', match('Ik heb één broer.', 'ik heb een broer').pct === 1);
check('a letter off in a long word is still that word', match('Kunt u dat herhalen?', 'kunt u dat herhaalen').pct === 1);
check('but a short word has to be right', match('Ik heb morgen les.', 'ik heb morgen los').pct === .75);
check('nothing heard is nothing', match('Mijn naam is Sara.', '').pct === 0 && bestOf('Mijn naam is Sara.', [], 'nl').pct === 0);
check('the words in the wrong order count once', match('Mijn naam is Sara.', 'Sara is naam mijn').pct <= .5);
check('a whole other sentence is not right', match('Mijn naam is Sara.', 'het weer is vandaag erg mooi in amsterdam en rotterdam').pct < .3);
check('a word or two more is no fault', match('Mijn naam is Sara.', 'eh mijn naam is Sara').pct === 1);
check('the best of what was heard', bestOf('Wat is uw nummer?', ['wat is jouw nummer', 'wat is uw nummer'], 'nl').pct === 1);
check('German numbers too', match('Ich habe zwei Brüder.', 'ich habe 2 brüder', 'de').pct === 1);
/* the conversations */
const raw = readFileSync(new URL('../src/spreken.txt', import.meta.url), 'utf8').split('\n').filter(l => /^[kj]\|/.test(l));
check('calls and interviews are there', TALK.filter(c => c.kind === 'cc').length >= 6 && TALK.filter(c => c.kind === 'job').length >= 2, TALK.map(c => c.id).join());
check('every turn became a turn', TALK.reduce((s, c) => s + c.turns.length, 0) === raw.length);
check('every turn has its words and its Arabic', TALK.every(c => c.t && c.ar && c.me && c.turns.every(t => t.s && /[\u0621-\u064a]/.test(t.sar) && !/[\u0621-\u064a]/.test(t.s))));
check('no two conversations with one name', new Set(TALK.map(c => c.id)).size === TALK.length);
const mine = TALK.flatMap(lines);
check('every conversation has three lines to say or more, each after the other side', TALK.every(c => lines(c).length >= 3 && lines(c).every(x => x.before.length)));
check('own lines said as written are all right', mine.every(x => match(x.s, x.s).pct === 1));
check('own lines: pieces add up', mine.every(x => x.s.split(/\s+/).reduce((s, p) => s + bits(p).length, 0) === bits(x.s).length), mine.filter(x => x.s.split(/\s+/).reduce((s, p) => s + bits(p).length, 0) !== bits(x.s).length).map(x => x.s).join(' | '));
check('no digits in own lines', mine.every(x => !/\d/.test(x.s)));
check('a number above twenty, heard as digits', match('Ik ben vierentwintig jaar.', 'ik ben 24 jaar').pct === 1 && match('Wacht dertig seconden.', 'wacht 30 seconden').pct === 1);
check('fifty percent, heard as 50%', match('Ik geef vijftig procent korting.', 'ik geef 50% korting').pct === 1);
check('a word heard in two', match('Mag ik uw klantnummer?', 'mag ik uw klant nummer').pct === 1);
check('e-mail is email', match('per e-mail', 'per email').pct === 1 && match('per e-mail', 'per e-mail').pct === 1);
check('one is twenty-one', match('Ik ben tweeëntwintig.', 'ik ben 22').pct === 1);
/* a round: five different sentences; never said first, then what went badly */
const pool = ALL.nl.A1, seen = Object.fromEntries(pool.slice(5).map(w => [w.id, [1, '2099-01-01']]));
for (let k = 0; k < 50; k++) { const r = round(pool); check('five different sentences', r.length === 5 && new Set(r.map(w => w.id)).size === 5); }
check('what was never said comes first', round(pool, seen).every(w => pool.slice(0, 5).includes(w)));
const low = { ...seen, [pool[9].id]: [.2, '2026-01-01'] }, only = Object.fromEntries(pool.map(w => [w.id, [1, '2099-01-01']])); only[pool[9].id] = [.2, '2026-01-01'];
check('what went badly comes before what went well', round(pool, only).some(w => w.id === pool[9].id));
console.log(`${n - bad} of ${n} speaking checks passed`); if (bad) process.exit(1);
