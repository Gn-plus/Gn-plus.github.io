/* Speaking ("اتكلم" on the page of words). Three ways in:
   - five sentences of one's own level (words.txt);
   - a call to a call centre, where the phone is the customer and the student answers (spreken.txt, cc);
   - a job interview, where the phone asks and the student answers (spreken.txt, job).
   Hear it, say it, and see which words came across. The phone's own speech recognition listens (Chrome sends the voice to
   Google for that, Safari to Apple); nothing of it reaches our database. What went how stays on this phone, so a sentence
   that went badly comes back sooner. With "من غير ما تبص" the sentence stays hidden until it has been said. */
import { h, mount, button, icon, iso, meter } from './ui.js';
import { speak, canSpeak, houses } from './street.js';
import TALKS from './spreken.txt';

const TAG = { nl: 'nl-NL', de: 'de-DE' };
export const Ear = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
export const canHear = !!Ear;

/* ---- the conversations ---- */
/* [{ kind, id, t, ar, me, lang, turns: [{ k: true for the other side, s, sar }] }] */
export function talks(text) {
  const out = []; let cur = null;
  for (const line of text.split('\n')) {
    const head = /^\[(\w+) ([\w-]+)\]\s*(.+)$/.exec(line);
    if (head) { const [t, ar, me] = head[3].split('|').map(x => x.trim()); out.push(cur = { kind: head[1], id: head[1] + ':' + head[2], t, ar, me, lang: 'nl', turns: [] }); continue; }
    if (!cur || !line.trim() || line[0] === '#') continue;
    const [who, s, sar] = line.split('|'); cur.turns.push({ k: who === 'k', s, sar });
  }
  return out;
}
export const TALK = talks(TALKS);
const KIND = { cc: { t: 'مكالمات كول سنتر', sub: 'العميل بيتكلم، وانت موظف خدمة العملاء بترد عليه.', icon: 'phone', who: 'العميل' }, job: { t: 'انترفيو شغل', sub: 'اللي بيعمل الانترفيو بيسأل، وانت بتجاوب.', icon: 'user', who: 'الانترفيو' } };

/* ---- how much of a sentence came across ---- */
const ONES = ['nul', 'een', 'twee', 'drie', 'vier', 'vijf', 'zes', 'zeven', 'acht', 'negen', 'tien', 'elf', 'twaalf', 'dertien', 'veertien', 'vijftien', 'zestien', 'zeventien', 'achttien', 'negentien'], TENS = ['', '', 'twintig', 'dertig', 'veertig', 'vijftig', 'zestig', 'zeventig', 'tachtig', 'negentig'];
const nlNum = n => n < 20 ? ONES[n] : n < 100 ? (n % 10 ? ONES[n % 10] + 'en' + TENS[n / 10 | 0] : TENS[n / 10]) : n === 100 ? 'honderd' : String(n);
const DE = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn', 'zwanzig'];
const sayNum = (d, lang) => lang === 'de' ? DE[+d] ?? d : +d <= 100 ? nlNum(+d) : d;
/* the words of a text, small, without marks; a number the recogniser wrote as digits is said as a word,
   "één" is "een", "tweeëntwintig" is "tweeentwintig", "e-mail" is "email" */
export function bits(text, lang = 'nl') {
  return (text || '').toLowerCase().replace(/[’`´]/g, "'").replace(/é/g, 'e').replace(/ë/g, 'e').replace(/(\p{L})-(\p{L})/gu, '$1$2').replace(/(\d+)\s*%/g, '$1 procent').replace(/(\d+)/g, d => sayNum(d, lang))
    .split(/[^\p{L}\p{N}']+/u).map(w => w.replace(/^'+|'+$/g, '')).filter(Boolean);
}
const far = (a, b) => {                                                   // how many letters apart, up to 2
  if (Math.abs(a.length - b.length) > 2) return 3;
  let p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; }
  return p[b.length];
};
const alike = (a, b) => a === b || (a.length >= 5 && far(a, b) <= 1) || (a.length >= 9 && far(a, b) <= 2);
/* which words of the sentence were heard, in their order: { hit: [true, false, …], pct: 0 to 1 } */
export function match(said, heard, lang = 'nl') {
  const a = bits(said, lang), b = [];
  for (const w of bits(heard, lang)) { const two = b.length ? b[b.length - 1] + w : ''; if (two && a.includes(two) && !a.includes(w)) b[b.length - 1] = two; else b.push(w); }      // "klant nummer" is "klantnummer"
  const L = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = alike(a[i], b[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const hit = new Array(a.length).fill(false); let i = 0, j = 0;
  while (i < a.length && j < b.length) { if (alike(a[i], b[j]) && L[i][j] === L[i + 1][j + 1] + 1) { hit[i] = true; i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
  const got = hit.filter(Boolean).length, extra = Math.max(0, b.length - got - 2);               // a word or two more is no fault; a long other sentence is
  return { hit, pct: a.length ? Math.max(0, got - extra / 2) / a.length : 0 };
}
/* the best of what the recogniser offers */
export const bestOf = (said, heard, lang) => heard.map(t => ({ t, ...match(said, t, lang) })).sort((x, y) => y.pct - x.pct)[0] || { t: '', hit: bits(said, lang).map(() => false), pct: 0 };

/* five sentences: never said first, then those that went worst, then the oldest */
export function round(pool, seen = {}, n = 5, rnd = Math.random) {
  const l = [...pool]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  const turn = w => { const s = seen[w.id]; return !s ? 0 : s[0] < .7 ? 1 : 2 + (s[1] > iso() ? 1 : 0); };
  return l.sort((a, b) => turn(a) - turn(b)).slice(0, n);
}
/* a conversation as things to say: every line of one's own, with what the other side said just before */
export const lines = c => { let before = []; const out = []; c.turns.forEach((t, n) => { if (t.k) before.push(t); else { out.push({ id: `${c.id}:${n}`, s: t.s, sar: t.sar, lang: c.lang, before }); before = []; } }); return out; };

const KEY = who => 'gn:sp:' + who, HIDE = 'gn:sp-hide';
export const spoken = who => { try { return JSON.parse(localStorage.getItem(KEY(who))) || {}; } catch { return {}; } };
function keep(who, id, pct) { const m = spoken(who); m[id] = [Math.round(Math.max(pct, m[id]?.[0] ?? 0) * 100) / 100, iso()]; try { localStorage.setItem(KEY(who), JSON.stringify(m)); } catch {} }
export const fluent = (who, pool) => { const m = spoken(who); return pool.filter(w => m[w.id]?.[0] >= .8).length; };
/* how a conversation went at its best: null when it was never tried */
export const bestTalk = (who, c) => { const m = spoken(who), l = lines(c); return l.some(x => m[x.id]) ? l.reduce((s, x) => s + (m[x.id]?.[0] || 0), 0) / l.length : null; };

const WHY = {
  'not-allowed': 'المايك مقفول للمنصة. افتح إعدادات المتصفح، واسمح لـ GN+\u200e تستخدم المايك، وجرّب تاني.',
  'service-not-allowed': 'الموبايل مش سامح بالتعرّف على الصوت. على الآيفون: شغّل Siri والإملاء من الإعدادات، أو افتح المنصة من Chrome.',
  'audio-capture': 'مش لاقي مايك شغال. اتأكد إن مفيش برنامج تاني ماسكه.',
  'no-speech': 'مسمعتش حاجة. قرّب الموبايل وقول الجملة بصوت واضح.',
  network: 'التعرّف على الصوت محتاج نت. اتأكد من النت وجرّب تاني.',
  'language-not-supported': 'المتصفح ده مبيعرفش يسمع اللغة دي. جرّب من Chrome.',
};
const pctText = p => `${Math.round(p * 100)}%`, verdict = p => p >= .9 ? 'ممتاز! نطقك واضح.' : p >= .7 ? 'حلو. الكلمات الحمرا جرّبها تاني.' : p >= .4 ? 'قربت. اسمعها بالراحة وقولها تاني.' : 'اسمعها الأول بالراحة، وبعدين قولها كلمة كلمة.';
const tone = p => p == null ? '' : p >= .7 ? 'good' : p >= .4 ? 'wait' : 'bad';
const play = (s, lang, rate = .85) => () => speak([[s, TAG[lang], rate]]);

/* who: whose memory · pool(): the sentences of one's level · lang(): the language learnt · practised(minutes): the day counts · redraw() */
export function talker({ who, pool, lang = () => 'nl', practised, redraw }) {
  let run = null, ear = null, menu = null, hide = false; try { hide = localStorage.getItem(HIDE) === '1'; } catch {}
  const hush = () => { if (ear) { const e = ear; ear = null; e.onresult = e.onerror = e.onend = null; try { e.abort(); } catch {} } };
  const top = () => scrollTo(0, 0);
  const begin = quiet => { hush(); menu = null; const list = round(pool(), spoken(who)).map(w => ({ id: w.id, s: w.s, sar: w.sar, lang: w.lang, before: [] })); run = { list, i: 0, got: list.map(() => null), at: Date.now() }; if (quiet === true) return; redraw(); top(); };
  const call = c => { hush(); window.speechSynthesis?.cancel(); menu = null; const list = lines(c); run = { c, list, i: 0, got: list.map(() => null), at: Date.now() }; redraw(); top(); };
  const choose = kind => { hush(); window.speechSynthesis?.cancel(); run = null; menu = kind; redraw(); top(); };
  const stop = () => { hush(); window.speechSynthesis?.cancel(); run = null; menu = null; };
  const done = () => { stop(); redraw(); top(); };
  const talksOf = kind => lang() === 'nl' ? TALK.filter(c => c.kind === kind) : [];
  const hider = () => h('label.toggle.sp-hide', null, h('span.grow', null, h('b', null, 'من غير ما تبص'), h('small', null, 'الجملة تستخبى لحد ما تقولها، وتشوف العربي بس.')),
    h('input', { type: 'checkbox', role: 'switch', checked: hide, onchange: e => { hide = e.target.checked; try { localStorage.setItem(HIDE, hide ? '1' : '0'); } catch {} if (run && !run.got[run.i]) redraw(); } }));

  /* the panel on the page of words */
  function card() {
    const p = pool(), k = fluent(who, p);
    if (!canHear) return h('section.panel.talk', null, h('div.head', null, h('h2', null, 'اتكلم')), h('p', null, 'تدريب النطق بيشتغل من Chrome على الموبايل أو الكمبيوتر، أو Safari على الآيفون. المتصفح ده مبيسمعش.'));
    const way = (ic, t, sub, much, go) => h('li', null, h('button.item', { type: 'button', onclick: go }, h('span.sign', null, icon(ic)), h('span.grow', null, h('b', null, t), h('small', null, sub)), much && h('span.much', null, much), icon('next')));
    const doneOf = kind => { const l = talksOf(kind); return `${l.filter(c => bestTalk(who, c) >= .7).length} من ${l.length}`; };
    return h('section.panel.talk', null, h('div.head', null, h('h2', null, [icon('mic'), 'اتكلم'])), h('p', null, 'اسمع، قول، وشوف كل كلمة وصلت ولا لأ. اللي تتلخبط فيه بيرجعلك.'),
      h('ul.list.sp-ways', null, way('words', 'جمل من مستواك', '5 جمل في كل مرة', `${k} من ${p.length}`, () => begin()),
        talksOf('cc').length > 0 && way(KIND.cc.icon, KIND.cc.t, 'العميل بيكلمك وانت بترد', doneOf('cc'), () => choose('cc')),
        talksOf('job').length > 0 && way(KIND.job.icon, KIND.job.t, 'جاوب على أسئلة الشغل', doneOf('job'), () => choose('job'))), hider());
  }

  /* the calls or interviews to choose from */
  function list(kind) {
    const K = KIND[kind];
    return [h('div.quizbar', null, h('button.icon', { type: 'button', 'aria-label': 'رجوع', onclick: done }, icon('x'))),
      h('div.speak', null, h('h1', null, K.t), h('p.lead', null, K.sub), h('ul.list.sp-calls', null, talksOf(kind).map(c => { const b = bestTalk(who, c); return h('li', null, h('button.item', { type: 'button', onclick: () => call(c) }, h('span.sign', null, icon(K.icon)), h('span.grow', null, h('b', { lang: 'nl', dir: 'ltr' }, c.t), h('small', null, `${c.ar} · ${lines(c).length} جمل`)), b != null && h('span.tag', { cls: tone(b) }, pctText(b)), icon('next'))); })), hider())];
  }

  function page() {
    if (!run) return list(menu);
    const { list: all, i, got, c } = run;
    if (i >= all.length) return end();
    const w = all[i], said = h('p.sp-s', { lang: w.lang, dir: 'ltr' }), heard = h('div.sp-heard', { role: 'status', 'aria-live': 'polite' }), score = h('div.sp-score'), tools = h('div.row.sp-next');
    const next = () => { hush(); run.i++; redraw(); if (c && run.i < all.length) requestAnimationFrame(() => document.querySelector('.sp-now')?.scrollIntoView({ block: 'start' })); else top(); };
    function colour(text, hit) {                                         // the sentence as written, each word green or red
      let k = 0; return text.split(/(\s+)/).map(part => { if (!/[\p{L}\p{N}]/u.test(part)) return part; const n = bits(part, w.lang).length, ok = hit.slice(k, k + n).every(Boolean); k += n; return h('span', { cls: ok ? 'hit' : 'miss' }, part); });
    }
    const veil = () => [h('span.veil', { 'aria-label': 'الجملة مستخبية' }, w.s.replace(/[\p{L}\p{N}]/gu, '•')), button('sm sp-show', [icon('eye'), 'وريني'], () => { said.classList.remove('hid'); mount(said, w.s); })];
    const fill = r => { said.classList.toggle('hid', !r && hide); mount(said, r ? colour(w.s, r.hit) : hide ? veil() : w.s); };
    function show(r, fresh) {
      fill(r); mount(score, h('b', null, pctText(r.pct)), h('span', null, verdict(r.pct)));
      mount(heard, r.t ? [h('small', null, 'سمعتك بتقول:'), h('p', { lang: w.lang, dir: 'ltr' }, r.t)] : null);
      mount(tools, button('', [icon('again'), 'قولها تاني'], listen), button('pri', i + 1 < all.length ? (c ? 'كمّل' : 'الجملة اللي بعدها') : 'النتيجة', next));
      if (fresh) { keep(who, w.id, r.pct); if (!got[i] || r.pct > got[i].pct) got[i] = r; }
      mic.classList.toggle('done', r.pct >= .7);
    }
    const mic = h('button.mic', { type: 'button', 'aria-label': 'اضغط وقول الجملة', onclick: () => ear ? ear.stop() : listen() }, icon('mic')), hint = h('p.sp-hint', null, 'اضغط على المايك وقول الجملة');
    function listen() {
      hush(); window.speechSynthesis?.cancel();
      const e = new Ear(); ear = e; e.lang = TAG[w.lang]; e.interimResults = true; e.maxAlternatives = 5; e.continuous = false;
      let last = [], final = false;
      e.onresult = ev => { const res = ev.results[ev.results.length - 1]; last = Array.from(res, a => a.transcript); final = res.isFinal; mount(heard, h('p', { lang: w.lang, dir: 'ltr', cls: 'live' }, last[0])); if (final) e.stop(); };
      e.onerror = ev => { if (ear !== e) return; ear = null; mic.classList.remove('on'); mount(hint, h('span.warn', null, WHY[ev.error] || 'حصلت مشكلة في المايك. جرّب تاني.')); };
      e.onend = () => { if (ear !== e) return; ear = null; mic.classList.remove('on'); mount(hint, 'اضغط على المايك وقول الجملة'); if (last.length) show(bestOf(w.s, last, w.lang), true); else if (!final) mount(hint, h('span.warn', null, WHY['no-speech'])); };
      try { e.start(); mic.classList.add('on'); mount(hint, h('b', null, 'بسمعك… قول الجملة')); mount(heard); } catch { ear = null; mount(hint, h('span.warn', null, 'المايك مش جاهز. استنى ثانية وجرّب تاني.')); }
    }
    if (got[i]) show(got[i], false); else { fill(null); mount(tools, button('text', i + 1 < all.length ? 'عدّي الجملة دي' : 'النتيجة', next)); }
    const ears = canSpeak && h('div.row.sp-ear', null, button('', [icon('sound'), 'اسمعها'], play(w.s, w.lang)), button('', [icon('sound'), 'بالراحة'], play(w.s, w.lang, .55)));
    const bar = h('div.quizbar', null, h('button.icon', { type: 'button', 'aria-label': 'اقفل التدريب', onclick: c ? () => choose(c.kind) : done }, icon('x')), meter(i, all.length, `جملة ${i + 1} من ${all.length}`), h('span.much', null, `${i + 1} من ${all.length}`));
    const mine = h('div.sp-card', null, said, h('p.under', null, w.sar), ears);
    if (!c) return [bar, h('div.speak', null, h('h1', null, 'قول الجملة دي'), mine, h('div.sp-mic', null, mic, hint), score, heard, tools)];

    /* a conversation: what was said so far as bubbles, then the other side, then the line to say */
    const K = KIND[c.kind], them = t => h('div.bub.them', null, canSpeak && h('button.say.sm', { type: 'button', 'aria-label': `اسمع ${t.s}`, onclick: play(t.s, c.lang, .9) }, icon('sound')), h('div.grow', null, h('p', { lang: c.lang, dir: 'ltr' }, t.s), h('small', null, t.sar)));
    const us = (x, r) => h('div.bub.us', null, h('div.grow', null, h('p', { lang: c.lang, dir: 'ltr' }, x.s), h('small', null, x.sar)), h('span.tag', { cls: tone(r?.pct) }, r ? pctText(r.pct) : 'عدّيتها'));
    if (run.heard !== i) { run.heard = i; if (canSpeak && w.before.length) setTimeout(() => { if (run?.c === c && run.i === i && !ear) speak(w.before.map(t => [t.s, TAG[c.lang], .9])); }, 450); }      // the other side speaks once, when it is their turn
    return [bar, h('div.speak.chat', null, h('h1', { lang: 'nl', dir: 'ltr' }, c.t), h('p.sp-role', null, h('span.tag', null, `انت: ${c.me}`), h('span', null, c.ar)),
      h('div.bubs', null, all.slice(0, i).map((x, k) => [x.before.map(them), us(x, got[k])]), h('div.sp-now', null, w.before.map(them), h('p.sp-turn', null, icon('mic'), `دورك: رد على ${K.who}`))),
      mine, h('div.sp-mic', null, mic, hint), score, heard, tools)];
  }

  function end() {
    const { list: all, got, c } = run, avg = got.reduce((s, r) => s + (r?.pct || 0), 0) / all.length, good = got.filter(r => r?.pct >= .7).length;
    if (!run.told) { run.told = true; if (got.some(Boolean)) practised?.(Math.max(1, Math.min(15, Math.round((Date.now() - run.at) / 6e4)))); }
    const lead = c && avg >= .85 ? (c.kind === 'job' ? 'جاهز للانترفيو. كمّل كده!' : 'مكالمة ممتازة. العميل مبسوط!') : avg >= .85 ? 'نطقك واضح. كمّل كده!' : avg >= .6 ? 'شغل حلو. اللي ناقص هيرجعلك تاني.' : 'كل مرة بتقولها بتبقى أسهل. جرّبها تاني.';
    const again = c ? [button('pri', [icon('again'), c.kind === 'job' ? 'الانترفيو تاني' : 'المكالمة تاني'], () => call(c)), button('', c.kind === 'job' ? 'انترفيو تاني' : 'مكالمة تانية', () => choose(c.kind))] : button('pri', [icon('again'), '5 جمل تاني'], () => begin());
    return [h('div.quizend', null, h('div.sp-row', null, houses(good, all.length, `${good} من ${all.length} جمل وصلت`)), h('div.grow', null, h('h1', null, pctText(avg)), h('p.lead', null, lead), h('div.row', null, again, button('', 'خلصت', done)))),
      h('section', null, h('h2', null, c ? 'ردودك' : 'الجمل'), h('ul.list', null, all.map((w, k) => h('li.wdrow', null, canSpeak && h('button.say.sm', { type: 'button', 'aria-label': `اسمع ${w.s}`, onclick: play(w.s, w.lang) }, icon('sound')), h('div.grow', null, h('p', { lang: w.lang, dir: 'ltr' }, w.s), h('small', null, w.sar)), h('span.tag', { cls: tone(got[k]?.pct) }, got[k] ? pctText(got[k].pct) : 'متقالتش')))))];
  }
  return { card, page, get on() { return !!run || !!menu; }, stop, begin };
}
