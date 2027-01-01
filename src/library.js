/* The library of the office: courses, their units, their files, and bringing in a lot at once. */
import { $, h, mount, button, doer, field, form, chips, sheet, ask, actions, tag, icon, toast, errText, no, nm, say, W, mins, bytes, ago, meter, natural, iso, longDay } from './ui.js';
import { shelved } from './shelf.js';
import { LANG, tile, sign, kindOf, ext, units, locked, inOrder, byLevel, courseCard, best, mistakes, ranked, readCourse, pupilsOf } from './shared.js';
import { cover } from './covers.js';
import { DAY, at as noon } from './ui.js';
import { gather, dropped, describe, guessCourse, unitKey } from './intake.js';

const LEVELS = ['A0', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'], MAX = 50 * 1048576, ROOM = 1073741824;
const newId = () => Math.random().toString(36).slice(2, 8).padEnd(6, '0');

export function library(X) {
  const { api, redraw, go, openFile, back, gone, put, drop, sum, az, P, G, A } = X, S = () => X.S;
  const C = id => S().courses.find(c => c.id === id), F = id => S().files.find(f => f.id === id), inside = id => S().files.filter(f => f.course_id === id), loose = () => inOrder(S().files.filter(f => !C(f.course_id)));
  const openGroups = keep => S().groups.filter(g => g.open || keep?.includes(g.id)).sort(az);
  /* everybody it is for: kinds of accounts, groups, single students */
  const reached = x => [...(x.academies || []).map(A).filter(Boolean).map(pupilsOf), ...x.groups.map(G).filter(Boolean).map(g => g.name), x.people?.length > 0 && `${W.student(x.people.length)} لوحدهم`].filter(Boolean);
  const openTo = x => x.audience === 'staff' ? 'الانستراكتورز بس' : x.audience === 'all' ? 'كل الطلبة' : reached(x).join('، ') || 'مش مفتوح لحد', shut = c => c.audience === 'groups' && !reached(c).length;
  const whoTags = c => c.audience === 'groups' && !shut(c) ? reached(c).map(t => tag(nm(t))) : tag(openTo(c), shut(c) ? 'wait' : '');
  const seenBy = f => f.audience === 'staff' ? 'الانستراكتورز بس' : openTo(C(f.course_id) || f);
  const opened = f => S().study.filter(s => s.file_id === f.id && s.opens).length;
  const unitName = f => C(f.course_id)?.units.find(u => u.id === f.unit)?.t;

  /* who may see it: everybody, some kinds of students, some groups, or the instructors only */
  const whom = (x, label = 'مين يشوفه', hint) => chips(label, [{ id: 'all', name: 'كل الطلبة' }, ...X.kinds(...(x?.academies || [])).map(a => ({ id: 'a:' + a.id, name: nm(pupilsOf(a)) })), ...openGroups(x?.groups).map(g => ({ id: g.id, name: nm(g.name) })), { id: 'staff', name: 'الانستراكتورز بس' }], x ? (x.audience === 'groups' ? [...(x.academies || []).map(a => 'a:' + a), ...x.groups] : [x.audience]) : ['all'], { solo: ['all', 'staff'], hint });
  const reach = (c, none) => { const v = c.value, a = v.filter(x => x.startsWith('a:')).map(x => x.slice(2)); if (!v.length && !none) no('اختار مين يشوفه.'); return v[0] === 'all' || v[0] === 'staff' ? { audience: v[0], groups: [], academies: [] } : { audience: 'groups', groups: v.filter(x => !x.startsWith('a:')), academies: a }; };
  async function tie(table, key, id, groups, had = []) {
    if (groups.length === had.length && groups.every(g => had.includes(g))) return;
    if (had.length) await api.del(table, { [key]: id });
    await api.many(table, groups.map(group_id => ({ [key]: id, group_id })), `${key},group_id`);
  }

  /* ================================================================ courses */
  function editCourse(c, preset = {}) {
    const like = () => openGroups().filter(g => g.lang === lang.value && g.level === level.value).map(g => g.id);
    const lang = field('اللغة', { tag: 'select', options: Object.entries(LANG), value: c?.lang ?? preset.lang ?? 'nl' }), level = field('المستوى', { tag: 'select', options: LEVELS.map(x => [x, x]), value: c?.level ?? preset.level ?? 'A1' });
    const title = field('اسم الكورس', { required: true, maxLength: 80, value: c?.title ?? `${LANG[lang.value]} ${level.value}` }), about = field('وصف صغير', { maxLength: 500, value: c?.about ?? '', placeholder: 'اختياري' });
    const who = whom(c ?? { audience: 'groups', groups: like() }, 'مين يفتح الكورس', 'لو مخترتش حد، الكورس هيفضل مقفول. وتقدر تفتحه لطالب واحد من صفحته.');
    const list = !c && field('الوحدات، كل سطر وحدة', { tag: 'textarea', rows: 4, value: '', placeholder: 'Thema 1: Hallo\nThema 2: De school' }, 'تقدر تسيبها فاضية. لما ترفع ملفات باسم الوحدة بتتعمل لوحدها.');
    let named = !!c, chosen = !!c; title.input.addEventListener('input', () => { named = true; }); who.addEventListener('click', () => { chosen = true; });
    const follow = () => { if (!named) title.value = `${LANG[lang.value]} ${level.value}`; if (!chosen) who.value = like(); };
    lang.input.addEventListener('change', follow); level.input.addEventListener('change', follow);
    const d = sheet(c ? 'عدّل الكورس' : 'كورس جديد', form(c ? 'احفظ' : 'اعمل الكورس', async () => {
      const r = reach(who, true), row = put(S().courses, { groups: c?.groups || [], people: c?.people || [], ...await api.put('courses', { ...(c ? { id: c.id } : { units: lines(list.value) }), title: title.value, lang: lang.value, level: level.value, about: about.value, audience: r.audience, academies: r.academies }) });
      await tie('course_groups', 'course_id', row.id, r.groups, row.groups); row.groups = r.groups;
      d.close(); toast(c ? 'اتحفظ' : 'الكورس اتعمل'); c ? redraw() : go('course/' + row.id);
    }, h('div.two', null, lang, level), title, who, list, list && h('div.row', null, button('sm', '8 وحدات باسم Thema', () => { list.value = Array.from({ length: 8 }, (_, i) => `Thema ${i + 1}`).join('\n'); })), about));
  }
  const lines = t => [...new Set(t.split('\n').map(x => x.replace(/\s+/g, ' ').trim().slice(0, 80)).filter(Boolean))].slice(0, 60).map(t => ({ id: newId(), t }));
  const saveUnits = async (c, list) => { const { units } = await api.put('courses', { id: c.id, units: list }); c.units = units; put(S().courses, { id: c.id, units }); };
  function editUnit(c, u) {
    const t = field('اسم الوحدة', { required: true, maxLength: 80, value: u?.t ?? '', placeholder: 'Thema 1: Hallo' });
    const d = sheet(u ? 'غيّر اسم الوحدة' : 'وحدة جديدة', form(u ? 'احفظ' : 'ضيفها', async () => { await saveUnits(c, u ? c.units.map(x => x.id === u.id ? { ...x, t: t.value } : x) : [...c.units, { id: newId(), t: t.value }]); d.close(); toast(u ? 'اتحفظ' : 'الوحدة اتضافت'); redraw(); }, t)); d.classList.add('small');
  }
  /* on which day every unit opens for the students; one rhythm for all of them, or a day of its own for each */
  function plan(c) {
    const first = field('أول وحدة تفتح يوم', { type: 'date', value: c.units.find(u => u.on)?.on || iso() }), pace = field('وبعدها', { tag: 'select', options: [['7', 'وحدة كل أسبوع'], ['14', 'وحدة كل أسبوعين'], ['3', 'وحدة كل 3 أيام'], ['1', 'وحدة كل يوم']], value: '7' });
    const days = c.units.map(u => field(u.t, { type: 'date', value: u.on || '' }));
    const fill = () => { if (first.value) days.forEach((d, i) => { d.value = iso(+noon(first.value) + i * pace.value * DAY); }); };
    const d = sheet('مواعيد الفتح', form('احفظ المواعيد', async () => {
      await saveUnits(c, c.units.map((u, i) => { const { on, ...x } = u; return days[i].value ? { ...x, on: days[i].value } : x; })); d.close(); toast('المواعيد اتحفظت'); redraw();
    }, h('p.under', null, 'الطالب بيشوف الوحدة ويوم فتحها، ومبيقدرش يفتحها قبله. الانستراكتورز بيشوفوا كله.'), h('div.two', null, first, pace), h('div.row', null, button('sm', 'وزّع المواعيد', fill), button('sm', 'افتح الكل دلوقتي', () => days.forEach(x => { x.value = ''; }))), ...days));
  }
  const moveUnit = async (c, i, by) => { const l = [...c.units]; [l[i], l[i + by]] = [l[i + by], l[i]]; await saveUnits(c, l); redraw(); };
  async function dropUnit(c, u, n) {
    if (n && !await ask(`تمسح «${u.t}»؟`, `الملفات اللي جواها (${n}) هتفضل في الكورس تحت «ملفات عامة».`, 'امسح الوحدة', true)) return;
    await saveUnits(c, c.units.filter(x => x.id !== u.id)); toast('الوحدة اتمسحت'); redraw();
  }
  async function dropCourse(c) {
    const fs = inside(c.id);
    if (!await ask(`تمسح «${c.title}»؟`, fs.length ? `الكورس هيتمسح وجواه ${W.file(fs.length)} ونتايج الطلبة فيهم، ومش هينفع يرجعوا. لو عايز تقفله بس، دوس «اخفيه».` : 'الكورس فاضي وهيتمسح.', 'امسح نهائي', true)) return;
    await api.del('courses', { id: c.id }); await api.unstore(fs.map(f => f.path).filter(Boolean)).catch(() => {});
    const ids = new Set(fs.map(f => f.id)); drop(S().courses, x => x.id === c.id); drop(S().files, f => ids.has(f.id)); drop(S().study, s => ids.has(s.file_id)); toast('الكورس اتمسح'); go('library');
  }
  const toggleCourse = async c => { c = put(S().courses, await api.put('courses', { id: c.id, shown: !c.shown })); toast(c.shown ? 'الكورس ظهر للطلبة' : 'الكورس اتخفى'); redraw(); };

  /* ---- choosing files ---- */
  let aim = {};                                                        // the inputs hang outside the page, so they stay when it is drawn again while the phone shows its files
  const intake = more => { const i = h('input', { type: 'file', multiple: true, hidden: true, ...more, onchange: () => { const l = [...i.files]; i.value = ''; if (l.length) bring(l, aim); } }); return i; };
  $('#intake')?.remove(); const single = intake(), whole = intake({ webkitdirectory: true }); document.body.append(h('div', { id: 'intake', hidden: true }, single, whole));
  const choose = (at, i = single) => { aim = at; i.click(); };
  const picker = (cls, text, at) => button(cls, [icon('up'), text], () => choose(at));
  const folderPicker = at => !matchMedia('(pointer:coarse)').matches && 'webkitdirectory' in whole && button('', [icon('folder'), 'ارفع فولدر'], () => choose(at, whole));
  const zone = (box, at) => {
    box.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); e.stopPropagation(); box.classList.add('over'); } });
    box.addEventListener('dragleave', e => { if (!box.contains(e.relatedTarget)) box.classList.remove('over'); });
    box.addEventListener('drop', async e => { e.preventDefault(); e.stopPropagation(); box.classList.remove('over'); document.querySelectorAll('.over').forEach(x => x.classList.remove('over')); const l = await dropped(e.dataTransfer); if (l.length) bring(l, at); });
    return box;
  };

  /* ================================================================ pages */
  let find = '';
  function page() {
    const list = [...S().courses].sort(byLevel), out = loose(), used = sum(S().files, f => f.size), box = h('div');
    const rows = (l, where) => h('ul.list', null, l.map(f => row(f, where?.(f))));
    const fill = () => {
      const q = find.trim().toLowerCase();
      if (q) { const l = S().files.filter(f => [f.title, f.name, C(f.course_id)?.title, unitName(f)].join(' ').toLowerCase().includes(q)).sort((a, b) => natural(a.title, b.title)); mount(box, l.length ? rows(l.slice(0, 80), f => [C(f.course_id)?.title, unitName(f)].filter(Boolean).join('، ')) : h('p.empty', null, 'مفيش ملف بالاسم ده.')); return; }
      mount(box, list.length > 0 && shelved(X.me.id, list, c => { const n = inside(c.id).length; return courseCard(c, [n ? W.file(n) : 'لسه فاضي', c.units.length && W.unit(c.units.length)].filter(Boolean).join('، '), h('span.tags', null, whoTags(c), !c.shown && tag('مخفي', 'wait'))); }, redraw, { office: true }),
        out.length > 0 && h('section', null, h('div.head', null, h('h2', null, list.length ? 'ملفات بره الكورسات' : 'ملفاتك'), list.length > 0 && button('sm', 'انقلهم لكورس', () => move(out))), rows(out)));
    };
    fill();
    return zone(h('div.drop', null, h('div.head', null, h('h1', null, 'المكتبة'), picker('pri', 'ارفع ملفات', {}), folderPicker({}), button('', [icon('plus'), 'كورس جديد'], () => editCourse()), button('', [icon('link'), 'ضيف لينك'], () => editLink())),
      !list.length && !S().files.length ? start() : [S().files.length > 5 && field('دوّر في كل الملفات', { type: 'search', sign: 'search', value: find, placeholder: 'اسم الملف أو الوحدة', oninput: e => { find = e.target.value; fill(); } }), box,
        h('div.room', null, h('p', null, `المساحة: ${bytes(used)} من 1 جيجا`), meter(Math.min(used, ROOM), ROOM, 'المساحة المستخدمة'))]), {});
  }
  const start = () => [h('p.lead', null, 'كل كورس جواه وحدات، وكل وحدة جواها ملفاتها. ابدأ بكورس جاهز وسمّيه زي ما تحب:'),
    h('div.start', null, [['nl', 'A1'], ['nl', 'A2'], ['nl', 'B1'], ['de', 'A1']].map(([l, v]) => h('button', { type: 'button', onclick: () => editCourse(null, { lang: l, level: v }) }, tile(v), h('b', null, `${LANG[l]} ${v}`)))),
    h('div.tip', null, icon('folder'), h('p', null, h('b', null, 'عندك شغل كتير؟'), ' ارفعه كله مرة واحدة، أو في ملف ZIP. الملف اللي في اسمه Thema 2 أو Les 3 بيروح لوحدته لوحده.'))];
  function row(f, where) {
    const n = opened(f);
    return h('li', null, h('a.item', { href: '#file/' + f.id }, sign(f), h('span.grow', null, h('b', null, nm(f.title)), h('small', null, [where, kindOf(f), n && `فتحه ${W.student(n)}`].filter(Boolean).map((x, i) => [i ? '، ' : '', nm(x)]))), f.audience === 'staff' && tag([icon('lock'), 'للانستراكتورز'], 'lock'), !f.shown && tag('مخفي', 'wait'), icon('next')));
  }

  /* ---- one course; `tidy` is the mode in which files are ticked and moved ---- */
  let tidy = null; const folded = {};
  function course(id) {
    const c = C(id); if (!c) return gone(); if (tidy?.course !== id) tidy = null;
    const list = units(c, S().files), shown = c.units.length ? list : list.length ? list : [], all = inside(id), on = tidy?.on;
    if (on) for (const x of [...on]) if (!all.some(f => f.id === x)) on.delete(x);
    const block = (u, i) => {
      const key = id + u.id, real = !!u.id, at = { course: id, unit: u.id }, files = u.files;
      const body = files.length ? h('ul.list', null, files.map((f, k) => tidy ? tidyRow(files, f, k) : row(f))) : h('div.hole', null, h('p', null, 'الوحدة لسه فاضية.'), picker('sm', 'ارفع ملفاتها', at));
      if (!real && !c.units.length) return zone(h('div', null, body), at);
      return zone(h('div.shelf', null, real && h('button.icon', { type: 'button', 'aria-label': `خيارات ${u.t}`, onclick: () => unitMenu(c, u, i, at) }, icon('more')),
        h('details.unit', { open: folded[key] ?? true, ontoggle: e => { folded[key] = e.target.open; } }, h('summary', null, h('h2', null, nm(u.t)), locked(u) && tag(`هتفتح ${longDay(u.on)}`, 'wait'), h('span.much', null, files.length ? W.file(files.length) : 'فاضية')), body)), at);
    };
    return zone(h('div.drop', null, back('library', 'المكتبة'),
      h('div.hero', { cls: document.documentElement.dataset.look ? 'chero' : '' }, document.documentElement.dataset.look ? h('span.cov', null, cover(c, { tag: false })) : tile(c.level), h('div.grow', null, h('h1', null, nm(c.title)), h('p.under', null, [LANG[c.lang], c.units.length && W.unit(c.units.length), W.file(all.length)].filter(Boolean).join('، ')), !shut(c) && h('p.under', null, 'مفتوح لـ: ', nm(openTo(c))), !c.shown && h('p', null, tag('مخفي عن الكل', 'wait')))),
      c.about && h('p.under', null, say(c.about)),
      c.shown && shut(c) && h('div.notice', null, icon('lock'), h('p.grow', null, 'الكورس لسه مقفول، ومفيش طالب شايفه.'), button('pri sm', 'اختار مين يفتحه', () => editCourse(c))),
      h('div.row', null, picker('pri', 'ارفع ملفات', { course: id }), folderPicker({ course: id }), button('', [icon('plus'), 'وحدة'], () => editUnit(c)), button('', [icon('link'), 'لينك'], () => editLink({ course: id })), c.units.length > 1 && button('', [icon('calendar'), 'مواعيد الفتح'], () => plan(c)),
        all.length > 0 && button('', tidy ? 'خلصت الترتيب' : 'رتّب وانقل', () => { tidy = tidy ? null : { course: id, on: new Set() }; redraw(); }),
        h('button.btn.square', { type: 'button', 'aria-label': 'خيارات الكورس', onclick: () => actions(c.title, [['edit', 'عدّل الكورس ومين يفتحه', () => editCourse(c)], ['eye', c.shown ? 'اخفيه عن الكل' : 'اظهره', () => toggleCourse(c)], ['trash', 'امسح الكورس', () => dropCourse(c), 'bad']]) }, icon('more'))),
      !shown.length ? h('div.hole.big', null, h('p', null, 'الكورس جاهز. ارفع ملفاته، والملف اللي في اسمه Thema 1 أو Les 1 هيعمل وحدته لوحده.'), picker('pri', 'اختار الملفات', { course: id })) : shown.map(block),
      tidy && h('div.stick.bulk', null, h('p', null, on.size ? `متحدد ${W.file(on.size)}` : 'علّم على الملفات، أو رتبها بالأسهم'), on.size > 0 && h('div.row', null, button('pri sm', 'انقل', () => move([...on].map(F))), doer('sm', 'اخفي', () => patch([...on], { shown: false }, 'اتخفوا')), doer('sm', 'اظهر', () => patch([...on], { shown: true }, 'ظهروا')), doer('sm', 'للانستراكتورز بس', () => patch([...on], { audience: 'staff' }, 'اتقفلوا على الانستراكتورز')), button('sm bad', 'امسح', () => dropFiles([...on].map(F)).then(ok => ok && redraw()))))), { course: id });
  }
  function unitMenu(c, u, i, at) {
    const n = inside(c.id).filter(f => f.unit === u.id).length;
    actions(u.t, [['up', 'ارفع ملفات هنا', () => choose(at)], ['link', 'ضيف لينك هنا', () => editLink(at)], ['edit', 'غيّر الاسم', () => editUnit(c, u)], i > 0 && ['higher', 'قدّمها', () => moveUnit(c, i, -1)], i < c.units.length - 1 && ['lower', 'أخّرها', () => moveUnit(c, i, 1)], ['trash', 'امسح الوحدة', () => dropUnit(c, u, n), 'bad']]);
  }
  function tidyRow(list, f, k) {
    const shift = by => async () => { const l = [...list]; [l[k], l[k + by]] = [l[k + by], l[k]]; l.forEach((x, i) => { F(x.id).pos = i + 1; }); redraw(); try { await api.arrange(l.map(x => x.id)); } catch (e) { toast(errText(e), true); } };
    return h('li.file', null, h('label.grow', null, h('input', { type: 'checkbox', checked: tidy.on.has(f.id), onchange: e => { e.target.checked ? tidy.on.add(f.id) : tidy.on.delete(f.id); redraw(); } }), sign(f), h('b', null, nm(f.title))), f.audience === 'staff' && tag([icon('lock')], 'lock'), !f.shown && tag('مخفي', 'wait'),
      h('button.icon', { type: 'button', disabled: !k, 'aria-label': `قدّم ${f.title}`, onclick: shift(-1) }, icon('higher')), h('button.icon', { type: 'button', disabled: k === list.length - 1, 'aria-label': `أخّر ${f.title}`, onclick: shift(1) }, icon('lower')));
  }
  async function patch(ids, row, done) { for (const r of await api.patch('files', ids, row)) put(S().files, r); tidy?.on.clear(); toast(done); redraw(); }
  async function dropFiles(fs) {
    if (!await ask(fs.length === 1 ? `تمسح «${fs[0].title}»؟` : `تمسح ${W.file(fs.length)}؟`, 'هيختفوا من عند الكل ومعاهم نتايج الطلبة فيهم، ومش هينفع يرجعوا.', 'امسح نهائي', true)) return;
    const ids = fs.map(f => f.id);
    try { await api.del('files', { id: ids }); await api.unstore(fs.map(f => f.path).filter(Boolean)).catch(() => {}); } catch (e) { toast(errText(e), true); return; }
    drop(S().files, f => ids.includes(f.id)); drop(S().study, s => ids.includes(s.file_id)); tidy?.on.clear(); toast('اتمسح'); return true;
  }

  /* ---- where does it go? a course and a unit, both can be made on the spot ---- */
  function target(at = {}, { guess, auto, none = true } = {}) {
    const list = [...S().courses].sort(byLevel), same = guess && (guess.title ? list.find(c => c.title.toLowerCase() === guess.title.toLowerCase()) : list.length === 1 ? list[0] : list.find(c => c.level === guess.level && c.lang === guess.lang)), first = at.course ?? same?.id ?? (guess ? 'new' : list.length === 1 ? list[0].id : none ? '' : 'new');
    const course = field('الكورس', { tag: 'select', options: [...list.map(c => [c.id, c.title]), ['new', '+ كورس جديد'], ...(none ? [['', 'من غير كورس']] : [])], value: first });
    const title = field('اسم الكورس الجديد', { maxLength: 80, value: guess ? guess.title || `${LANG[guess.lang]} ${guess.level}` : '' }), unit = field('الوحدة', { tag: 'select', options: [] }), name = field('اسم الوحدة الجديدة', { maxLength: 80, placeholder: 'Thema 1: Hallo' });
    const e = h('div.target', null, h('div.two', null, course, unit), title, name);
    const turn = reset => {
      const c = C(course.value), opts = [...(auto ? [['auto', 'حسب اسم الملف أو الفولدر']] : []), ...(c?.units || []).map(u => [u.id, u.t]), ['new', '+ وحدة جديدة'], ['', 'من غير وحدة']], was = unit.input.value;
      if (reset) { mount(unit.input, opts.map(([v, t]) => h('option', { value: v }, t))); unit.input.value = at.unit !== undefined && c?.id === at.course ? at.unit : auto ? 'auto' : opts.some(o => o[0] === was) ? was : ''; }
      title.hidden = course.value !== 'new'; unit.hidden = !course.value; name.hidden = unit.hidden || unit.value !== 'new'; e.dispatchEvent(new CustomEvent('turn'));
    };
    course.input.addEventListener('change', () => turn(true)); unit.input.addEventListener('change', () => turn()); turn(true);
    e.course = course; e.unit = unit;
    /* makes what has to be made and answers where each file goes */
    e.settle = async (found = []) => {
      if (!course.value) return { course: null, of: () => '' };
      if (course.value === 'new' && !title.value) no('اكتب اسم الكورس الجديد.');
      if (unit.value === 'new' && !name.value) no('اكتب اسم الوحدة الجديدة.');
      let c = C(course.value);
      if (!c) {
        const g = { lang: 'nl', level: 'A1', ...guess, ...readCourse(title.value) }, to = openGroups().filter(x => x.lang === g.lang && x.level === g.level).map(x => x.id);
        c = put(S().courses, { ...await api.put('courses', { title: title.value, lang: g.lang, level: g.level, units: [], audience: 'groups' }), groups: [], people: [] });
        await tie('course_groups', 'course_id', c.id, to); c.groups = to; course.input.prepend(h('option', { value: c.id }, c.title)); course.input.value = c.id;
      }
      const want = unit.value === 'new' ? [name.value] : unit.value === 'auto' ? [...new Set(found.filter(Boolean))].sort(natural) : [], add = want.filter((t, i) => !c.units.some(u => unitKey(u.t) === unitKey(t)) && want.findIndex(x => unitKey(x) === unitKey(t)) === i).map(t => ({ id: newId(), t }));
      if (add.length) await saveUnits(c, [...c.units, ...add]);
      const by = t => c.units.find(u => unitKey(u.t) === unitKey(t))?.id || '';
      return { course: c, of: t => unit.value === 'auto' ? t ? by(t) : '' : unit.value === 'new' ? by(name.value) : unit.value };
    };
    return e;
  }
  const lastPos = (course_id, unit) => Math.max(0, ...S().files.filter(f => (f.course_id || null) === (course_id || null) && f.unit === unit).map(f => f.pos || 0));
  function move(fs) {
    const t = target({ course: fs[0]?.course_id || undefined, unit: fs[0]?.unit }, { guess: fs[0]?.course_id ? null : guessCourse(fs.map(f => ({ dir: '', file: f, title: f.title }))) });
    const d = sheet(fs.length === 1 ? 'انقل الملف' : `انقل ${W.file(fs.length)}`, form('انقل', async () => {
      const r = await t.settle(), unit = r.of(''); let pos = lastPos(r.course?.id, unit);
      for (const x of await api.patch('files', fs.map(f => f.id), { course_id: r.course?.id ?? null, unit, pos: pos + 1 })) put(S().files, x);
      tidy?.on.clear(); d.close(); toast('اتنقل'); r.course ? go('course/' + r.course.id) : go('library');
    }, t));
  }

  /* ================================================================ bringing files in */
  async function bring(list, at = {}) {
    let items, root; try { const found = await gather(list); root = found.root; items = await describe(found); } catch (e) { console.error(e); toast(e.code === 'zip' ? 'ملف الـ ZIP مفتحش. فكّه وارفع الملفات نفسها.' : errText(e), true); return; }
    if (!items.length) { toast('مفيش ملفات تترفع.', true); return; }
    const auto = items.some(x => x.unit) && at.unit === undefined, t = target(at, { guess: guessCourse(items, root), auto }), who = whom(), staff = h('input', { type: 'checkbox' }), only = h('label.check', null, staff, h('span', null, 'للانستراكتورز بس', h('small', null, 'زي الإجابات وخطط الشرح. الطلبة مش هيشوفوها.')));
    const rows = items.map(x => {
      const r = { ...x, big: x.file.size > MAX, name: h('input', { value: x.title, maxLength: 160, required: true, 'aria-label': `اسم ${x.file.name}` }), bar: h('i'), say: h('small'), on: h('input', { type: 'checkbox', checked: true, 'aria-label': `ارفع ${x.file.name}` }) };
      r.twin = S().files.some(f => f.name === x.file.name && f.size === x.file.size); if (r.big || r.twin) r.on.checked = false; if (r.big) r.on.disabled = true;
      r.el = h('li.up', null, r.on, sign({ kind: /^html?$/.test(ext(x.file.name)) ? 'html' : 'file', name: x.file.name }), h('div.grow', null, r.name, r.say), h('div.bar', { 'aria-hidden': 'true' }, r.bar)); return r;
    });
    const total = h('p.total', { role: 'status' }), face = () => {
      for (const r of rows) if (!r.state) mount(r.say, bytes(r.file.size), r.big ? h('span.warn', null, '، أكبر من 50 ميجا. ارفعه على YouTube أو Drive وضيفه كلينك') : r.twin ? h('span.warn', null, '، مرفوع قبل كده') : t.course.value && t.unit.value === 'auto' ? ['، ', r.unit ? nm(r.unit) : 'من غير وحدة'] : null, r.needs?.length > 0 && h('span.warn', null, '، بيستخدم ملفات بره الصفحة ومش هتظهر: ', nm(r.needs.slice(0, 2).map(x => x.split('/').at(-1)).join(', '))));
      const take = rows.filter(r => r.on.checked && r.state !== 'ok'); mount(total, take.length ? `هيترفع ${W.file(take.length)}، ${bytes(sum(take, r => r.file.size))}` : 'مفيش ملفات متعلّم عليها', sum(S().files, f => f.size) + sum(take, r => r.file.size) > ROOM && h('span.warn', null, '. ده أكتر من المساحة الباقية')); who.hidden = !!t.course.value; only.hidden = !t.course.value;
    };
    t.addEventListener('turn', face); rows.forEach(r => r.on.addEventListener('change', face)); face();
    let working = false, count = 0, halt; const stay = e => { e.preventDefault(); }, sure = h('div.halt', { hidden: true }, h('p', null, 'توقف الرفع؟ اللي اترفع هيفضل محفوظ.'), h('div.row', null, button('pri sm', 'كمّل رفع', () => { sure.hidden = true; }), button('sm', 'وقّف', () => halt.abort())));
    const f = form('ارفع', async () => {
      const take = rows.filter(r => r.on.checked && r.state !== 'ok'); if (!take.length) no('علّم على ملف واحد على الأقل.');
      const open = t.course.value ? { audience: staff.checked ? 'staff' : 'all', groups: [], academies: [] } : reach(who), dest = await t.settle(take.map(r => r.unit)), next = {};
      for (const r of take) { r.to = dest.of(r.unit); next[r.to] ??= lastPos(dest.course?.id, r.to); r.pos = ++next[r.to]; r.state = 'wait'; r.el.classList.remove('failed'); }
      working = true; halt = new AbortController(); d.classList.add('busy'); addEventListener('beforeunload', stay); let awake; navigator.wakeLock?.request('screen').then(l => { awake = l; }).catch(() => {});
      const tell = () => mount(total, `اترفع ${take.filter(r => r.state === 'ok').length} من ${take.length}`, meter(sum(take, r => r.state === 'ok' ? r.file.size : (r.part || 0) * r.file.size), sum(take, r => r.file.size), 'تقدم الرفع')); tell();
      const lost = [], queue = [...take], one = async r => {
        const e = ext(r.file.name), html = /^html?$/.test(e), path = `${crypto.randomUUID()}${e ? '.' + e : ''}`; r.state = 'going'; r.el.classList.add('going');
        try {
          await api.upload(r.file, path, p => { r.part = p; r.bar.style.setProperty('--v', p); tell(); }, halt.signal).catch(x => { lost.push(path); throw x; });
          let f; try { f = await api.put('files', { kind: html ? 'html' : 'file', title: r.name.value.trim() || r.title, path, name: r.file.name, mime: r.file.type, size: r.file.size, audience: open.audience, academies: open.academies, course_id: dest.course?.id ?? null, unit: r.to, pos: r.pos }); if (open.groups.length) await tie('file_groups', 'file_id', f.id, open.groups); }
          catch (x) { if (f) await api.del('files', { id: f.id }).catch(() => {}); await api.unstore([path]).catch(() => {}); throw x; }        // half a file is no file
          S().files.push({ ...f, groups: open.groups });
          r.state = 'ok'; count++; r.el.classList.add('ok'); r.on.disabled = r.name.disabled = true;
        } catch (x) { console.error(x); r.state = 'failed'; r.part = 0; r.el.classList.remove('going'); r.el.classList.add('failed'); mount(r.say, h('span.warn', null, errText(x))); }
        tell();
      };
      await Promise.all(Array.from({ length: 3 }, async () => { for (let r; !halt.signal.aborted && (r = queue.shift());) await one(r); }));
      if (lost.length) setTimeout(() => api.unstore(lost).catch(() => {}), 3000);      // broken off here, but it may have arrived there
      working = false; sure.hidden = true; d.classList.remove('busy'); removeEventListener('beforeunload', stay); awake?.release().catch(() => {});
      const end = say => { const n = count, here = d.isConnected; count = 0; d.close(); toast(say, n < take.length); if (here && n && dest.course) go('course/' + dest.course.id); else if (!$('dialog[open]')) redraw(); };
      if (halt.signal.aborted || !d.isConnected) return end(`اترفع ${count} من ${take.length}`);
      const bad = take.filter(r => r.state === 'failed').length; if (bad) { $('.btn.pri.wide', d).textContent = 'جرّب اللي فشل تاني'; no(`${W.file(bad)} مترفعش. اتأكد من النت وجرّب تاني، اللي اترفع محفوظ.`); }
      end(take.length === 1 ? 'الملف اترفع' : `اترفع ${W.file(take.length)}`);
    }, t, only, who, rows.some(r => r.file.type === 'text/html') && h('p.note', null, 'دروس HTML بتشتغل جوه المنصة، فارفع بس اللي انت عامله أو واثق في مصدره.'), h('ul.ups', null, rows.map(r => r.el)));
    f.append(h('div.foot', null, sure, total, [...f.children].slice(-2)));        // how many, what went wrong and the button stay in sight
    const d = sheet(items.length === 1 ? 'ارفع ملف' : `ارفع ${W.file(items.length)}`, f);
    d.classList.add('many'); d.hold = () => { if (working) sure.hidden = false; return working; };
    d.addEventListener('close', () => { if (count && !working) redraw(); });
  }

  /* ---- links ---- */
  function editLink(at = {}) {
    const url = field('اللينك', { type: 'url', dir: 'ltr', required: true, placeholder: 'https://' }, 'فيديوهات YouTube وملفات Drive بتتفتح جوه المنصة.'), title = field('الاسم', { required: true, maxLength: 160 }), t = target(at), who = whom(), face = () => { who.hidden = !!t.course.value; };
    t.addEventListener('turn', face); face();
    const d = sheet('ضيف لينك', form('ضيفه', async () => {
      if (!/^https?:\/\/\S+\.\S+/i.test(url.value)) no('اللينك لازم يبدأ بـ https://');
      const open = t.course.value ? { audience: 'all', groups: [], academies: [] } : reach(who), r = await t.settle(), unit = r.of('');
      const f = await api.put('files', { kind: 'link', url: url.value, title: title.value, audience: open.audience, academies: open.academies, course_id: r.course?.id ?? null, unit, pos: lastPos(r.course?.id, unit) + 1 }); S().files.push({ ...f, groups: open.groups }); if (open.groups.length) await tie('file_groups', 'file_id', f.id, open.groups);
      d.close(); toast('اتضاف'); r.course ? go('course/' + r.course.id) : redraw();
    }, url, title, t, who));
  }

  /* ================================================================ one file */
  function editFile(f) {
    const title = field('الاسم', { value: f.title, required: true, maxLength: 160 }), note = field('وصف صغير', { value: f.note, maxLength: 500, placeholder: 'اختياري' }), url = f.kind === 'link' && field('اللينك', { type: 'url', dir: 'ltr', value: f.url, required: true });
    const t = target({ course: f.course_id || '', unit: C(f.course_id)?.units.some(u => u.id === f.unit) ? f.unit : '' }), staff = h('input', { type: 'checkbox', checked: f.audience === 'staff' }), only = h('label.check', null, staff, h('span', null, 'للانستراكتورز بس', h('small', null, 'الطلبة مش هيشوفوه.'))), who = whom(f), face = () => { who.hidden = !!t.course.value; only.hidden = !t.course.value; };
    const swap = f.kind !== 'link' && !f.path?.startsWith('gn/') && field('استبدل الملف بنسخة جديدة', { type: 'file', accept: f.kind === 'html' ? '.html,.htm' : undefined }, 'سيبه فاضي لو هتعدل البيانات بس. تقدم الطلبة بيفضل محفوظ.');
    t.addEventListener('turn', face); face();
    const d = sheet('عدّل الملف', form('احفظ', async () => {
      const open = t.course.value ? { audience: staff.checked ? 'staff' : 'all', groups: [], academies: [] } : reach(who), more = {}, n = swap && swap.input.files[0], old = f.path;
      if (n) {
        if (n.size > MAX) throw { error: 'too-big', code: 'too-big' }; const e = ext(n.name), html = /^html?$/.test(e); if ((f.kind === 'html') !== html) no('النوع مختلف. ارفعه كملف جديد.');
        const path = `${crypto.randomUUID()}${e ? '.' + e : ''}`, [{ file }] = await gather([n]); await api.upload(file, path); Object.assign(more, { path, name: n.name, mime: file.type, size: file.size });
      }
      const r = await t.settle(), unit = r.of(''), moved = (r.course?.id ?? null) !== (f.course_id ?? null) || unit !== f.unit;
      put(S().files, await api.put('files', { id: f.id, title: title.value, note: note.value, audience: open.audience, academies: open.academies, course_id: r.course?.id ?? null, unit, ...(moved ? { pos: lastPos(r.course?.id, unit) + 1 } : {}), ...(url ? { url: url.value } : {}), ...more }));
      await tie('file_groups', 'file_id', f.id, open.groups, f.groups); F(f.id).groups = open.groups; if (n) await api.unstore([old]).catch(() => {});
      d.close(); toast('اتحفظ'); redraw();
    }, title, t, only, who, note, url, swap));
  }
  const isPdf = f => f.kind === 'file' && /\.pdf$/i.test(f.name || '');
  function file(id) {
    const f = F(id); if (!f) return gone();
    const c = C(f.course_id), st = S().study.filter(s => s.file_id === id && P(s.person_id)).sort((a, b) => b.last_at.localeCompare(a.last_at)), wrong = mistakes(st);
    return [back(c ? 'course/' + c.id : 'library', c ? nm(c.title) : 'المكتبة'), h('div.hero', null, sign(f), h('div.grow', null, h('h1', null, nm(f.title)), h('p.under', null, [kindOf(f), unitName(f), f.size > 0 && bytes(f.size)].filter(Boolean).map((x, i) => [i ? '، ' : '', nm(x)])), h('p.under', null, 'مفتوح لـ: ', nm(seenBy(f))), isPdf(f) && h('p.under', null, f.free ? 'التحميل مسموح. اسم الطالب مبيظهرش على النسخة اللي بينزّلها.' : 'للعرض بس: من غير زرار تحميل، واسم اللي فاتحه ورقمه على كل صفحة.'))),
      (!f.shown || (c && !c.shown)) && h('p', null, tag(f.shown ? 'الكورس مخفي' : 'مخفي عن الكل', 'wait')), f.note && h('p', null, say(f.note)),
      h('div.row', null, doer('pri', 'افتحه', () => openFile(f)), button('', [icon('edit'), 'عدّل'], () => editFile(f)), doer('', f.shown ? 'اخفيه' : 'اظهره', async () => { const x = put(S().files, await api.put('files', { id, shown: !f.shown })); toast(x.shown ? 'ظهر' : 'اتخفى'); redraw(); }), isPdf(f) && doer('', f.free ? 'امنع التحميل' : 'اسمح بالتحميل', async () => { const x = put(S().files, await api.put('files', { id, free: !f.free })); toast(x.free ? 'الطلبة يقدروا ينزّلوه' : 'بقى للعرض بس'); redraw(); }), button('', 'انقله', () => move([f])), button('text', 'امسح', () => dropFiles([f]).then(ok => ok && go(c ? 'course/' + c.id : 'library')))),
      h('div.duo', null, h('section', null, h('h2', null, st.length ? `فتحه ${W.student(st.length)}` : 'لسه محدش فتحه'), st.length > 0 && h('ul.list', null, st.map(s => { const b = best(s.quizzes); return h('li', null, h('a.item', { href: '#student/' + s.person_id }, h('span.grow', null, h('b', null, P(s.person_id).name), h('small', null, [s.finished || s.pct >= 1 ? 'مكتمل' : s.pct > 0 && `التقدم ${Math.round(s.pct * 100)}%`, s.minutes > 0 && mins(s.minutes), ago(s.last_at)].filter(Boolean).join('، '))), b && h('span.score', null, `${b.s}/${b.n}`))); }))),
        wrong.length > 0 && h('section.panel', null, h('h2', null, 'أكتر الأخطاء'), ranked(wrong)))];
  }
  return { whom, reach, openTo, page, course, file, picker: (cls, text, at = {}) => picker(cls, text, at), place: f => 'file/' + f.id };
}
