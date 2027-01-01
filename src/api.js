/* The only file that talks to Supabase. demo.js offers the same functions with made-up people. */
import { createClient } from '@supabase/supabase-js';
import { phoneOf } from './ui.js';
import { viewable } from './shared.js';
import { knock } from './device.js';
import { isBuilt, pageOf } from './built.js';

const must = ({ data, error }) => { if (error) throw error; return data; };
const cut = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));      // an address can only be so long
const person = p => { if (p && 'user_id' in p) { p.login = !!p.user_id; delete p.user_id; } return p; };

const KEPT = 'gn:auth';                                                 // where the pass of who is signed in stays on this phone
export function real({ url, key }) {
  const sb = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: KEPT } });
  const bucket = () => sb.storage.from('files');
  const rpc = async (fn, args) => must(await sb.rpc(fn, args));
  const kept = () => { try { return JSON.parse(localStorage.getItem(KEPT)).expires_at * 1000 || 1; } catch { return 0; } };      // until when the pass that is kept here is good; 0: none
  /* is there a way to the database at all? needs nobody to be signed in */
  const ping = () => fetch(`${url}/rest/v1/rpc/ping`, { method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body: '{}' }).then(r => r.ok, () => false);
  const token = async () => (await sb.auth.getSession()).data.session?.access_token;

  async function fn(name, body) {
    const t = await token();
    const r = await fetch(`${url}/functions/v1/${name}`, { method: 'POST', headers: { apikey: key, 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.error || 'server'), { error: d.error });
    return d;
  }

  return {
    demo: false,
    /* cut: somebody is signed in here, but without a connection the pass could not be renewed */
    on: cb => sb.auth.onAuthStateChange((ev, s) => setTimeout(() => cb(s?.user?.id ?? null, !s && ev === 'INITIAL_SESSION' && kept() > 0))), kept, ping,
    async signIn(phone, password) { must(await sb.auth.signInWithPassword({ email: `${phoneOf(phone)}@gnplus.invalid`, password })); },
    async signInWith(token) { must(await sb.auth.verifyOtp({ token_hash: token, type: 'email' })); },      // what a fingerprint brought
    signOut: () => sb.auth.signOut({ scope: 'local' }),
    /* the same person once more, with the password */
    async again(password) { const { data } = await sb.auth.getSession(); must(await sb.auth.signInWithPassword({ email: data.session.user.email, password })); await knock(rpc); },      // a new session on the same device
    /* asks for the current one first: a phone left open should not be enough to take an account over */
    async newPassword(now, next) { await this.again(now); await fn('accounts', { do: 'weigh', password: next }); must(await sb.auth.updateUser({ password: next })); },
    knock: () => knock(rpc), devices: () => rpc('my_devices'), answerDevice: (device, yes) => rpc('answer_device', { device, yes }),
    account: (what, body) => fn('accounts', { do: what, ...body }),

    /* reminders on this phone */
    savePush: s => rpc('save_push', { endpoint: s.endpoint, key: s.keys.p256dh, auth: s.keys.auth }),
    dropPush: endpoint => rpc('drop_push', { endpoint }),
    tryPush: () => fn('ring', {}),
    pushKey: async () => (await fn('ring', { do: 'key' })).key,

    who: () => rpc('whoami'),
    door: (want, logos) => rpc('door', { want: want || null, logos: !!logos }),
    peek: person => rpc('peek', { person }),
    home: () => rpc('home'),
    myCode: () => rpc('my_code'),
    all: () => rpc('admin_all'),
    approve: (request, as_kind, grp) => rpc('approve', { request, as_kind, grp: grp || null }),
    invite: id => rpc('make_invite', { person: id }),
    arrange: ids => rpc('arrange_files', { ids }),
    saveSession: (g, d, n, about, marks) => rpc('save_session', { g, d, mins: n, about, marks }),

    /* the office works on the tables themselves */
    async put(table, { id, ...row }) {
      const q = id ? sb.from(table).update(row).eq('id', id) : sb.from(table).insert(row);
      return person(must(await q.select().single()));
    },
    async patch(table, ids, row) { const out = []; for (const part of cut(ids, 100)) out.push(...must(await sb.from(table).update(row).in('id', part).select()).map(person)); return out; },
    async many(table, rows, keys) {
      if (!rows.length) return [];
      const q = keys ? sb.from(table).upsert(rows, { onConflict: keys, ignoreDuplicates: true }) : sb.from(table).insert(rows);
      return must(await q.select()).map(person);
    },
    /* match: { column: value } or { column: [many values] } */
    async del(table, match) {
      const [k, v] = Object.entries(match).find(x => Array.isArray(x[1])) || [];
      if (v?.length > 100) { for (const part of cut(v, 100)) await this.del(table, { ...match, [k]: part }); return; }
      let q = sb.from(table).delete(); for (const [k, v] of Object.entries(match)) q = Array.isArray(v) ? q.in(k, v) : q.eq(k, v); must(await q.select());
    },

    /* files */
    async upload(file, path, progress, stop) {
      const t = await token();
      await new Promise((yes, no) => {
        const x = new XMLHttpRequest();
        x.open('POST', `${url}/storage/v1/object/files/${path}`);
        x.setRequestHeader('authorization', `Bearer ${t}`); x.setRequestHeader('apikey', key);
        x.setRequestHeader('content-type', file.type || 'application/octet-stream'); x.setRequestHeader('cache-control', 'max-age=3600');
        x.upload.onprogress = e => e.lengthComputable && progress?.(e.loaded / e.total);
        x.onload = () => x.status < 300 ? yes() : no(Object.assign(new Error(x.responseText.slice(0, 200)), { code: x.status === 413 || /maximum allowed size/.test(x.responseText) ? 'too-big' : x.status }));
        x.onerror = () => no(new TypeError('network')); x.onabort = () => no({ error: 'say', say: 'اتوقف.' });
        if (stop?.aborted) return x.onabort(); stop?.addEventListener('abort', () => x.abort());
        x.send(file);
      });
    },
    async unstore(paths) { for (const part of cut(paths.filter(p => !p.startsWith('gn/')), 200)) must(await bucket().remove(part)); },
    /* a piece of a file, asked for with the own pass: there is no address in it that works for somebody else */
    async part(f, a, b) {
      const at = `${url}/storage/v1/object/authenticated/files/${f.path.split('/').map(encodeURIComponent).join('/')}`, head = { apikey: key, authorization: `Bearer ${await token()}` };
      let r; try { r = await fetch(at, { headers: { ...head, range: `bytes=${a}-${b - 1}` } }); } catch (e) { r = a ? null : await fetch(at, { headers: head }); if (!r) throw e; }      // a browser that may not ask for a part gets all of it
      if (!r.ok) throw Object.assign(new Error('file'), { code: r.status >= 500 ? r.status : 'missing' });
      return { data: await r.arrayBuffer(), whole: r.status !== 206 };
    },
    number: () => { try { return '+' + JSON.parse(localStorage.getItem(KEPT)).user.email.split('@')[0]; } catch { return ''; } },
    async url(f, save) {
      const { data, error } = await bucket().createSignedUrl(f.path, save ? 60 : 3600, viewable(f) && !save ? {} : { download: f.name || true });
      if (error) throw Object.assign(new Error('file'), { code: 'missing' });
      return data.signedUrl;
    },
    async text(f) {
      if (isBuilt(f)) { const d = await rpc('lesson', { f: f.id }); if (!d) throw Object.assign(new Error('file'), { code: 'missing' }); return pageOf(d); }
      const { data, error } = await bucket().download(f.path);
      if (error) throw Object.assign(new Error('file'), { code: 'missing' });
      return data.text();
    },
    markDone: (f, yes) => rpc('mark_done', { f, yes }),
    practise: mins => rpc('practise', { mins }),
    loadStudy: f => rpc('load_study', { f }),
    saveStudy: (f, work, at) => rpc('save_study', { f, work, at }),
    track: (f, t) => rpc('track', { f, opened: !!t.open, mins: t.min || 0, done: t.pct ?? null, points: t.items || null, quiz: t.quiz?.length ? t.quiz : null, wrong: t.miss || null }),
  };
}
