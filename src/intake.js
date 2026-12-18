/* What happens to files between the phone and the library. Folders and zips are opened, titles are
   read out of the pages, and a name like "thema2-woorden.pdf" tells which unit a file belongs to. */
import { unzip } from 'fflate';
import { ext, readCourse } from './shared.js';
import { natural } from './ui.js';

const MIME = { html: 'text/html', htm: 'text/html', pdf: 'application/pdf', mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', txt: 'text/plain', csv: 'text/csv',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
const JUNK = /(^|\/)(\.|~\$|__MACOSX(\/|$)|Thumbs\.db$|desktop\.ini$)/i;

/* ---- which unit? ---- */
const WORD = { thema: 'Thema', theme: 'Thema', tema: 'Thema', 'تيما': 'Thema', 'ثيما': 'Thema', unit: 'Unit', les: 'Les', lesson: 'Lesson', lektion: 'Lektion', kapitel: 'Kapitel', hoofdstuk: 'Hoofdstuk', chapter: 'Chapter', week: 'Week', 'وحدة': 'الوحدة', 'درس': 'الدرس', 'اسبوع': 'الأسبوع', 'أسبوع': 'الأسبوع' };
const UNIT = /(?:^|[^a-zء-ي])(thema|theme|tema|unit|lesson|les|lektion|kapitel|hoofdstuk|chapter|week|تيما|ثيما|(?:ال)?وحدة|(?:ال)?درس|(?:ال)?[اأ]سبوع)[\s_\-.:#]*0*(\d{1,2})(?!\d)/i;
const unitIn = text => { const m = UNIT.exec(String(text || '').replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660)); return m ? `${WORD[m[1].toLowerCase().replace(/^ال/, '')]} ${+m[2]}` : ''; };
/* two names for the same unit: "Thema 2: De school" and "thema_02" */
export const unitKey = t => (unitIn(t) || String(t || '').replace(/\s+/g, ' ').trim()).toLowerCase();

/* ---- out of folders and zips: [{ file, dir }], with the name of the folder around it all as .root ---- */
const typed = (blob, name, type) => new File([blob], name, { type: type || MIME[ext(name)] || 'application/octet-stream' });
function readable(name) {                                             // older zips keep names as raw bytes
  if (!/[\x80-\xff]/.test(name) || /[^\x00-\xff]/.test(name)) return name;
  try { return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(name, c => c.charCodeAt(0))); } catch { return name; }
}
const open = async zip => { const b = new Uint8Array(await zip.arrayBuffer()); return new Promise((yes, no) => unzip(b, (e, z) => e ? no(Object.assign(e, { code: 'zip' })) : yes(Object.entries(z).map(([path, data]) => ({ path: readable(path), data })).filter(x => !x.path.endsWith('/'))))); };
export async function gather(list) {
  const all = [];                                                      // `set` keeps a zip apart from what was chosen next to it
  for (const [set, x] of [...list].entries()) {
    const file = x.file || x, path = x.path || file.webkitRelativePath || file.name;
    if (JUNK.test(path) || !file.size) continue;
    if (ext(file.name) !== 'zip') { all.push({ set: -1, path, file: file.type && !/html?$/.test(ext(file.name)) ? file : typed(file, file.name) }); continue; }
    for (const e of await open(file)) if (!JUNK.test(e.path) && e.data.length) all.push({ set, path: e.path, file: typed(e.data, e.path.split('/').at(-1)) });
  }
  const roots = new Set(), out = all.map(x => {
    /* one folder around everything says nothing about the unit; otherwise the first folder that sounds like one, or else the outermost */
    const dirs = y => y.path.split('/').slice(0, -1), d = dirs(x), root = d[0] && !unitIn(d[0]) && all.every(y => y.set !== x.set || dirs(y)[0] === d[0]) ? d.shift() : '';
    roots.add(root); return { file: x.file, dir: d.find(unitIn) || d[0] || '' };
  }).sort((a, b) => natural(a.dir, b.dir) || natural(a.file.name, b.file.name));
  out.root = roots.size === 1 ? [...roots][0].replace(/_+/g, ' ').trim().slice(0, 80) : ''; return out;
}
/* files dropped from a computer, folders included */
export async function dropped(data) {
  const roots = [...data.items].map(i => i.webkitGetAsEntry?.()).filter(Boolean); if (!roots.length) return [...data.files];
  const out = [], walk = async e => {
    if (e.isFile) { out.push({ file: await new Promise((y, n) => e.file(y, n)), path: e.fullPath.replace(/^\//, '') }); return; }
    const r = e.createReader(); for (;;) { const part = await new Promise((y, n) => r.readEntries(y, n)); if (!part.length) return; for (const x of part) await walk(x); }
  };
  for (const e of roots) await walk(e);
  return out;
}

/* ---- names ---- */
const DULL = /^(document|untitled|index|page|title|test|new|html|gn\+?|بدون عنوان|مستند)$/i;
/* files a page expects next to it: it is shown alone, so those would be missing */
const beside = html => [...new Set([...html.matchAll(/\b(?:src|href)\s*=\s*["']([^"'#?]+\.(?:css|js|png|jpe?g|gif|svg|webp|mp3|m4a|wav|ogg|mp4|webm))["'#?]/gi)].map(m => m[1]).filter(u => !/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(u)))];
async function nameOf(file) {
  const plain = file.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').replace(/\s*-\s*(?=[a-zء-ي])/gi, (m, i, s) => /\s/.test(s) ? m : ' ').replace(/\s+/g, ' ').trim().slice(0, 160) || file.name;
  if (!/^html?$/.test(ext(file.name))) return { title: plain, plain };
  const html = await file.slice(0, 3000000).text(), m = /<title[^>]*>([^<]{2,200})<\/title>/i.exec(html), t = m && new DOMParser().parseFromString(m[1], 'text/html').body.textContent.replace(/\s+/g, ' ').trim().slice(0, 160);
  return { title: t && !DULL.test(t) ? t : plain, plain, needs: beside(html) };
}
/* adds a title and the unit each file seems to belong to */
export async function describe(items) {
  const list = await Promise.all(items.map(async x => ({ ...x, ...await nameOf(x.file) }))), seen = {};
  for (const x of list) seen[x.title] = (seen[x.title] || 0) + 1;
  return list.map(x => ({ ...x, title: seen[x.title] > 1 ? x.plain : x.title, unit: x.dir ? unitIn(x.dir) && !/[:：]|\d\s*\D{3}/.test(x.dir) ? unitIn(x.dir) : x.dir.replace(/_+/g, ' ').slice(0, 80) : unitIn(x.plain) || unitIn(x.title) }));
}
/* what course is this? The name of a folder says more than the names in it */
export const guessCourse = (items, root = '') => { const said = readCourse(root); return { lang: 'nl', level: 'A1', ...readCourse(items.map(x => `${x.dir} ${x.file.name} ${x.title}`).join(' \n ')), ...said, title: said.level || said.lang ? root : '' }; };
