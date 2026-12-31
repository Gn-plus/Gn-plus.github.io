/* A word a day, and ten questions about the words of one's own level. The lists are in words.txt.
   What somebody knows already stays on this phone: a word that went well comes back later, one that went wrong comes back soon. */
import { h, mount, draw, button, icon, pick, iso, dayFrom, meter } from './ui.js';
import { num } from './agenda.js';
import { B, house } from './tableau.js';
import { speak, canSpeak } from './street.js';
import { isNight } from './theme.js';
import { LANG, corners } from './shared.js';
import TEXT from './words.txt';
import { talker } from './spreek.js';

const TAG = { nl: 'nl-NL', de: 'de-DE' }, LEVEL = { A0: 'A1', A1: 'A1', A2: 'A2', B1: 'B1', B2: 'B1', C1: 'B1', C2: 'B1' }, ART = { nl: ['de', 'het'], de: ['der', 'die', 'das'] };
/* { nl: { A1: [word, …] }, … }; a word: { id, w: as it is said, bare: without its article, art, ar, s: sentence, sar, kind: n | v | o } */
export function parse(text) {
  const out = {}; let list, lang;
  for (const line of text.split('\n')) {
    const head = /^\[(\w\w) (\w\d)\]/.exec(line); if (head) { lang = head[1]; list = (out[lang] ||= {})[head[2]] = []; continue; }
    if (!list || !line.trim() || line[0] === '#') continue;
    const [w, ar, s, sar] = line.split('|'), art = ART[lang].find(a => w.startsWith(a + ' ')) || '', bare = art ? w.slice(art.length + 1) : w;
    list.push({ id: lang + ':' + w, w, bare, art, ar, s, sar, lang, kind: art ? 'n' : /^ي/.test(ar) ? 'v' : 'o' });
  }
  return out;
}
export const ALL = parse(TEXT), has = lang => !!ALL[lang];
export const poolOf = (lang, level) => ALL[lang]?.[LEVEL[level] || 'A1'] || [];
/* the same word for everybody of that level on that day */
export const wordOf = (pool, day) => pool[num(day) % pool.length];

/* ---- what is known: { id: [times right in a row, the day it comes back] } ---- */
const GAP = [0, 1, 3, 7, 15, 30], key = who => 'gn:w:' + who;
const memory = who => { try { return JSON.parse(localStorage.getItem(key(who))) || {}; } catch { return {}; } };
function remember(who, id, right) { const m = memory(who), n = right ? Math.min(GAP.length - 1, (m[id]?.[0] || 0) + 1) : 0; m[id] = [n, dayFrom(GAP[n])]; try { localStorage.setItem(key(who), JSON.stringify(m)); } catch {} }
export const known = (who, pool) => { const m = memory(who); return pool.filter(w => m[w.id]?.[0] >= 2).length; };

/* ---- ten questions ---- */
const mix = (list, rnd = Math.random) => { const l = [...list]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
const gapIn = w => new RegExp(`(^|[^\\p{L}])(${w.bare})(?![\\p{L}])`, 'u').exec(w.s);
/* { type, w, ask, options, right }: options are texts, right is one of them */
export function questions(pool, seen = {}, { ear = false, n = 10, rnd = Math.random, today = iso() } = {}) {
  const turn = w => { const s = seen[w.id]; return !s ? 1 : s[0] === 0 ? 0 : s[1] <= today ? .5 : 2; };                 // wrong last time first, then what is due, then new ones
  const take = mix(pool, rnd).sort((a, b) => turn(a) - turn(b)).slice(0, n), arts = ART[pool[0].lang];
  const others = (w, f) => { const same = mix(pool.filter(x => x.id !== w.id && x.kind === w.kind), rnd), rest = mix(pool.filter(x => x.id !== w.id && x.kind !== w.kind), rnd), out = []; for (const x of [...same, ...rest]) { const t = f(x); if (t !== f(w) && !out.includes(t)) out.push(t); if (out.length === 3) break; } return out; };
  return mix(take, rnd).map((w, i) => {
    const types = ['mean', 'word', gapIn(w) && 'gap', w.art && w.bare !== 'gegevens' && 'art', ear && 'ear'].filter(Boolean), type = types[(i + Math.floor(rnd() * 2)) % types.length];
    if (type === 'mean') return { type, w, right: w.ar, options: mix([w.ar, ...others(w, x => x.ar)], rnd) };
    if (type === 'art') return { type, w, right: w.art, options: arts };
    const f = type === 'gap' ? x => x.bare : x => x.w; return { type, w, right: f(w), options: mix([f(w), ...others(w, f)], rnd) };
  });
}
const ASK = { mean: 'معناها إيه؟', word: { nl: 'يعني إيه بالهولندي؟', de: 'يعني إيه بالألماني؟' }, gap: 'كمّل الجملة', art: { nl: 'de ولا het؟', de: 'der ولا die ولا das؟' }, ear: 'اسمع واختار' };

const voice = (w, text = w.w, cls = '') => canSpeak && h('button.say', { type: 'button', cls, 'aria-label': `اسمع ${text}`, onclick: e => { e.stopPropagation(); speak([[text, TAG[w.lang]]]); } }, icon('sound'));
const said = (w, text) => h('span', { lang: w.lang, dir: 'ltr' }, text);
/* a noun shows its article in a colour of its own */
export const title = w => h('span.wd', { lang: w.lang, dir: 'ltr' }, w.art && [h('i', { cls: 'art-' + w.art }, w.art), ' '], w.bare);

/* the word of today: the meaning stays hidden until somebody wants it */
export function wordCard(w, more) {
  const back = h('div.wd-back', { hidden: true }, h('p.wd-ar', null, w.ar), h('p.wd-s', null, voice(w, w.s, 'sm'), said(w, w.s)), h('p.under', null, w.sar)), show = button('sm', 'المعنى إيه؟', () => { back.hidden = false; show.remove(); });
  return h('div.wdcard', null, corners(), h('div.wd-top', null, voice(w), h('div.grow', null, h('p.wd-t', null, title(w)))), back, h('div.row', null, show, more));
}
const rowOf = w => h('li.wdrow', null, voice(w, w.w, 'sm'), h('details.grow', null, h('summary', null, title(w), h('small', null, w.ar)), h('p.wd-s', null, voice(w, w.s, 'sm'), said(w, w.s)), h('p.under', null, w.sar)));

/* who: whose memory · langs(): the languages somebody learns, [{ lang, level }] · practised(minutes): the day counts */
export function trainer({ who, langs, redraw, practised }) {
  const KEY = 'gn:wl'; let on = 0, run = null; try { on = localStorage.getItem(KEY) || 0; } catch {}
  const now = () => langs().find(x => x.lang === on) || langs()[0], pool = () => poolOf(now().lang, now().level);
  const talk = talker({ who, pool: () => pool(), lang: () => now().lang, practised, redraw });
  const ear = () => canSpeak && speechSynthesis.getVoices().some(v => v.lang.replace('_', '-').toLowerCase().startsWith(now().lang));

  function page() {
    if (run) return quiz();
    if (talk.on) return talk.page();
    const p = pool(), k = known(who, p), today = iso(), past = Array.from({ length: 6 }, (_, i) => wordOf(p, dayFrom(-1 - i)));
    return [h('div.head', null, h('h1', null, 'الكلمات'), langs().length > 1 && pick('', langs().map(l => [l.lang, LANG[l.lang]]), now().lang, l => { on = l; try { localStorage.setItem(KEY, l); } catch {} redraw(); })),
      h('div.duo.words', null,
        h('div', null, h('section', null, h('h2', null, 'كلمة اليوم'), wordCard(wordOf(p, today))),
          h('section.panel.test', null, h('div.head', null, h('h2', null, 'اختبر نفسك'), h('span.much', null, `حافظ ${k} من ${p.length}`)), meter(k, p.length, 'الكلمات اللي حفظتها'), h('p', null, '10 أسئلة على كلمات مستواك. اللي تغلط فيها بترجعلك لحد ما تحفظها.'), button('pri wide', 'ابدأ 10 أسئلة', () => { run = { list: questions(p, memory(who), { ear: ear() }), i: 0, good: 0, wrong: [], at: Date.now() }; redraw(); scrollTo(0, 0); })), talk.card()),
        h('section', null, h('h2', null, 'كلمات الأيام اللي فاتت'), h('ul.list', null, past.map(rowOf)), h('details.allwords', null, h('summary', null, `كل كلمات ${LANG[now().lang]} ${LEVEL[now().level] || 'A1'}`, h('small', null, p.length)), h('ul.list', null, p.map(rowOf)))))];
  }
  /* the windows of this house are the ten questions */
  const tower = good => draw(`<svg class="tableau straatje toren${isNight() ? ' nacht' : ''}" viewBox="-3 ${B - 286} 158 290" aria-hidden="true"><g class="huis">${house(2, 148, 186, 'step', 'a', 4, 2, { n: good })}</g></svg>`);
  function quiz() {
    const { list, i, good } = run, stop = () => { run = null; redraw(); };
    if (i >= list.length) {
      const all = good === list.length; if (!run.told) { run.told = true; practised?.(Math.max(1, Math.min(10, Math.round((Date.now() - run.at) / 6e4)))); }
      return [h('div.quizend', null, h('div.house', { cls: 'done' }, tower(good)), h('div.grow', null, h('h1', null, `${good} من ${list.length}`), h('p.lead', null, all ? 'كل الشبابيك منوّرة. ممتاز!' : good >= list.length * .7 ? 'شغل حلو. كمّل واللي ناقص هينوّر.' : 'الكلمات دي هترجعلك تاني لحد ما تثبت.'),
        h('div.row', null, button('pri', [icon('again'), '10 أسئلة تاني'], () => { run = { list: questions(pool(), memory(who), { ear: ear() }), i: 0, good: 0, wrong: [], at: Date.now() }; redraw(); scrollTo(0, 0); }), button('', 'خلصت', stop)))),
        run.wrong.length > 0 && h('section', null, h('h2', null, 'راجع دول'), h('ul.list', null, run.wrong.map(rowOf)))];
    }
    const q = list[i], w = q.w, foreign = q.type !== 'mean', tell = h('div.after', { role: 'status' }), gap = q.type === 'gap' && gapIn(w), hole = h('b.holed', null, '\u2007\u2007\u2007\u2007\u2007');
    const face = q.type === 'mean' ? [voice(w), h('p.wd-t', null, title(w))] : q.type === 'word' ? h('p.wd-t.ar', null, w.ar) : q.type === 'art' ? [h('p.wd-t', { lang: w.lang, dir: 'ltr' }, w.bare), h('p.under', null, w.ar)]
      : q.type === 'ear' ? voice(w, w.w, 'huge') : [h('p.wd-g', { lang: w.lang, dir: 'ltr' }, w.s.slice(0, gap.index + gap[1].length), hole, w.s.slice(gap.index + gap[0].length)), h('p.under', null, w.sar)];
    const all = q.options.map(o => h('button.opt', { type: 'button', lang: foreign ? w.lang : null, dir: foreign ? 'ltr' : null, onclick: () => answer(o) }, o));
    function answer(o, again) {                                          // again: the page was drawn anew, the answer was given already
      const right = o === q.right; run.said = o; all.forEach((b, k) => { b.disabled = true; if (q.options[k] === q.right) b.classList.add('good'); else if (q.options[k] === o) b.classList.add('bad'); });
      if (!again) { remember(who, w.id, right); if (right) run.good++; else run.wrong.push(w); } if (gap) { hole.textContent = q.right; hole.className = 'holed full'; }
      const next = button('pri wide', i + 1 < list.length ? 'اللي بعده' : 'النتيجة', () => { run.i++; run.said = null; redraw(); scrollTo(0, 0); });
      mount(tell, h('p', { cls: right ? 'yes' : 'nope' }, icon(right ? 'check' : 'x'), h('span', null, right ? 'صح. ' : 'الإجابة: ', title(w), ' = ', w.ar)), next); mount(box, tower(run.good)); if (!again) { if (right || q.type === 'ear') speak([[w.w, TAG[w.lang]]]); next.focus({ preventScroll: true }); }
    }
    const box = h('div.house', null, tower(good)); if (run.said != null) answer(run.said, true); else if (q.type === 'ear') setTimeout(() => box.isConnected && !all[0].disabled && speak([[w.w, TAG[w.lang]]]), 350);
    return [h('div.quizbar', null, h('button.icon', { type: 'button', 'aria-label': 'اقفل الاختبار', onclick: stop }, icon('x')), meter(i, list.length, `سؤال ${i + 1} من ${list.length}`), h('span.much', null, `${i + 1} من ${list.length}`)),
      h('div.quiz', null, h('div.q', null, h('h1', null, typeof ASK[q.type] === 'string' ? ASK[q.type] : ASK[q.type][w.lang]), h('div.face', null, face), h('div.opts', { cls: q.type === 'art' ? 'few' : '' }, all), tell), box)];
  }
  return { page, get busy() { return !!run || talk.on; }, today: () => wordOf(pool(), iso()), stop: () => { run = null; talk.stop(); }, speak: () => { run = null; talk.begin(true); } };
}
