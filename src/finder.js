/* One box that finds everything: people, groups, courses, files and pages. Opens from the glass above, or with Ctrl K. */
import { h, mount, icon, nm, sheet } from './ui.js';

/* the same word, however it was typed: no hamza, no vowels, no capitals */
export const plain = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u0652\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');

let open = null;
/* list: [{ t: what it is called, s: a line under it, k: other words for it, i: icon, face: something else in its place, to: page | run: work, top: shown before anything is typed }] */
export function finder(list) {
  if (open?.isConnected) return; const all = list.map(x => ({ ...x, own: plain(x.t), rest: plain([x.s, x.k].filter(Boolean).join(' ')) })), out = h('ul.hits', { role: 'listbox', id: 'hits' }); let hits = [], at = 0;
  const go = x => { d.close(); x.run ? x.run() : location.hash = x.to; };
  const mark = n => { at = Math.max(0, Math.min(hits.length - 1, n)); [...out.children].forEach((e, i) => { const on = i === at; e.setAttribute('aria-selected', String(on)); if (on) { e.scrollIntoView({ block: 'nearest' }); box.setAttribute('aria-activedescendant', e.id); } }); };
  const look = () => {
    const q = plain(box.value).trim().split(/\s+/).filter(Boolean);
    hits = !q.length ? all.filter(x => x.top) : all.map(x => [x, q.every(w => (x.own + ' ' + x.rest).includes(w)) ? q.reduce((n, w) => n + (x.own.startsWith(w) ? 4 : x.own.includes(' ' + w) ? 3 : x.own.includes(w) ? 2 : 0), 1) : 0]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
    hits = hits.slice(0, 30);
    mount(out, hits.map((x, i) => h('li', { role: 'option', id: 'hit' + i, onclick: () => go(x), onmousemove: () => i !== at && mark(i) }, x.face || h('span.sign', null, icon(x.i || 'next')), h('span.grow', null, h('b', null, nm(x.t)), x.s && h('small', null, nm(x.s))), icon('next')))); none.hidden = hits.length > 0; mark(0);
  };
  const box = h('input', { type: 'search', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'hits', 'aria-label': 'بحث في المنصة', placeholder: 'اسم، كورس، درس، أو صفحة', autocomplete: 'off', oninput: () => look(), onkeydown: e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); mark(at + (e.key === 'ArrowDown' ? 1 : -1)); } else if (e.key === 'Enter' && hits[at]) { e.preventDefault(); go(hits[at]); } } }), none = h('p.note', { hidden: true }, 'مفيش حاجة بالاسم ده.');
  const d = open = sheet('بحث', h('div.signed', null, icon('search'), box), out, none); d.classList.add('find'); look(); box.focus();
}
/* Ctrl K anywhere, and a slash as long as nobody is typing */
export const listen = run => addEventListener('keydown', e => {
  if (!((e.ctrlKey || e.metaKey) && !e.altKey && e.code === 'KeyK') && !(e.key === '/' && !e.target.closest?.('input,textarea,select,[contenteditable]'))) return;
  if (document.querySelector('dialog[open]')) return; if (run()) e.preventDefault();
});
