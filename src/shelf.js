/* One's own order of courses: a course can be pinned on top, or put out of sight. It changes only what this person sees on
   this phone (gn:shelf:<id>): what a student may open, and what the office opens for whom, stays as it is. */
import { h, icon, actions, toast } from './ui.js';

const KEY = who => 'gn:shelf:' + who;
const read = who => { try { const s = JSON.parse(localStorage.getItem(KEY(who))); return { pin: s?.pin || [], hide: s?.hide || [] }; } catch { return { pin: [], hide: [] }; } };
const write = (who, s) => { try { localStorage.setItem(KEY(who), JSON.stringify(s)); } catch {} };

/* the courses in one's own order: { shown: pinned first (in the order they were pinned), then the rest as they came; hidden } */
export function arrange(who, list) {
  const s = read(who), ids = new Set(list.map(c => c.id)), pin = s.pin.filter(id => ids.has(id)), hide = new Set(s.hide.filter(id => ids.has(id) && !pin.includes(id)));
  const by = new Map(list.map(c => [c.id, c])), shown = [...pin.map(id => by.get(id)), ...list.filter(c => !pin.includes(c.id) && !hide.has(c.id))];
  return { shown, hidden: list.filter(c => hide.has(c.id)), pinned: c => pin.includes(c.id) };
}
export function pin(who, id, on) { const s = read(who); s.pin = s.pin.filter(x => x !== id); if (on) { s.pin.push(id); s.hide = s.hide.filter(x => x !== id); } write(who, s); }
export function hide(who, id, on) { const s = read(who); s.hide = s.hide.filter(x => x !== id); if (on) { s.hide.push(id); s.pin = s.pin.filter(x => x !== id); } write(who, s); }

/* the button on a card, and what it offers */
export function shelfButton(who, c, redraw, { office } = {}) {
  const { pinned } = arrange(who, [c]), out = read(who).hide.includes(c.id);
  return h('button.icon.shelfb', { type: 'button', 'aria-label': `ترتيب ${c.title}`, onclick: e => {
    e.preventDefault(); e.stopPropagation();
    const d = actions(c.title, [
      out ? ['eye', 'رجّعه للقايمة', () => { hide(who, c.id, false); redraw(); toast('رجع للقايمة.'); }] : ['pin', pinned(c) ? 'شيل التثبيت' : 'ثبّته فوق', () => { pin(who, c.id, !pinned(c)); redraw(); }],
      !out && ['eyeoff', 'اخفيه من القايمة', () => { hide(who, c.id, true); redraw(); toast('اتخفى. تلاقيه تحت في «الكورسات اللي خفيتها».'); }],
    ]);
    d.querySelector('.sheet-b').prepend(h('p.under.shelf-note', null, office ? 'ده ترتيبك انت بس على الموبايل ده. الطلبة بيشوفوا الكورس زي ما هو.' : 'ده ترتيبك انت بس، والكورس بيفضل مفتوح ليك.'));
  } }, icon(out ? 'eye' : pinned(c) ? 'pin' : 'dots'));
}
/* a list of cards in one's own order, with what was put out of sight at the end */
export function shelved(who, list, card, redraw, opts) {
  const { shown, hidden, pinned } = arrange(who, list), one = c => { const li = card(c); li.classList.add('shelved'); if (pinned(c)) li.classList.add('pinned'); li.append(shelfButton(who, c, redraw, opts)); return li; };
  return [shown.length > 0 && h('ul.courses', null, shown.map(one)),
    hidden.length > 0 && h('details.hidden-courses', null, h('summary', null, `الكورسات اللي خفيتها`, h('small', null, hidden.length)), h('ul.courses', null, hidden.map(one)))];
}
