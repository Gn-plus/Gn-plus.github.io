/* Reads a calendar file (.ics, or the .zip Google makes) into events of our own calendar. */
import { unzipSync, strFromU8 } from 'fflate';
import { num, dayOf, shift, dow, falls, readCode } from './agenda.js';

const DAY = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
const text = s => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').trim();
const wall = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/* 20261219T110000 with a zone, or …Z, or only a day: what the clock on the wall in Cairo says. [day, time] */
function when(v, p) {
  const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?/.exec(v); if (!m) return null;
  const day = `${m[1]}-${m[2]}-${m[3]}`; if (!m[4]) return [day, null];
  const zone = m[7] ? 'UTC' : p.TZID && !/cairo|egypt/i.test(p.TZID) ? p.TZID : null; if (!zone) return [day, `${m[4]}:${m[5]}`];
  let at = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]);
  if (zone !== 'UTC') try { const q = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at).map(x => [x.type, x.value])); at -= Date.UTC(+q.year, q.month - 1, +q.day, +q.hour, +q.minute) - at; } catch { return [day, `${m[4]}:${m[5]}`]; }
  const q = Object.fromEntries(wall.formatToParts(at).map(x => [x.type, x.value])); return [`${q.year}-${q.month}-${q.day}`, `${q.hour}:${q.minute}`];
}
const length = v => { const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/.exec(v || ''); return m ? ((+m[2] || 0) * 10080 + (+m[3] || 0) * 1440 + (+m[4] || 0) * 60 + (+m[5] || 0)) * (m[1] === '-' ? -1 : 1) : null; };

/* the lines of the file as [{ name: [[value, params], …] }], alarms inside their event */
export function parse(src) {
  const out = []; let e = null, alarm = null;
  for (const l of src.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n')) {
    const m = /^([A-Z-]+)((?:;[^:;"=]+=(?:"[^"]*"|[^:;]*))*):(.*)$/i.exec(l); if (!m) continue;
    const name = m[1].toUpperCase(), p = Object.fromEntries([...m[2].matchAll(/;([^=;]+)=("[^"]*"|[^;]*)/g)].map(x => [x[1].toUpperCase(), x[2].replace(/"/g, '')]));
    if (name === 'BEGIN' && m[3] === 'VEVENT') e = { alarms: [] }; else if (name === 'END' && m[3] === 'VEVENT') { if (e) out.push(e); e = null; }
    else if (name === 'BEGIN' && m[3] === 'VALARM') alarm = {}; else if (name === 'END' && m[3] === 'VALARM') { if (e && alarm?.TRIGGER) e.alarms.push(alarm.TRIGGER); alarm = null; }
    else if (alarm) alarm[name] ??= m[3]; else if (e) (e[name] ??= []).push([m[3], p]);
  }
  return out;
}
export async function readIcs(file) {
  const b = new Uint8Array(await file.arrayBuffer());
  if (b[0] !== 0x50 || b[1] !== 0x4b) return parse(strFromU8(b));
  return Object.entries(unzipSync(b, { filter: f => /\.ics$/i.test(f.name) })).flatMap(([, v]) => parse(strFromU8(v)));
}

function ruleOf(v, day) {
  const r = Object.fromEntries(v.split(';').map(x => x.split('='))), f = { DAILY: 'd', WEEKLY: 'w', MONTHLY: 'm', YEARLY: 'y' }[r.FREQ], n = Math.min(52, +r.INTERVAL || 1), by = (r.BYDAY || '').split(',').filter(Boolean);
  if (!f || (f !== 'w' && by.some(x => /\d/.test(x))) || r.BYSETPOS || (f === 'm' && r.BYMONTHDAY && +r.BYMONTHDAY !== +day.slice(8))) return null;      // "the second Monday": not something we can repeat
  const rule = f === 'd' && by.length ? { f: 'w', n: 1, d: by.map(x => DAY[x]) } : { f, n, ...(f === 'w' ? { d: by.length ? by.map(x => DAY[x.slice(-2)]) : [dow(day)] } : {}) }; if (rule.d) rule.d = [...new Set(rule.d)].sort();
  if (r.UNTIL) rule.until = when(r.UNTIL, {})[0];
  if (r.COUNT) { let left = +r.COUNT, d = num(day), last = day; for (let i = 0; left > 0 && i < 20000; i++, d++) if (falls({ day, rule, skip: [] }, dayOf(d))) { last = dayOf(d); left--; } rule.until = last; }
  return rule;
}

/* what is still to come, ready for the table "events" */
export function fromIcs(found, academies, today) {
  const out = [], one = (e, k) => e[k]?.[0], masters = new Map();
  for (const e of found) {
    const s = one(e, 'DTSTART') && when(...one(e, 'DTSTART')); if (!s) continue;
    const id = one(e, 'UID')?.[0] || `${s.join(' ')} ${one(e, 'SUMMARY')?.[0]}`, rec = one(e, 'RECURRENCE-ID'), orig = rec && when(...rec), gone = one(e, 'STATUS')?.[0] === 'CANCELLED';
    const f = one(e, 'DTEND') && when(...one(e, 'DTEND')), len = f ? s[1] ? (num(f[0]) - num(s[0])) * 1440 + (+f[1].slice(0, 2) - s[1].slice(0, 2)) * 60 + (+f[1].slice(3) - s[1].slice(3)) : (num(f[0]) - num(s[0])) * 1440 : length(one(e, 'DURATION')?.[0]);
    const alarm = e.alarms.map(v => length(v)).filter(v => v != null && v <= 0).map(v => -v).sort((a, b) => b - a)[0], title = text(one(e, 'SUMMARY')?.[0] || '').slice(0, 120) || 'من غير عنوان', code = readCode(title, academies);
    const where = text(one(e, 'LOCATION')?.[0] || ''), about = text((one(e, 'DESCRIPTION')?.[0] || '').replace(/<br\s*\/?>/gi, '\\n').replace(/<[^>]+>/g, '')), url = /https?:\/\/[^\s<>"]*(?:zoom\.us|meet\.google|teams\.(?:microsoft|live))[^\s<>"]*/i.exec([where, about, one(e, 'X-GOOGLE-CONFERENCE')?.[0]].join(' '))?.[0] || '';
    const row = { uid: (orig ? `${id} ${orig[0]}` : id).slice(0, 300), title, academy_id: code.academy_id || null, day: s[0], t: s[1], m: Math.min(20160, Math.max(5, len || (s[1] ? 60 : 1440))), mode: code.mode || (url ? 'on' : ''), link: url, place: url && where.includes(url) ? '' : where.slice(0, 200), note: about.slice(0, 2000), alarm: s[1] && alarm <= 10080 ? alarm : null, rule: null, skip: [] };
    if (orig) { const m = masters.get(id) || { skip: [] }; m.skip.push(orig[0]); masters.set(id, m); if (!gone) out.push(row); continue; }
    if (gone) continue;
    const rr = one(e, 'RRULE'); if (rr) { row.rule = ruleOf(rr[0], s[0]); row.lost = !row.rule; }
    for (const [v, p] of e.EXDATE || []) for (const x of v.split(',')) { const w = when(x, p); if (w) row.skip.push(w[0]); }
    out.push(row); const m = masters.get(id) || { skip: [] }; m.row = row; masters.set(id, m);
  }
  for (const { row, skip } of masters.values()) if (row) row.skip = [...new Set([...row.skip, ...skip])].sort();
  const lost = out.filter(r => r.lost).length, list = out.filter(({ rule, day, m }) => rule ? !rule.until || rule.until >= today : shift(day, Math.ceil(m / 1440)) > today).map(({ lost, ...r }) => r).sort((a, b) => !!b.rule - !!a.rule || a.day.localeCompare(b.day) || (a.t || '').localeCompare(b.t || ''));
  list.lost = lost; return list;                                        // lost: they repeat in a way we cannot
}
