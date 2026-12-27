/* A calendar of one's own: the day as a list, the week as a grid, the month at a glance.
   The lessons of the groups stand in it by themselves; everything else is written here and seen by nobody else. */
import { h, mount, button, doer, field, form, pick, chips, sheet, ask, actions, icon, tag, toast, errText, no, nm, say, link, W, mins, money, iso, longDay, shortDay, monthName, count } from './ui.js';
import { clock, dayWord, DAYS, crest, belongs, dot, weekHouses } from './shared.js';
import { num, shift, dow, weekOf, toMin, toClock, monthShift, spread, layout, clashes, readCode } from './agenda.js';
import { readIcs, fromIcs } from './ics.js';
import { bellNotice } from './remind.js';

const SHORT = ['أحد', 'اتنين', 'تلات', 'أربع', 'خميس', 'جمعة', 'سبت'], SAT = [6, 0, 1, 2, 3, 4, 5];
const ALARMS = [['', 'من غير تذكير'], ['0', 'في وقته'], ['10', 'قبله بـ 10 دقايق'], ['30', 'قبله بنص ساعة'], ['60', 'قبله بساعة'], ['120', 'قبله بساعتين'], ['1440', 'قبله بيوم']];
const listed = l => l.length < 2 ? l.join('') : l.slice(0, -1).join('، ') + ' و' + l.at(-1);
const hours = m => { const n = Math.round(m / 6) / 10; return Number.isInteger(n) ? count(n, 'ساعة', 'ساعتين', 'ساعات', 'ساعة') : `${n} ساعة`; };
const span = (t, m) => `${clock(t)} إلى ${clock(toClock(toMin(t) + m))}`;
const MODE = { on: 'أونلاين', off: 'أوفلاين' };
export function ruleText({ rule: r, day }) {
  if (!r) return '';
  const every = { d: n => count(n, 'كل يوم', 'كل يومين', 'أيام', 'يوم'), w: n => n === 1 ? 'كل أسبوع' : n === 2 ? 'كل أسبوعين' : `كل ${n} أسابيع`, m: n => n === 1 ? 'كل شهر' : `كل ${n} شهور`, y: () => 'كل سنة' }[r.f];
  const text = r.f === 'd' && r.n > 2 ? `كل ${every(r.n)}` : every(r.n || 1);
  return text + (r.f === 'w' ? `: ${listed(SAT.filter(d => r.d.includes(d)).map(d => DAYS[d]))}` : r.f === 'm' ? ` يوم ${+day.slice(8)}` : r.f === 'y' ? ` يوم ${shortDay(day)}` : '') + (r.until ? `، لحد ${shortDay(r.until)} ${r.until.slice(0, 4)}` : '');
}

/* data(): { events, groups, academies } as they are now · can: { mark, move } · tell(group, text, until): a word to a group */
export function calendar({ api, me, redraw, go, data, can = {}, saveGroup, tell }) {
  let view = matchMedia('(min-width:1000px)').matches ? 'w' : 'd', day = iso(), off = new Set();
  try { const k = JSON.parse(localStorage.getItem('gn:cal')); if (k) { if ('dwm'.includes(k.view)) view = k.view; off = new Set(k.off); } } catch {}
  const keep = () => { try { localStorage.setItem('gn:cal', JSON.stringify({ view, off: [...off] })); } catch {} };
  const A = id => data().academies.find(a => a.id === id), color = o => A(o.academy_id)?.color || o.g?.academy?.color || '#6A7690';
  const look = (from, to) => spread(data(), from, to), seen = l => l.filter(o => !off.has(o.academy_id || ''));
  const put = row => { const l = data().events, i = l.findIndex(x => x.id === row.id); i < 0 ? l.push(row) : l[i] = { ...l[i], ...row }; return row; };
  const place = o => [A(o.academy_id) || o.academy_id === null ? belongs(A(o.academy_id)) : o.g?.academy ? belongs(o.g.academy) : '', MODE[o.mode]].filter(Boolean).join('، ');

  /* ================================================================ the page */
  function page() {
    const now = iso(), week = weekOf(day), [from, to] = view === 'd' ? [day, day] : view === 'w' ? [week, shift(week, 6)] : [day.slice(0, 8) + '01', shift(monthShift(day, 1), -1)];
    const step = n => { day = view === 'd' ? shift(day, n) : view === 'w' ? shift(day, 7 * n) : monthShift(day, n); redraw(); };
    const name = view === 'd' ? longDay(day) : view === 'm' ? monthName(day) : from.slice(0, 7) === to.slice(0, 7) ? `${+from.slice(8)} إلى ${shortDay(to)}` : `${shortDay(from)} إلى ${shortDay(to)}`;
    const here = look(from, to).filter(o => o.day >= from), kinds = new Map(); for (const o of here) { const k = o.academy_id || '', x = kinds.get(k) || { n: 0, m: 0 }; x.n++; x.m += o.t ? o.m : 0; kinds.set(k, x); }
    const work = here.filter(o => o.academy_id && o.t && !off.has(o.academy_id)), pay = work.reduce((a, o) => a + o.m / 60 * +(A(o.academy_id)?.pay || 0), 0);
    const set = v => { view = v; keep(); redraw(); }, box = h('div.cal', null, view === 'd' ? dayView(now) : view === 'w' ? weekView(week, now) : monthView(now)); swipe(box, step);
    return [h('div.head', null, h('h1', null, 'التقويم'), button('pri', [icon('plus'), 'ميعاد جديد'], () => edit({ day }))),
      data().events.length ? bellNotice(api) : h('div.tip', null, icon('calendar'), h('div', null, h('p', null, h('b', null, 'مواعيدك على تقويم تاني؟'), ' هاتها كلها هنا مرة واحدة، والتقويم القديم بيفضل زي ما هو.'), button('sm', 'هاتها من جوجل كالندر', bringIn))),
      h('div.calbar', null, h('div.turn', null, h('button.icon', { type: 'button', 'aria-label': 'اللي قبله', onclick: () => step(-1) }, icon('prev')), h('h2', { 'aria-live': 'polite' }, name), h('button.icon', { type: 'button', 'aria-label': 'اللي بعده', onclick: () => step(1) }, icon('next')), (now < from || now > to) && button('sm', 'النهارده', () => { day = now; redraw(); })),
        (() => { const p = pick('', [['d', 'يوم'], ['w', 'أسبوع'], ['m', 'شهر']], view, set); p.setAttribute('aria-label', 'طريقة العرض'); return p; })()),
      box,
      kinds.size > 0 && h('div.legend', { role: 'group', 'aria-label': 'اعرض أو اخفي' }, [...kinds].sort((a, b) => b[1].m - a[1].m).map(([k, x]) => h('button.chip', { type: 'button', 'aria-pressed': String(!off.has(k)), onclick: () => { off.has(k) ? off.delete(k) : off.add(k); keep(); redraw(); } }, dot(k ? A(k) : null), k ? belongs(A(k)) : 'شخصي', h('small', null, hours(x.m))))),
      work.length > 0 && h('p.note', null, `${view === 'd' ? 'اليوم ده' : view === 'w' ? 'الأسبوع ده' : monthName(day)}: ${W.session(work.length)}، ${hours(work.reduce((a, o) => a + o.m, 0))}${pay ? `، حوالي ${money(Math.round(pay))}` : ''}.`),
      data().events.length > 0 && button('text', [icon('up'), 'هات مواعيد من تقويم تاني'], bringIn)];
  }
  /* a finger to the side turns the page; the days run from right to left */
  function swipe(e, step) {
    let x, y; e.addEventListener('touchstart', t => { const p = t.touches.length === 1 && t.touches[0]; x = p ? p.clientX : null; y = p?.clientY; }, { passive: true });
    e.addEventListener('touchend', t => { if (x == null) return; const p = t.changedTouches[0], dx = p.clientX - x, dy = p.clientY - y; x = null; if (Math.abs(dx) > 70 && Math.abs(dy) < 45) step(dx > 0 ? 1 : -1); }, { passive: true });
  }
  const colours = l => h('span.dots', { 'aria-hidden': 'true' }, [...new Set(l.map(color))].slice(0, 4).map(c => h('i', { vars: { c } })));

  function dayView(now) {
    const week = weekOf(day), all = seen(look(week, shift(week, 6))), list = layout(seen(look(shift(day, -1), day)), day), whole = all.filter(o => !o.t && num(o.day) <= num(day) && num(day) < num(o.day) + Math.max(1, Math.ceil(o.m / 1440)));
    const m = new Date().getHours() * 60 + new Date().getMinutes(), rows = []; let end = null, marked = day !== now;
    for (const x of list) {
      if (!marked && m < x.from) { marked = true; if (end !== null && end <= m || end === null) rows.push(h('li.nowline', null, h('span', null, 'دلوقتي'))); }
      if (end !== null && x.from - end >= 30) rows.push(h('li.gap', null, `فاضي ${mins(x.from - end)}`));
      rows.push(h('li', null, h('button.slotrow', { type: 'button', vars: { c: color(x.o) }, cls: day < now || (day === now && x.to <= m) ? 'past' : day === now && x.from <= m ? 'live' : '', onclick: () => show(x.o) },
        h('span.hour', null, h('b', null, clock(x.o.t)), h('small', null, clock(toClock(toMin(x.o.t) + x.o.m)))), h('span.grow', null, h('b', null, nm(x.o.title)), h('small', null, [x.o.day < day && 'من اليوم اللي قبله', place(x.o), mins(x.o.m)].filter(Boolean).join('، '))), x.o.was && tag('اتنقلت', 'wait'), x.o.link && icon('link'))));
      end = Math.max(end ?? 0, x.to);
    }
    return [h('div.strip7', { role: 'group', 'aria-label': 'أيام الأسبوع' }, Array.from({ length: 7 }, (_, i) => { const d = shift(week, i), l = all.filter(o => o.day === d); return h('button', { type: 'button', 'aria-pressed': String(d === day), cls: d === now ? 'now' : '', 'aria-label': `${longDay(d)}، ${l.length ? W.event(l.length) : 'مفيش مواعيد'}`, onclick: () => { day = d; redraw(); } }, h('small', null, SHORT[dow(d)]), h('b', null, +d.slice(8)), colours(l)); })),
      whole.length > 0 && h('div.whole', null, whole.map(o => h('button.ev', { type: 'button', vars: { c: color(o) }, onclick: () => show(o) }, nm(o.title)))),
      rows.length ? h('ol.daylist', null, rows) : h('div.empty', null, h('p', null, `مفيش مواعيد ${day === now ? 'النهارده' : 'في اليوم ده'}.`), button('sm', 'ضيف ميعاد', () => edit({ day })))];
  }

  function weekView(from, now) {
    const list = seen(look(shift(from, -1), shift(from, 6))), days = Array.from({ length: 7 }, (_, i) => shift(from, i)), cols = days.map(d => layout(list, d, true)), flat = cols.flat(), whole = days.map(d => list.filter(o => !o.t && num(o.day) <= num(d) && num(d) < num(o.day) + Math.max(1, Math.ceil(o.m / 1440))));
    const a = Math.min(9, ...flat.map(x => Math.floor(x.from / 60))), b = Math.min(30, Math.max(22, ...flat.map(x => Math.ceil(x.to / 60)))), m = new Date().getHours() * 60 + new Date().getMinutes();
    const gone = (d, to) => (num(d) - num(now)) * 1440 + to <= m, line = d => { const y = (num(now) - num(d)) * 1440 + m; return (d === now || (y > 1440 && m < a * 60)) && y >= a * 60 && y <= b * 60 && h('i.nowat', { vars: { y: y / 60 - a }, 'aria-hidden': 'true' }); };
    const box = h('div.week', { vars: { n: b - a } },
      h('div.wh', null, h('span'), days.map(d => h('button', { type: 'button', cls: d === now ? 'now' : '', 'aria-label': longDay(d), onclick: () => { day = d; view = 'd'; redraw(); } }, h('small', null, SHORT[dow(d)]), h('b', null, +d.slice(8))))),
      whole.some(w => w.length) && h('div.wh.wa', null, h('span'), whole.map(w => h('div', null, w.map(o => h('button.ev', { type: 'button', vars: { c: color(o) }, onclick: () => show(o) }, nm(o.title)))))),
      h('div.wb', null, h('div.wt', { 'aria-hidden': 'true' }, Array.from({ length: b - a }, (_, i) => h('span', { vars: { i } }, clock(toClock((a + i) * 60))))),
        cols.map((l, i) => h('div.wc', { cls: days[i] === now ? 'now' : '', onclick: e => { if (e.target !== e.currentTarget) return; const r = e.currentTarget.getBoundingClientRect(), at = Math.floor((a * 60 + (e.clientY - r.top) / r.height * (b - a) * 60) / 30) * 30; edit({ day: at < 1440 ? days[i] : shift(days[i], 1), t: toClock(at) }); } },
          l.map(x => h('button.ev', { type: 'button', cls: `${gone(days[i], x.to) ? 'past' : ''} ${x.cols > 1 ? 'thin' : ''}`, vars: { c: color(x.o), y: x.from / 60 - a, z: (x.to - x.from) / 60, k: x.col, w: x.cols }, 'aria-label': `${x.o.title}، ${longDay(days[i])}، ${span(x.o.t, x.o.m)}`, onclick: () => show(x.o) }, h('b', null, nm(x.o.title)), x.to - x.from >= 60 && h('small', null, clock(toClock(x.from))))),
          line(days[i])))));
    return box;
  }

  function monthView(now) {
    const first = day.slice(0, 8) + '01', from = weekOf(first), last = shift(monthShift(day, 1), -1), n = Math.ceil((num(last) - num(from) + 1) / 7) * 7, list = seen(look(from, shift(from, n - 1)));
    return h('div.maand', null, SAT.map(d => h('span.mh', null, SHORT[d])), Array.from({ length: n }, (_, i) => { const d = shift(from, i), l = list.filter(o => o.day === d);
      return h('button.md', { type: 'button', cls: `${d.slice(0, 7) === day.slice(0, 7) ? '' : 'other'} ${d === now ? 'now' : ''}`, 'aria-label': `${longDay(d)}، ${l.length ? W.event(l.length) : 'مفيش مواعيد'}`, onclick: () => { day = d; view = 'd'; redraw(); } }, h('b', null, +d.slice(8)), l.slice(0, 4).map(o => h('span.ev', { vars: { c: color(o) } }, nm(o.title))), l.length > 4 && h('small', null, `+${l.length - 4}`), colours(l)); }));
  }

  /* ================================================================ one entry */
  function show(o) {
    const e = o.e, g = o.g, a = A(o.academy_id) || g?.academy;
    const d = sheet(o.title, h('div.evhead', { vars: { c: color(o) } }, crest(a), h('div.grow', null, h('p.big', null, o.t ? span(o.t, o.m) : 'طول اليوم'), h('p', null, dayWord(o.day) === longDay(o.day) ? longDay(o.day) : `${dayWord(o.day)}، ${longDay(o.day)}`), place(o) && h('p.under', null, place(o)))),
      e?.rule && h('p.under', null, icon('clock'), ' ', ruleText(e)), e?.alarm != null && h('p.under', null, `التذكير ${ALARMS.find(x => x[0] === String(e.alarm))?.[1] || `قبله بـ ${mins(e.alarm)}`}`), o.was && h('p.under', null, `كانت ${longDay(o.was.day)} ${clock(o.was.t)}`), e?.place && h('p', null, say(e.place)), e?.note && h('p.pre', null, say(e.note)),
      h('div.row', null, o.link && link(o.link, 'btn pri', icon('link'), 'ادخل'),
        e ? [button(o.link ? '' : 'pri', [icon('edit'), 'عدّل'], () => { d.close(); which('التعديل على', o, s => edit({ e, o, scope: s })); }), button('', 'انسخه', () => { d.close(); edit({ copy: e, day: o.day }); }), button('text', 'امسح', () => { d.close(); which('تمسح', o, s => remove(e, o, s), true); })]
          : [can.mark && o.day <= iso() && h('a.btn', { href: `#mark/${g.id}/${o.day}`, cls: o.link ? '' : 'pri', onclick: () => d.close() }, 'سجّل الحضور'), h('a.btn', { href: '#group/' + g.id, onclick: () => d.close() }, 'المجموعة'),
            can.move && [button('', 'انقل الحصة دي', () => { d.close(); moveLesson(o); }), button('text', o.was ? 'رجّعها لميعادها' : 'الغي الحصة دي', () => { d.close(); o.was ? setMove(g, o, undefined, 'رجعت لميعادها') : cancel(g, o); })]])); d.classList.add('small');
  }
  /* one of a row, all from here on, or the whole row? */
  function which(title, o, run, del) {
    if (!o.e.rule) return del ? ask(`تمسح «${o.title}»؟`, `${longDay(o.day)}.`, 'امسح', true).then(y => y && run('all')) : run('all');
    actions(title, [['check', 'الميعاد ده بس', () => run('one')], o.day !== o.e.day && ['lower', 'ده واللي بعده', () => run('next')], ['clock', 'كل المواعيد المتكررة', async () => { if (!del || await ask(`تمسح كل مواعيد «${o.title}»؟`, ruleText(o.e) + '.', 'امسحهم كلهم', true)) return run('all'); }, del ? 'bad' : '']]);
  }
  const endBefore = (e, d) => ({ id: e.id, rule: { ...e.rule, until: shift(d, -1) } });
  async function remove(e, o, scope) {
    if (scope === 'one') put(await api.put('events', { id: e.id, skip: [...e.skip, o.day] }));
    else if (scope === 'next' && o.day > e.day) put(await api.put('events', endBefore(e, o.day)));
    else { await api.del('events', { id: e.id }); const l = data().events, i = l.findIndex(x => x.id === e.id); if (i >= 0) l.splice(i, 1); }
    toast('اتمسح'); redraw();
  }

  /* where there is still room on a day, in the evening if possible */
  const open = d => { const l = look(shift(d, -1), d).filter(o => o.t).map(o => [(num(o.day) - num(d)) * 1440 + toMin(o.t), o.m]), now = d === iso() ? new Date().getHours() * 60 + new Date().getMinutes() : -1; return [19, 21, 17, 15, 13, 11, 9].map(n => n * 60).find(a => a > now && !l.some(([b, m]) => a < b + m && b < a + 120)) ?? 1140; };
  /* what the form starts from: an entry, a copy of one, or an empty place in the calendar */
  function edit({ e, o, scope, copy, day: on, t: from }) {
    const x = e || copy, one = scope === 'one', start = e ? (scope === 'all' ? e.day : o.day) : on, kinds = [...data().academies.map(a => ({ id: a.id, name: [dot(a), belongs(a)] })), { id: '', name: [dot(null), 'شخصي'] }];
    const title = field('اسم الميعاد', { required: true, maxLength: 120, value: x?.title ?? '', list: 'titles', autocomplete: 'off', placeholder: 'A1 مسائي' }); title.append(h('datalist', { id: 'titles' }, [...new Set(data().events.map(v => v.title))].map(v => h('option', { value: v }))));
    const kind = chips('تبع', kinds, [x ? x.academy_id || '' : A(data().events.at(-1)?.academy_id)?.id ?? data().academies.find(a => !a.plain)?.id ?? ''], { one: true }); let chose = !!x, modeChose = !!x;
    const date = field(e && scope === 'all' && e.rule ? 'أول مرة' : 'اليوم', { type: 'date', required: true, value: start }), whole = h('input', { type: 'checkbox', checked: !!x && !x.t }), t0 = x?.t || from || toClock(open(start)), t = field('من', { type: 'time', required: true, value: t0 }), to = field('لحد', { type: 'time', required: true, value: toClock(toMin(t0) + (x?.t ? x.m : 120)) }), times = h('div.two', null, t, to);
    const R = one ? null : x && !copy ? x.rule : null, rep = field('يتكرر', { tag: 'select', options: [['', 'مرة واحدة'], ['w1', 'كل أسبوع'], ['w2', 'كل أسبوعين'], ['d1', 'كل يوم'], ['m1', 'كل شهر'], ['y1', 'كل سنة'], ...(R && !['w1', 'w2', 'd1', 'm1', 'y1'].includes(R.f + R.n) ? [[R.f + R.n, ruleText({ rule: { ...R, until: null }, day: start }).split(':')[0]]] : [])], value: R ? R.f + (R.n || 1) : '' });
    const days = chips('في أيام', SAT.map(d => ({ id: d, name: SHORT[d] })), R?.f === 'w' ? R.d : [dow(start)]), until = field('لحد يوم', { type: 'date', value: R?.until ?? '' }, 'سيبه فاضي لو مفيش نهاية.'); let picked = R?.f === 'w'; days.addEventListener('click', () => { picked = true; });
    const mode = pick('المكان', [['', 'مش محدد'], ['on', 'أونلاين'], ['off', 'أوفلاين']], x?.mode ?? ''), url = field('اللينك', { type: 'url', dir: 'ltr', value: x?.link ?? '', placeholder: 'https://zoom.us/j/…' }), where = field('فين بالظبط', { placeholder: 'العنوان أو القاعة', value: x?.place ?? '', maxLength: 200 });
    const alarm = field('التذكير', { tag: 'select', options: [...ALARMS, ...(x?.alarm != null && !ALARMS.some(v => v[0] === String(x.alarm)) ? [[String(x.alarm), `قبله بـ ${mins(x.alarm)}`]] : [])], value: x ? x.alarm == null ? '' : String(x.alarm) : '30' }), note = field('ملاحظات', { tag: 'textarea', rows: 2, maxLength: 2000, value: x?.note ?? '' }), warn = h('p.clash', { role: 'status', hidden: true });
    const row = () => { const len = whole.checked ? (x && !x.t ? x.m : 1440) : ((toMin(to.value || '00:00') - toMin(t.value || '00:00') + 1440) % 1440) || 1440, f = rep.value; return { title: title.value, academy_id: kind.value[0] || null, day: date.value, t: whole.checked ? null : t.value, m: len, mode: mode.value, link: mode.value === 'off' ? '' : url.value, place: mode.value === 'on' ? '' : where.value, note: note.value, alarm: whole.checked || alarm.value === '' ? null : +alarm.value, skip: scope === 'all' ? e.skip : [],
      rule: f ? { f: f[0], n: +f.slice(1), ...(f[0] === 'w' ? { d: days.value.length ? [...days.value].sort() : [dow(date.value)] } : {}), ...(until.value ? { until: until.value } : {}) } : null }; };
    const face = () => {
      brief.textContent = [MODE[mode.value], url.value && mode.value !== 'off' && 'فيه لينك', !whole.checked && alarm.value !== '' && `تذكير ${alarm.input.selectedOptions[0].text}`].filter(Boolean).join('، ');
      times.hidden = alarm.hidden = whole.checked; t.input.required = to.input.required = !whole.checked; days.hidden = rep.value[0] !== 'w'; until.hidden = !rep.value; rep.hidden = one; url.hidden = mode.value === 'off'; where.hidden = mode.value === 'on';
      if (!date.value || (!whole.checked && !(t.value && to.value))) return; const c = clashes({ ...row(), id: e?.id ?? 'new' }, data()); warn.hidden = !c.length; if (c.length) mount(warn, icon('alert'), h('span', null, 'في نفس الوقت: ', c.slice(0, 3).map((v, i) => [i ? '، ' : '', nm(v.title), ` (${shortDay(v.day)} ${clock(v.t)})`])));
    };
    let len = toMin(to.value) - toMin(t.value); t.input.addEventListener('change', () => { if (t.value) to.value = toClock(toMin(t.value) + (len || 120)); }); to.input.addEventListener('change', () => { len = (toMin(to.value || '00:00') - toMin(t.value || '00:00') + 1440) % 1440; });
    date.input.addEventListener('change', () => { if (!picked && date.value) days.value = [dow(date.value)]; }); kind.addEventListener('click', () => { chose = true; }); mode.addEventListener('click', () => { modeChose = true; });
    title.input.addEventListener('input', () => { const c = readCode(title.value, data().academies); if (!chose && c.academy_id) kind.value = [c.academy_id]; if (!modeChose && c.mode) mode.value = c.mode; face(); });
    const brief = h('small'), rest = h('details', { open: !!(x?.link || x?.place || x?.note) }, h('summary', null, 'اللينك والمكان والتذكير', brief), mode, url, where, alarm, note); rest.addEventListener('invalid', () => { rest.open = true; }, true);
    const f = form(e ? 'احفظ' : 'ضيفه', async () => {
      const r = row(); if (r.rule?.until && r.rule.until < r.day) no('يوم النهاية قبل يوم البداية.'); if (r.link && !/^https?:\/\//i.test(r.link)) { rest.open = true; no('اللينك لازم يبدأ بـ https://'); }
      if (e && (scope === 'all' || (scope === 'next' && o.day === e.day))) put(await api.put('events', { id: e.id, ...r }));
      else {
        put(await api.put('events', { ...r, person_id: me.id }));                // the new one first: if the next step fails there is one too many, never one too few
        if (scope === 'one') put(await api.put('events', { id: e.id, skip: [...e.skip, o.day] })); else if (scope === 'next') put(await api.put('events', endBefore(e, o.day)));
      }
      day = r.day; d.close(); toast(e ? 'اتحفظ' : 'الميعاد اتضاف'); redraw();
    }, title, kind, date, h('label.check', null, whole, h('span', null, 'طول اليوم')), times, warn, rep, days, until, rest);
    f.addEventListener('input', face); f.addEventListener('change', face); f.addEventListener('click', () => setTimeout(face)); face();
    const d = sheet(e ? one ? `عدّل ميعاد ${shortDay(o.day)}` : 'عدّل الميعاد' : copy ? 'نسخة من الميعاد' : 'ميعاد جديد', f);
  }

  /* ---- one lesson of a group goes somewhere else, or does not happen ---- */
  async function setMove(g, o, to, done) {
    const was = o.was || { day: o.day, t: o.t }, old = shift(iso(), -60), rest = (g.moves || []).filter(m => !(m.day === was.day && (m.t || was.t) === was.t) && m.day > old);
    await saveGroup(g, to === undefined ? rest : [...rest, { ...was, to }]); toast(done); redraw();
  }
  async function cancel(g, o) {
    if (!await ask('تلغي الحصة دي؟', `${g.name}، ${longDay(o.day)} ${clock(o.t)}. هتختفي من عند الطلبة والانستراكتور.`, 'الغيها', true)) return;
    try { await setMove(g, o, null, 'الحصة اتلغت'); tell?.(g, `حصة ${longDay(o.day)} ${clock(o.t)} اتلغت.`, o.day); } catch (x) { toast(errText(x), true); }
  }
  function moveLesson(o) {
    const on = field('اليوم الجديد', { type: 'date', required: true, value: o.day, min: shift(iso(), -7) }), t = field('الساعة', { type: 'time', required: true, value: o.t }), m = field('دقيقة', { type: 'number', min: 10, max: 720, step: 5, value: o.m, inputMode: 'numeric' });
    const d = sheet('انقل الحصة', h('p', null, `${o.title}، ${longDay(o.day)} ${clock(o.t)}.`), form('انقلها', async () => { await setMove(o.g, o, { day: on.value, t: t.value, m: +m.value || 120 }, 'الحصة اتنقلت'); d.close(); tell?.(o.g, `حصة ${longDay(o.day)} ${clock(o.t)} اتنقلت لـ ${longDay(on.value)} ${clock(t.value)}.`, [o.day, on.value].sort()[1]); }, on, h('div.two', null, t, m))); d.classList.add('small');
  }

  /* ================================================================ bringing a calendar in */
  function bringIn() {
    const out = h('div'), file = h('input', { type: 'file', accept: '.ics,.zip,text/calendar', hidden: true, onchange: async () => { const x = file.files[0]; file.value = ''; if (!x) return; try { review(await readIcs(x)); } catch (er) { console.error(er); toast('مقدرتش أقرا الملف. لازم يكون ملف تقويم (ics أو zip).', true); } } });
    const d = sheet('هات مواعيدك', h('p', null, 'من جوجل كالندر أو أي تقويم تاني:'), h('ol.how', null, ['على الكمبيوتر افتح جوجل كالندر، ودوس علامة الترس وبعدها «الإعدادات».', 'من «الاستيراد والتصدير» دوس «تصدير». هينزل ملف ZIP.', 'اختار الملف هنا زي ما هو.'].map(t => h('li', null, t))), h('div.row', null, button('pri', [icon('up'), 'اختار الملف'], () => file.click()), file), out);
    function review(found) {
      const list = fromIcs(found, data().academies, iso()), rows = list.map(r => ({ r, on: h('input', { type: 'checkbox', checked: true }), known: data().events.some(v => v.uid === r.uid) }));
      if (!rows.length) { mount(out, h('p.note', null, 'مفيش مواعيد جاية في الملف ده.')); return; }
      for (const x of rows) if (x.known) { x.on.checked = false; x.on.disabled = true; }
      mount(out, h('p.big', null, `لقيت ${W.event(rows.length)}`), list.lost > 0 && h('p.note', null, `فيه ${W.event(list.lost)} بتكرار مختلف (زي «تاني اتنين في الشهر») مش هتيجي. ضيفها بإيدك.`), h('ul.ticks', null, rows.map(x => h('li', null, h('label', null, x.on, dot(A(x.r.academy_id)), h('span.grow', null, nm(x.r.title), h('small', null, [x.r.rule ? ruleText(x.r) : longDay(x.r.day), x.r.t && clock(x.r.t), x.known && 'موجود عندك'].filter(Boolean).join('، '))))))),
        doer('pri wide', 'ضيفهم للتقويم', async () => {
          const take = rows.filter(x => x.on.checked && !x.known).map(x => ({ ...x.r, person_id: me.id })); if (!take.length) { toast('علّم على ميعاد واحد على الأقل.', true); return; }
          for (let i = 0; i < take.length; i += 200) for (const v of await api.many('events', take.slice(i, i + 200), 'person_id,uid')) put(v);
          d.close(); toast(`اتضاف ${W.event(take.length)}`); redraw();
        })); out.scrollIntoView({ block: 'nearest' });
    }
  }

  /* lessons of today for the first page: his own and those of the groups */
  const today = () => { const now = iso(); return look(now, now).filter(o => o.day === now && o.t && o.academy_id); };
  /* the week as a street for the first page: the more lessons a day has, the more windows are lit; what is still to come stays dark */
  function street() {
    const now = iso(), from = weekOf(now), list = look(from, shift(from, 6)).filter(o => o.t && o.academy_id && o.day >= from), top = Math.max(3, ...Array.from({ length: 7 }, (_, i) => list.filter(o => o.day === shift(from, i)).length)), n = l => l.reduce((a, o) => a + o.m, 0);
    const days = Array.from({ length: 7 }, (_, i) => { const d = shift(from, i), l = list.filter(o => o.day === d); return { t: weekHouses[dow(d)], name: longDay(d), lit: l.length / top, now: d === now, later: d > now, sub: l.length || '', tell: l.length ? listed(l.slice(0, 4).map(o => `${o.title} ${clock(o.t)}`)) + (l.length > 4 ? ` و${l.length - 4} كمان` : '') : 'مفيش حصص' }; });
    return { days, label: 'حصص الأسبوع ده', line: list.length ? ['الأسبوع ده: ', h('b', null, W.session(list.length)), `، ${hours(n(list))}.`] : 'الأسبوع ده لسه من غير حصص.' };
  }
  return { page, today, street, show, edit, color, place };
}
