/* Reads a list of people out of an Excel file, a CSV file, or cells pasted from a sheet. */
import { unzipSync, strFromU8 } from 'fflate';
import { phoneOf } from './ui.js';

function xlsx(bytes) {
  const z = unzipSync(bytes, { filter: f => /^xl\/(workbook\.xml|sharedStrings\.xml|_rels\/workbook\.xml\.rels|worksheets\/[^/]+\.xml)$/.test(f.name) });
  const xml = n => z[n] && new DOMParser().parseFromString(strFromU8(z[n]), 'application/xml');
  const all = (e, t) => [...e.getElementsByTagNameNS('*', t)];
  const txt = e => all(e, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');
  const strings = xml('xl/sharedStrings.xml') ? all(xml('xl/sharedStrings.xml'), 'si').map(txt) : [];
  /* the first sheet as the file orders them, not as the zip does */
  const rid = all(xml('xl/workbook.xml'), 'sheet')[0]?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
  const rel = all(xml('xl/_rels/workbook.xml.rels'), 'Relationship').find(r => r.getAttribute('Id') === rid)?.getAttribute('Target');
  const doc = xml('xl/' + String(rel).replace(/^\/?xl\//, '').replace(/^\//, '')) || xml('xl/worksheets/sheet1.xml');
  if (!doc) throw new Error('sheet');
  return all(doc, 'row').map(r => {
    const out = [];
    for (const c of all(r, 'c')) {
      const col = [...(c.getAttribute('r') || '').replace(/\d/g, '')].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1, t = c.getAttribute('t');
      const v = all(c, 'v')[0]?.textContent ?? '';
      out[col < 0 ? out.length : col] = t === 's' ? strings[+v] ?? '' : t === 'inlineStr' ? txt(c) : t === 'str' || t === 'e' ? v : v && !isNaN(v) ? String(+v) : v;
    }
    return Array.from(out, x => String(x ?? '').trim());
  });
}
export function csv(text) {
  const t = text.replace(/^\ufeff/, ''), head = t.slice(0, t.search(/\r?\n|$/)), sep = ['\t', ';', ','].map(s => [head.split(s).length, s]).sort((a, b) => b[0] - a[0])[0][1];
  const rows = [[]]; let cell = '', q = false;
  const end = () => { rows.at(-1).push(cell.trim()); cell = ''; };
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += c; i++; } else q = false; } else cell += c; }
    else if (c === '"' && !cell) q = true;
    else if (c === sep) end();
    else if (c === '\n') { end(); rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  end();
  return rows;
}
export async function rowsOf(file) {
  const b = new Uint8Array(await file.arrayBuffer());
  if (b[0] === 0x50 && b[1] === 0x4b) return tidy(xlsx(b));
  if (b[0] === 0xd0 && b[1] === 0xcf) throw Object.assign(new Error('old excel'), { code: 'old-excel' });
  let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { t = new TextDecoder('windows-1256').decode(b); }   // Excel saves Arabic CSV that way
  return tidy(csv(t));
}
export const tidy = rows => rows.filter(r => r.some(Boolean));

const HEAD = {
  name: /^(ال)?(اسم|إسم|أسم)|name|naam|طالب|انستراكتور|instructor|student/i, phone: /موبايل|موبيل|تليفون|تلفون|هاتف|رقم|واتس|phone|mobile|whats|tel/i,
  level: /مستو|level|niveau/i, group: /مجموع|جروب|group|groep|class/i, email: /إيميل|ايميل|بريد|mail/i, rate: /سعر|ساعة|rate/i, note: /ملاحظ|note/i,
};
const numeric = v => /^\+?\d{8,15}$/.test(phoneOf(v)) && /\d{8}/.test(String(v).replace(/[\s\-()+٠-٩]/g, m => /[٠-٩]/.test(m) ? '1' : ''));

/* guesses which column is what; the person can correct it */
export function guess(rows) {
  const width = Math.max(...rows.map(r => r.length)), cols = [...Array(width).keys()], map = {};
  const top = rows[0] || [], hits = top.filter(c => c && !numeric(c) && Object.values(HEAD).some(x => x.test(c))).length;
  const header = hits >= 2 || (hits === 1 && rows.length > 1 && !top.some(numeric) && rows[1].some(numeric));
  if (header) for (const k of Object.keys(HEAD)) { const i = cols.find(i => HEAD[k].test(top[i] || '') && !Object.values(map).includes(i)); if (i !== undefined) map[k] = i; }
  const body = header ? rows.slice(1) : rows, share = (i, f) => body.filter(r => r[i] && f(r[i])).length / (body.length || 1);
  const free = () => cols.filter(i => !Object.values(map).includes(i));
  map.phone ??= free().map(i => [share(i, numeric), i]).filter(x => x[0] > .4).sort((a, b) => b[0] - a[0])[0]?.[1];
  map.name ??= free().map(i => [share(i, v => /[\p{L}]{2}/u.test(v) && !/^[ABC][12](\b|$)/i.test(v)), i]).filter(x => x[0] > .5).sort((a, b) => b[0] - a[0] || a[1] - b[1])[0]?.[1];
  map.level ??= free().map(i => [share(i, v => /^[ABC][0-2](\W|$)/i.test(v)), i]).filter(x => x[0] > .5).sort((a, b) => b[0] - a[0])[0]?.[1];
  return { header, map, body, titles: cols.map(i => header && top[i] ? top[i] : `عمود ${i + 1}`) };
}
