/* Speaking: five sentences of one's own level. Hear it, say it, and see which words came across.
   The phone's own speech recognition listens (Chrome sends the voice to Google for that, Safari to Apple); nothing of it reaches our database.
   What went how stays on this phone: a sentence that went badly comes back sooner. */
import { h, mount, button, icon, iso, meter } from './ui.js';
import { speak, canSpeak, houses } from './street.js';

const TAG = { nl: 'nl-NL', de: 'de-DE' };
export const Ear = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
export const canHear = !!Ear;

/* ---- how much of a sentence came across ---- */
const NUM = {
  nl: ['nul', 'een', 'twee', 'drie', 'vier', 'vijf', 'zes', 'zeven', 'acht', 'negen', 'tien', 'elf', 'twaalf', 'dertien', 'veertien', 'vijftien', 'zestien', 'zeventien', 'achttien', 'negentien', 'twintig'],
  de: ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn', 'zwanzig'],
};
/* the words of a text, small, without marks; a number the recogniser wrote as digits is said as a word, "één" is "een" */
export function bits(text, lang = 'nl') {
  return (text || '').toLowerCase().replace(/[’`´]/g, "'").replace(/é/g, 'e').replace(/(\d+)/g, (d) => NUM[lang]?.[+d] ?? d)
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
  const a = bits(said, lang), b = bits(heard, lang), L = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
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
const KEY = who => 'gn:sp:' + who;
export const spoken = who => { try { return JSON.parse(localStorage.getItem(KEY(who))) || {}; } catch { return {}; } };
function keep(who, id, pct) { const m = spoken(who); m[id] = [Math.round(Math.max(pct, m[id]?.[0] ?? 0) * 100) / 100, iso()]; try { localStorage.setItem(KEY(who), JSON.stringify(m)); } catch {} }
export const fluent = (who, pool) => { const m = spoken(who); return pool.filter(w => m[w.id]?.[0] >= .8).length; };

const WHY = {
  'not-allowed': 'المايك مقفول للمنصة. افتح إعدادات المتصفح، واسمح لـ GN+\u200e تستخدم المايك، وجرّب تاني.',
  'service-not-allowed': 'الموبايل مش سامح بالتعرّف على الصوت. على الآيفون: شغّل Siri والإملاء من الإعدادات، أو افتح المنصة من Chrome.',
  'audio-capture': 'مش لاقي مايك شغال. اتأكد إن مفيش برنامج تاني ماسكه.',
  'no-speech': 'مسمعتش حاجة. قرّب الموبايل وقول الجملة بصوت واضح.',
  network: 'التعرّف على الصوت محتاج نت. اتأكد من النت وجرّب تاني.',
  'language-not-supported': 'المتصفح ده مبيعرفش يسمع اللغة دي. جرّب من Chrome.',
};
const pctText = p => `${Math.round(p * 100)}%`, verdict = p => p >= .9 ? 'ممتاز! نطقك واضح.' : p >= .7 ? 'حلو. الكلمات الحمرا جرّبها تاني.' : p >= .4 ? 'قربت. اسمعها بالراحة وقولها تاني.' : 'اسمعها الأول بالراحة، وبعدين قولها كلمة كلمة.';

/* who: whose memory · pool(): the sentences · practised(minutes): the day counts · redraw() */
export function talker({ who, pool, lang, practised, redraw }) {
  let run = null, ear = null;
  const hush = () => { if (ear) { const e = ear; ear = null; e.onresult = e.onerror = e.onend = null; try { e.abort(); } catch {} } };
  const begin = quiet => { hush(); const list = round(pool(), spoken(who)); run = { list, i: 0, got: list.map(() => null), at: Date.now() }; if (quiet === true) return; redraw(); scrollTo(0, 0); };
  const stop = () => { hush(); window.speechSynthesis?.cancel(); run = null; };

  /* the panel on the page of words */
  function card() {
    const p = pool(), k = fluent(who, p);
    if (!canHear) return h('section.panel.talk', null, h('div.head', null, h('h2', null, 'اتكلم')), h('p', null, 'تدريب النطق بيشتغل من Chrome على الموبايل أو الكمبيوتر، أو Safari على الآيفون. المتصفح ده مبيسمعش.'));
    return h('section.panel.talk', null, h('div.head', null, h('h2', null, [icon('mic'), 'اتكلم']), h('span.much', null, `نطقت ${k} من ${p.length}`)), meter(k, p.length, 'الجمل اللي نطقتها صح'),
      h('p', null, '5 جمل من مستواك: اسمع، قول، وشوف كل كلمة وصلت ولا لأ. اللي تتلخبط فيها بترجعلك.'), button('pri wide', [icon('mic'), 'ابدأ 5 جمل'], () => begin()));
  }

  function page() {
    const { list, i, got } = run, close = () => { stop(); redraw(); };
    if (i >= list.length) return end();
    const w = list[i], said = h('p.sp-s', { lang: w.lang, dir: 'ltr' }), heard = h('div.sp-heard', { role: 'status', 'aria-live': 'polite' }), score = h('div.sp-score'), tools = h('div.row.sp-next');
    const next = () => { hush(); run.i++; redraw(); scrollTo(0, 0); };
    const fill = r => mount(said, bits(w.s, w.lang).length && r ? colour(w.s, r.hit) : w.s);
    function colour(text, hit) {                                         // the sentence as written, each word green or red
      let k = 0; return text.split(/(\s+)/).map(part => { if (!/[\p{L}\p{N}]/u.test(part)) return part; const n = bits(part, w.lang).length, ok = hit.slice(k, k + n).every(Boolean); k += n; return h('span', { cls: ok ? 'hit' : 'miss' }, part); });
    }
    function show(r, fresh) {
      fill(r); mount(score, h('b', null, pctText(r.pct)), h('span', null, verdict(r.pct)));
      mount(heard, r.t ? [h('small', null, 'سمعتك بتقول:'), h('p', { lang: w.lang, dir: 'ltr' }, r.t)] : null);
      mount(tools, button('', [icon('again'), 'قولها تاني'], listen), button('pri', i + 1 < list.length ? 'الجملة اللي بعدها' : 'النتيجة', next));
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
    if (got[i]) show(got[i], false); else { fill(null); mount(tools, button('text', i + 1 < list.length ? 'عدّي الجملة دي' : 'النتيجة', next)); }
    const ear2 = canSpeak && h('div.row.sp-ear', null, button('', [icon('sound'), 'اسمعها'], () => speak([[w.s, TAG[w.lang], .85]])), button('', [icon('sound'), 'بالراحة'], () => speak([[w.s, TAG[w.lang], .55]])));
    return [h('div.quizbar', null, h('button.icon', { type: 'button', 'aria-label': 'اقفل التدريب', onclick: close }, icon('x')), meter(i, list.length, `جملة ${i + 1} من ${list.length}`), h('span.much', null, `${i + 1} من ${list.length}`)),
      h('div.speak', null, h('h1', null, 'قول الجملة دي'), h('div.sp-card', null, said, h('p.under', null, w.sar), ear2), h('div.sp-mic', null, mic, hint), score, heard, tools)];
  }

  function end() {
    const { list, got } = run, avg = got.reduce((s, r) => s + (r?.pct || 0), 0) / list.length, good = got.filter(r => r?.pct >= .7).length;
    if (!run.told) { run.told = true; if (got.some(Boolean)) practised?.(Math.max(1, Math.min(10, Math.round((Date.now() - run.at) / 6e4)))); }
    return [h('div.quizend', null, h('div.sp-row', null, houses(good, list.length, `${good} من ${list.length} جمل وصلت`)), h('div.grow', null, h('h1', null, pctText(avg)), h('p.lead', null, avg >= .85 ? 'نطقك واضح. كمّل كده!' : avg >= .6 ? 'شغل حلو. اللي ناقص هيرجعلك تاني.' : 'كل مرة بتقولها بتبقى أسهل. جرّب الجولة الجاية.'),
      h('div.row', null, button('pri', [icon('again'), '5 جمل تاني'], () => begin()), button('', 'خلصت', () => { stop(); redraw(); })))),
      h('section', null, h('h2', null, 'الجمل'), h('ul.list', null, list.map((w, k) => h('li.wdrow', null, canSpeak && h('button.say.sm', { type: 'button', 'aria-label': `اسمع ${w.s}`, onclick: () => speak([[w.s, TAG[w.lang], .85]]) }, icon('sound')), h('div.grow', null, h('p', { lang: w.lang, dir: 'ltr' }, w.s), h('small', null, w.sar)), h('span.tag', { cls: !got[k] ? '' : got[k].pct >= .7 ? 'good' : got[k].pct >= .4 ? 'wait' : 'bad' }, got[k] ? pctText(got[k].pct) : 'متقالتش')))))];
  }
  return { card, page, get on() { return !!run; }, stop, begin };
}
