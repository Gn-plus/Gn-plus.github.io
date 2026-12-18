/* Opens an HTML lesson inside the platform and keeps the student's work in it.
   The work is kept on the phone at once and in the database a moment later, so a dropped
   connection loses nothing. The office and the instructors open lessons without leaving a trace. */
import { show } from './viewer.js';
import { limit } from './ui.js';

const text = v => String(v ?? '').slice(0, 80);

export async function lesson(host, { api, f, who, track, close, lost, live }) {
  const key = `gn:s:${who}:${f.id}`, keep = track && !api.demo;
  const [html, cloud] = await limit(Promise.all([api.text(f), track ? api.loadStudy(f.id).catch(() => null) : null]), 60000); if (!live()) return null;
  let cached = null;
  if (keep) try { cached = JSON.parse(localStorage.getItem(key)); } catch {}
  const from = cached && cached.at > (cloud?.at || 0) ? cached : cloud;
  let state = {}; try { state = JSON.parse(from?.data || '{}'); } catch {}

  let t = { open: 1 }, dirty = !!cached && from === cached, timer, saving = null, left = false;
  if (keep) try { t = { ...JSON.parse(localStorage.getItem(key + ':t')), open: 1 }; } catch {}      // results that never got out last time
  const hold = () => { if (keep) try { Object.keys(t).length ? localStorage.setItem(key + ':t', JSON.stringify(t)) : localStorage.removeItem(key + ':t'); } catch {} };
  const later = ms => { clearTimeout(timer); timer = setTimeout(flush, ms); };
  const put = () => { const r = { data: JSON.stringify(state), at: Date.now() }; if (keep) try { localStorage.setItem(key, JSON.stringify(r)); } catch {} return r; };

  async function flush() {
    if (!track) return;
    if (saving) return saving.then(flush);
    const s = dirty && put(), part = t; t = {}; dirty = false;
    if (part.min > 10) { t.min = part.min - 10; part.min = 10; }          // the database takes ten minutes at a time
    if (!s && !Object.keys(part).length) return;
    v.say('بيتحفظ…');
    saving = (async () => {
      try {
        if (s && s.data.length <= 500000) await api.saveStudy(f.id, s.data, s.at);
        if (Object.keys(part).length) await api.track(f.id, part);
        hold(); v.say('محفوظ');
        if (t.min) later(2000);
      } catch (e) {
        dirty ||= !!s;
        t = { ...part, ...t, min: (part.min || 0) + (t.min || 0) || undefined, quiz: [...(part.quiz || []), ...(t.quiz || [])], miss: { ...part.miss, ...t.miss } };
        for (const k in t) if (t[k] === undefined || (typeof t[k] === 'object' && !Object.keys(t[k]).length)) delete t[k];
        hold();
        if (e?.code === '42501') { v.say('الملف اتقفل'); if (!left) lost(); return; }
        console.error(e);
        v.say('مش متصل، هيتحفظ لما النت يرجع');
        if (!left) later(20000);
      } finally { saving = null; }
    })();
    return saving;
  }

  const v = await show(host, {
    title: f.title, html, state, onClose: close,
    onTouch() { if (!track) return; if (!dirty) { dirty = true; later(6000); } put(); },
    onMinute(n) { if (!track) return; t.min = (t.min || 0) + n; hold(); flush(); },
    onReport(o) {
      if (!track) return;
      if (Array.isArray(o.items)) t.items = o.items.slice(0, 8).map(i => ({ k: text(i.k), label: text(i.label), v: +i.v || 0, ...(i.of ? { of: +i.of } : {}) }));
      if (o.pct != null) t.pct = Math.max(0, Math.min(1, +o.pct || 0));
      if (Array.isArray(o.quiz)) t.quiz = [...(t.quiz || []), { s: +o.quiz[0] || 0, n: +o.quiz[1] || 0, t: Date.now() }];
      for (const m of Array.isArray(o.miss) ? o.miss : []) { const k = text(m); if (k) { t.miss ??= {}; t.miss[k] = (t.miss[k] || 0) + 1; } }
      hold();
      if (o.quiz) later(800); else if (!dirty) later(6000);
    },
  });
  const leave = async () => { left = true; clearTimeout(timer); await v.close(); await flush(); clearTimeout(timer); };
  if (!live()) { await leave(); return null; }
  flush();
  return { id: f.id, flush, leave };
}
