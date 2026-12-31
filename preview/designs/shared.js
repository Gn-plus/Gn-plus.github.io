/* Shared by the three design studies in preview/designs (31 Dec 2026): the same made-up student, courses and office numbers,
   the covers (drawn here, original art) and a few icons. Nothing here is real data. */
const I = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v16H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>',
  words: '<path d="M4 5h9M8.5 5v2c0 4-2 7-5 8.5M6 9c1 3 3.5 5 6 6M13 20l4-10 4 10M14.5 16.5h5"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.5 3-5.5 7-5.5s7 2 7 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.5c2 .6 3.5 2.4 3.5 5.5"/>',
  flame: '<path d="M12 22c4 0 7-2.8 7-7 0-3.5-2.2-6-4-8 0 2.5-1.5 4-3 4.5C12 8 11 4.5 8 2c.5 4-4 6.5-3 13 .6 4.2 3 7 7 7z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/>',
  play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  video: '<rect x="2.5" y="6" width="13" height="12" rx="2.5"/><path d="m15.5 10.5 6-3.5v10l-6-3.5"/>',
  mic: '<rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5"/>',
  quiz: '<path d="M9.2 9a3 3 0 1 1 4.3 2.7c-.9.4-1.5 1.2-1.5 2.2V15M12 18.5v.5"/><circle cx="12" cy="12" r="10"/>',
  ear: '<path d="M7 9.5a5 5 0 0 1 10 0c0 3-3 4-3 7a3 3 0 0 1-5.5 1.6M10 10a2 2 0 0 1 4 0"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  arrow: '<path d="M15 5l-7 7 7 7"/>',
  more: '<circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H3.5a3.5 3.5 0 0 0 4 4M17 6h3.5a3.5 3.5 0 0 1-4 4M12 14v4M8 21h8M9.5 18h5v3h-5z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>',
  wa: '<path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8c-1-.4-1.8-1.2-2.3-2.3l.8-1-1-2z" fill="currentColor"/>',
  file: '<path d="M14 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8z"/><path d="M14 2.5V8h5.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 0 1-4 0v-.1a1.6 1.6 0 0 0-2.7-1.1l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.6 1.6 0 0 0 3.6 14H3a2 2 0 0 1 0-4h.1A1.6 1.6 0 0 0 4.6 7.3l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.6 1.6 0 0 0 10 3.6V3a2 2 0 0 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.1 2.7H21a2 2 0 0 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1.3z"/>',
};
const ic = (n, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;

/* covers: one drawing per course, on the colours handed in */
const ART = {
  mill: c => `<g fill="${c}"><path d="M198 172V96l-9-2 4-22h22l4 22-9 2v76z"/><g transform="rotate(18 205 72)"><rect x="203" y="10" width="4" height="124" rx="2"/><rect x="143" y="70" width="124" height="4" rx="2"/><rect x="207" y="14" width="13" height="52" rx="1.5" opacity=".75"/><rect x="190" y="78" width="13" height="52" rx="1.5" opacity=".75"/><rect x="149" y="55" width="52" height="13" rx="1.5" opacity=".75"/><rect x="209" y="76" width="52" height="13" rx="1.5" opacity=".75"/></g><circle cx="205" cy="72" r="6"/></g>
    ${[40, 70, 100, 262, 292].map((x, i) => `<g><path d="M${x} 180v-30" stroke="${c}" stroke-width="3"/><path d="M${x - 9} 142c0-12 4-16 9-16s9 4 9 16c0 7-4 10-9 10s-9-3-9-10z" fill="${['#FF6B4A', '#FFD34D', '#FF8FB1', '#FFD34D', '#FF6B4A'][i]}"/><path d="M${x} 152l-10-8" stroke="${c}" stroke-width="3"/></g>`).join('')}`,
  canal: c => `<g fill="${c}">${[[16, 70, 64], [86, 52, 84], [140, 60, 72], [202, 48, 90], [252, 62, 70]].map(([x, w, h]) => `<path d="M${x} 150V${150 - h + 18}l${w / 2} -18l${w / 2} 18V150z"/>${[0, 1].map(r => [0, 1].map(k => `<rect x="${x + 9 + k * (w / 2 - 4)}" y="${150 - h + 28 + r * 24}" width="${w / 2 - 14}" height="14" rx="2" fill="#FFE9A8" opacity=".9"/>`).join('')).join('')}`).join('')}</g><path d="M0 154h320v26H0z" fill="${c}" opacity=".35"/><path d="M0 164q20-6 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0" stroke="#fff" stroke-opacity=".5" stroke-width="2" fill="none"/>`,
  headset: c => `<g fill="none" stroke="${c}" stroke-width="12" stroke-linecap="round"><path d="M110 128v-24a50 50 0 0 1 100 0v24"/></g><rect x="92" y="112" width="32" height="46" rx="12" fill="${c}"/><rect x="196" y="112" width="32" height="46" rx="12" fill="${c}"/><path d="M212 158q0 18-30 18h-14" stroke="${c}" stroke-width="6" fill="none" stroke-linecap="round"/><g><rect x="214" y="24" width="88" height="44" rx="14" fill="#fff" opacity=".95"/><path d="M228 68l-6 14 18-14z" fill="#fff" opacity=".95"/><text x="258" y="53" font-size="17" font-weight="700" text-anchor="middle" fill="${c}" font-family="Segoe UI,Arial">Goedemiddag!</text></g>`,
  mouth: c => `<g fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(i => { const h = [16, 34, 58, 82, 50, 96, 64, 38, 74, 46, 26, 40, 14][i]; return `<path d="M${64 + i * 16} ${100 - h / 2}v${h}"/>`; }).join('')}</g><text x="160" y="160" font-size="26" font-weight="800" text-anchor="middle" fill="${c}" font-family="Segoe UI,Arial" letter-spacing="2">ui · eu · ij · g</text>`,
  gate: c => `<g fill="${c}"><rect x="70" y="64" width="180" height="16" rx="3"/><path d="M92 64l68-26 68 26z"/>${[0, 1, 2, 3, 4, 5].map(i => `<rect x="${80 + i * 32}" y="84" width="14" height="74" rx="3"/>`).join('')}<rect x="62" y="158" width="196" height="12" rx="3"/></g><g><rect x="20" y="22" width="86" height="40" rx="14" fill="#fff" opacity=".95"/><text x="63" y="49" font-size="18" font-weight="700" text-anchor="middle" fill="${c}" font-family="Segoe UI,Arial">Guten Tag</text></g>`,
  talk: c => `<g><rect x="40" y="40" width="130" height="64" rx="22" fill="#fff" opacity=".95"/><path d="M70 104l-8 20 26-20z" fill="#fff" opacity=".95"/><text x="105" y="80" font-size="22" font-weight="800" text-anchor="middle" fill="${c}" font-family="Segoe UI,Arial">Hoe gaat het?</text><rect x="150" y="96" width="130" height="58" rx="22" fill="${c}"/><path d="M250 154l8 18-26-18z" fill="${c}"/><text x="215" y="132" font-size="21" font-weight="800" text-anchor="middle" fill="#fff" font-family="Segoe UI,Arial">Goed, dank je!</text></g>`,
};
const cover = (key, from, to, ink, tag) => `<svg class="cover-art" direction="ltr" style="direction:ltr" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="g${key}${from.slice(1)}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="320" height="180" fill="url(#g${key}${from.slice(1)})"/><circle cx="290" cy="20" r="70" fill="#fff" opacity=".07"/><circle cx="30" cy="190" r="60" fill="#fff" opacity=".06"/>${ART[key](ink)}${tag ? `<text x="300" y="40" text-anchor="end" font-size="26" font-weight="900" fill="#fff" font-family="Segoe UI,Arial" opacity=".95">${tag}</text>` : ''}</svg>`;

const D = {
  me: { name: 'سارة', full: 'سارة عادل', code: '4827', streak: 12, xp: 1840, goal: [18, 25], level: 'A1', next: 'A2', levelPct: 62, rank: 3, of: 22 },
  live: { title: 'هولندي مسائي', who: 'ريهام سعيد', when: 'النهارده، 7:00 م', left: 'بعد 4 ساعات', topic: 'Thema 3: Wonen، الجزء التاني' },
  cont: { course: 'هولندي A1', unit: 'Thema 3: Wonen', lesson: 'Geen of niet?', kind: 'درس تفاعلي', pct: 30, left: '12 دقيقة' },
  word: { nl: 'de trein', ar: 'القطر', ex: 'De trein vertrekt om acht uur.' },
  week: [['جمعة', 33], ['سبت', 12], ['حد', 0], ['اتنين', 41], ['تلات', 18], ['أربع', 26], ['خميس', 14]],
  courses: [
    { key: 'mill', t: 'هولندي A1', sub: 'Taal Compleet A1، 8 تيمات', tag: 'A1', n: 48, done: 30, hours: '24 ساعة', who: 'Meneer Mahmoud', c: ['#6E9BFF', '#2B59C3', '#123076'] },
    { key: 'headset', t: 'هولندي للكول سنتر', sub: 'مكالمات وانترفيو، 6 وحدات', tag: 'CC', n: 30, done: 9, hours: '15 ساعة', who: 'Meneer Mahmoud', c: ['#FFA06B', '#F05A2E', '#6E1A0B'] },
    { key: 'talk', t: 'محادثات A1-A2', sub: 'اتكلم من أول يوم، 13 وحدة', tag: 'A2', n: 26, done: 4, hours: '13 ساعة', who: 'ريهام سعيد', c: ['#5EEAD4', '#14B8A6', '#0B4F49'] },
    { key: 'mouth', t: 'النطق الهولندي', sub: 'الأصوات الصعبة خطوة خطوة', tag: '', n: 14, done: 14, hours: '5 ساعات', who: 'Meneer Mahmoud', c: ['#C084FC', '#7C3AED', '#2E0B66'] },
    { key: 'canal', t: 'هولندي A2', sub: 'Taal Compleet A2، 8 تيمات', tag: 'A2', n: 52, done: 0, hours: '28 ساعة', who: 'Meneer Mahmoud', c: ['#FCD34D', '#F59E0B', '#6B3A05'] },
    { key: 'gate', t: 'ألماني A1', sub: 'Hallo! أول خطوة في الألماني', tag: 'A1', n: 40, done: 0, hours: '20 ساعة', who: 'هبة يسري', c: ['#64748B', '#1E293B', '#020617'] },
  ],
  units: [
    { t: 'Thema 1: Hallo!', n: 8, done: 8, mins: 95 },
    { t: 'Thema 2: De school', n: 7, done: 7, mins: 88 },
    { t: 'Thema 3: Wonen', n: 7, done: 3, mins: 92, open: true, lessons: [
      ['video', 'Mijn huis، فيديو الدرس', '9 د', 'done'], ['words', 'كلمات البيت: 40 كلمة', '6 د', 'done'], ['ear', 'Luisteren: Een huis zoeken', '7 د', 'done'],
      ['quiz', 'Geen of niet?', '12 د', 'now'], ['mic', 'اتكلم: وصف شقتك', '8 د', ''], ['file', 'Lezen: Te huur', '10 د', ''], ['quiz', 'اختبار Thema 3', '15 د', ''] ] },
    { t: 'Thema 4: Eten en drinken', n: 7, done: 0, mins: 90, lock: true },
    { t: 'Thema 5: Werk', n: 6, done: 0, mins: 84, lock: true },
  ],
  office: {
    kpi: [['users', '21', 'طالب شغال', '+3 الشهر ده', 'up'], ['clock', '17.8 س', 'مذاكرة آخر 7 أيام', '-2% عن اللي قبله', 'down'], ['quiz', '76%', 'متوسط الاختبارات', '41 اختبار', ''], ['cal', '86%', 'الحضور آخر 30 يوم', '+4%', 'up']],
    days: [137, 130, 105, 232, 186, 199, 99, 195, 165, 68, 224, 249, 55, 109],
    today: [['10:00 ص', 'هولندي صباحي', 'A1، 6 طلبة', 'done'], ['3:00 م', 'كول سنتر', 'B1، 5 طلبة', 'now'], ['7:00 م', 'هولندي مسائي', 'A1، 7 طلبة', ''], ['9:00 م', 'ألماني مبتدئين', 'A1، 4 طلبة', '']],
    follow: [['ندى إبراهيم', 'غابت حصتين ورا بعض'], ['مازن أيمن', 'نتايج الاختبارات نزلت 18%'], ['كريم فتحي', 'مدخلش من 6 أيام']],
    mistakes: [['النفي', 37, 8], ['حروف الجر', 26, 7], ['الماضي', 26, 6], ['ترتيب الجملة', 21, 8], ['أدوات التعريف', 20, 8]],
    top: [['mill', 'هولندي A1', 14, 63], ['headset', 'هولندي للكول سنتر', 5, 30], ['talk', 'محادثات A1-A2', 9, 15], ['mouth', 'النطق الهولندي', 11, 72]],
    best: [['ندى إبراهيم', '3 س 46 د'], ['كريم فتحي', '3 س 40 د'], ['محمد رضا', '3 س 3 د'], ['سارة عادل', '2 س 45 د']],
  },
};
const pct = c => Math.round(c.done / c.n * 100);
const KIND = { video: 'فيديو', words: 'كلمات', ear: 'استماع', quiz: 'تفاعلي', mic: 'نطق', file: 'قراءة' };
const LOGO = '<img class="logo" src="logo.svg" alt="GN+">';
const SHOT = new URLSearchParams(location.search).has('shot');
const strip = (name, on) => SHOT ? '' : `<nav class="strip"><b>${name}</b>${[['', 'home', 'الطالب'], ['#course', 'course', 'صفحة الكورس'], ['#office', 'office', 'الإدارة']].map(([h, k, t]) => `<a href="${h || '#'}"${on === k ? ' aria-current="page"' : ''}>${t}</a>`).join('')}<a href="./">كل التصميمات</a></nav>`;
const route = draw => { const go = () => { const s = location.hash.slice(1) || 'home'; document.body.dataset.s = s; draw(s); scrollTo(0, 0); }; addEventListener('hashchange', go); go(); };
const ring = (v, max, r = 26, w = 7) => { const c = 2 * Math.PI * r, f = Math.min(1, v / max); return `<svg class="ring" viewBox="0 0 ${2 * r + w} ${2 * r + w}"><circle cx="${r + w / 2}" cy="${r + w / 2}" r="${r}" fill="none" stroke-width="${w}" class="ring-bg"/><circle cx="${r + w / 2}" cy="${r + w / 2}" r="${r}" fill="none" stroke-width="${w}" stroke-linecap="round" class="ring-fg" stroke-dasharray="${c * f} ${c}" transform="rotate(-90 ${r + w / 2} ${r + w / 2})"/></svg>`; };
const $ = s => document.querySelector(s);
/* Dutch titles keep their own direction inside the Arabic page */
const L = s => /[\u0600-\u06FF]/.test(s) ? s : `<bdi dir="ltr">${s}</bdi>`;
D.cont.lesson = L(D.cont.lesson); D.word.ex = L(D.word.ex); D.units.forEach(u => { u.t = L(u.t); (u.lessons || []).forEach(l => { l[1] = L(l[1]); }); });
