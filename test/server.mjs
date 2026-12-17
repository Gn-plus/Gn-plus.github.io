/* A stand-in for Firebase on this machine: sign-in and Firestore's REST calls,
   guarded by the real firestore.rules through rules.mjs. Also serves the site.
     node test/server.mjs [port]        site + fake Firebase on one port
   POST /_test/reset empties it, GET /_test/dump shows every document. */
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname } from 'node:path';
import { parse, check } from './rules.mjs';

const ROOT = new URL('../', import.meta.url);
const PORT = +(process.argv[2] || 8123);
const P = 'projects/demo-mm/databases/(default)/documents/';
const rules = parse(readFileSync(new URL('firestore.rules', ROOT), 'utf8'));
let docs, accounts, resets, offline = false;
const reset = () => { docs = new Map(); accounts = new Map(); resets = []; offline = false; };
reset();

/* ---- values ---- */
const dec = v => {
  const [k, x] = Object.entries(v)[0];
  if (k === 'mapValue') return new Map(Object.entries(x.fields || {}).map(([a, b]) => [a, dec(b)]));
  if (k === 'arrayValue') return (x.values || []).map(dec);
  if (k === 'integerValue') return Number(x);
  if (k === 'timestampValue') return { ts: Date.parse(x) };
  if (k === 'bytesValue') return new Uint8Array(Buffer.from(x, 'base64'));
  return k === 'nullValue' ? null : x;
};
const enc = v => v === null ? { nullValue: null } : typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v }
  : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v })
  : v instanceof Uint8Array ? { bytesValue: Buffer.from(v).toString('base64') } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } }
  : v instanceof Map ? { mapValue: { fields: fields(v) } } : { timestampValue: new Date(v.ts).toISOString() };
const fields = m => Object.fromEntries([...m].map(([k, v]) => [k, enc(v)]));
const wire = (p, m) => ({ name: P + p, fields: fields(m), createTime: '2026-01-01T00:00:00Z', updateTime: '2026-01-01T00:00:00Z' });
const clone = v => v instanceof Map ? new Map([...v].map(([k, x]) => [k, clone(x)])) : Array.isArray(v) ? v.map(clone) : v;
const steps = p => [...p.matchAll(/`((?:[^`\\]|\\.)*)`|([^.`]+)/g)].map(m => m[2] ?? m[1].replace(/\\(.)/g, '$1'));
const getAt = (m, s) => s.reduce((o, k) => o instanceof Map ? o.get(k) : undefined, m);
function setAt(m, s, v) {
  s.slice(0, -1).forEach(k => { if (!(m.get(k) instanceof Map)) m.set(k, new Map()); m = m.get(k); });
  v === undefined ? m.delete(s.at(-1)) : m.set(s.at(-1), v);
}

/* ---- firestore ---- */
const who = req => {
  const t = /^Bearer (.+)$/.exec(req.headers.authorization || '')?.[1];
  if (!t || t === 'owner') return null;
  const c = JSON.parse(Buffer.from(t.split('.')[1], 'base64url'));
  return { uid: c.user_id, token: { email: c.email } };
};
const may = (method, path, auth, before, after, time) => check(rules, { method, path, auth, before, after, time, read: p => docs.get(p) ?? null });
const deny = (res, r) => send(res, 403, { error: { code: 403, status: 'PERMISSION_DENIED', message: 'Missing or insufficient permissions.', why: r?.why } });
function commit(body, auth, res) {
  const time = Date.now(), next = [];
  for (const w of body.writes) {
    const path = (w.delete || w.update.name).slice(P.length), before = docs.get(path) ?? null;
    if (w.delete) {
      const r = may('delete', path, auth, before, null, time); if (!r.allowed) return deny(res, r);
      next.push([path, null]); continue;
    }
    if (w.currentDocument?.exists && !before) return send(res, 404, { error: { code: 404, status: 'NOT_FOUND', message: 'No document to update' } });
    const given = dec({ mapValue: { fields: w.update.fields || {} } });
    let after = given;
    if (w.updateMask) {
      after = before ? clone(before) : new Map();
      for (const f of w.updateMask.fieldPaths || []) setAt(after, steps(f), getAt(given, steps(f)));
    }
    for (const t of w.updateTransforms || []) {
      const s = steps(t.fieldPath), old = getAt(after, s);
      setAt(after, s, t.setToServerValue ? { ts: time } : t.increment ? (typeof old === 'number' ? old : 0) + dec(t.increment)
        : t.appendMissingElements ? [...(Array.isArray(old) ? old : []), ...(t.appendMissingElements.values || []).map(dec)] : old);
    }
    const r = may(before ? 'update' : 'create', path, auth, before, after, time);
    if (!r.allowed) return deny(res, r);
    next.push([path, after]);
  }
  for (const [p, m] of next) m ? docs.set(p, m) : docs.delete(p);
  send(res, 200, { writeResults: next.map(() => ({ updateTime: new Date(time).toISOString() })), commitTime: new Date(time).toISOString() });
}
function query(parent, q, auth, res) {
  const col = (parent ? parent + '/' : '') + q.from[0].collectionId, depth = col.split('/').length + 1;
  const f = q.where?.fieldFilter, want = f && dec(f.value);
  const hits = [...docs].filter(([p, m]) => p.startsWith(col + '/') && p.split('/').length === depth && (!f || m.get(f.field.fieldPath) === want));
  /* Firebase refuses a query that could return something forbidden, even when nothing matches */
  const probe = hits.length ? hits : [[col + '/none', f ? new Map([[f.field.fieldPath, want]]) : new Map()]];
  for (const [p, m] of probe) { const r = may('list', p, auth, m, null, Date.now()); if (!r.allowed) return deny(res, r); }
  send(res, 200, hits.length ? hits.map(([p, m]) => ({ document: wire(p, m), readTime: new Date().toISOString() })) : [{ readTime: new Date().toISOString() }]);
}

/* ---- sign-in ---- */
const token = a => ['{"alg":"none"}', JSON.stringify({ user_id: a.id, sub: a.id, email: a.email, iat: Date.now() / 1000 | 0, exp: (Date.now() / 1000 | 0) + 3600 }), ''].map(s => Buffer.from(s).toString('base64url')).join('.');
const session = a => ({ localId: a.id, email: a.email, idToken: token(a), refreshToken: 'r-' + a.id, expiresIn: '3600' });
const bad = (res, message) => send(res, 400, { error: { code: 400, message } });
function identity(act, b, res) {
  const byToken = () => accounts.get(JSON.parse(Buffer.from(b.idToken.split('.')[1], 'base64url')).email);
  if (act === 'signUp') {
    if (accounts.has(b.email)) return bad(res, 'EMAIL_EXISTS');
    if ((b.password || '').length < 6) return bad(res, 'WEAK_PASSWORD : Password should be at least 6 characters');
    const a = { id: 'uid' + (accounts.size + 1) + Math.random().toString(36).slice(2, 8), email: b.email, password: b.password };
    accounts.set(b.email, a); return send(res, 200, session(a));
  }
  if (act === 'signInWithPassword') { const a = accounts.get(b.email); return a?.password === b.password ? send(res, 200, session(a)) : bad(res, 'INVALID_LOGIN_CREDENTIALS'); }
  if (act === 'lookup') { const a = byToken(); return send(res, 200, { users: [{ localId: a.id, email: a.email, providerUserInfo: [{ providerId: 'password', email: a.email }] }] }); }
  if (act === 'sendOobCode') { resets.push({ email: b.email, code: 'code' + resets.length }); return send(res, 200, { email: b.email }); }
  if (act === 'resetPassword') {
    const r = resets.find(x => x.code === b.oobCode); if (!r) return bad(res, 'INVALID_OOB_CODE');
    if (b.newPassword) accounts.get(r.email).password = b.newPassword;
    return send(res, 200, { email: r.email, requestType: 'PASSWORD_RESET' });
  }
  if (act === 'update') { const a = byToken(); if (b.password) a.password = b.password; return send(res, 200, session(a)); }
  bad(res, 'UNKNOWN ' + act);
}

/* ---- http ---- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
function send(res, code, body, type = 'application/json') { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', ...CORS }); res.end(type === 'application/json' && !Buffer.isBuffer(body) ? JSON.stringify(body) : body); }
createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'), p = decodeURIComponent(url.pathname);
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }
  let raw = ''; for await (const c of req) raw += c;
  const body = () => raw ? JSON.parse(raw) : {};
  try {
    if (p === '/_test/reset') { reset(); return send(res, 200, {}); }
    if (p === '/_test/offline') { offline = url.searchParams.get('on') === '1'; return send(res, 200, {}); }
    if (p === '/_test/dump') return send(res, 200, { resets, docs: Object.fromEntries([...docs].map(([k, m]) => [k, fields(m)])) });
    if (p === '/config.js') return send(res, 200, `window.MM_CONFIG={apiKey:'fake',projectId:'demo-mm',appId:'1',emu:{auth:'http://127.0.0.1:${PORT}',db:['127.0.0.1',${PORT}]}}`, MIME['.js']);
    const id = /\/identitytoolkit\.googleapis\.com\/v1\/accounts:(\w+)/.exec(p) || /\/v2\/(recaptchaConfig)/.exec(p);
    if (id) return id[1] === 'recaptchaConfig' ? send(res, 200, {}) : identity(id[1], body(), res);
    if (/\/securetoken\./.test(p)) { const r = new URLSearchParams(raw).get('refresh_token')?.slice(2), a = [...accounts.values()].find(x => x.id === r); return send(res, 200, { access_token: token(a), id_token: token(a), refresh_token: 'r-' + a.id, expires_in: '3600', user_id: a.id }); }
    if (p.startsWith('/v1/projects/')) {
      if (offline) { req.socket.destroy(); return; }
      const auth = who(req), rest = p.slice('/v1/'.length);
      if (rest.endsWith(':commit')) return commit(body(), auth, res);
      if (rest.endsWith(':batchGet')) {
        const out = [];
        for (const n of body().documents) {
          const path = n.slice(P.length), m = docs.get(path) ?? null, r = may('get', path, auth, m, null, Date.now());
          if (!r.allowed) return deny(res, r);
          out.push(m ? { found: wire(path, m), readTime: new Date().toISOString() } : { missing: n, readTime: new Date().toISOString() });
        }
        return send(res, 200, out);
      }
      if (rest.endsWith(':runQuery')) return query(rest.slice(P.length - 1, -':runQuery'.length).replace(/^\//, ''), body().structuredQuery, auth, res);
      if (req.method === 'GET') {
        const path = rest.slice(P.length), coll = path.split('/').length % 2 === 1;
        const r = may(coll ? 'list' : 'get', coll ? path + '/none' : path, auth, coll ? new Map() : docs.get(path) ?? null, null, Date.now());
        if (!r.allowed) return deny(res, r);
        const m = docs.get(path);
        return coll ? send(res, 200, {}) : m ? send(res, 200, wire(path, m)) : send(res, 404, { error: { code: 404, status: 'NOT_FOUND', message: `Document "${P + path}" not found.` } });
      }
    }
    let f = new URL('.' + p, ROOT);
    if (existsSync(f) && statSync(f).isDirectory()) f = new URL(p.replace(/\/?$/, '/index.html').slice(1), ROOT);
    if (existsSync(f)) return send(res, 200, readFileSync(f), MIME[extname(f.pathname)] || 'application/octet-stream');
    send(res, 404, 'not found', 'text/plain');
  } catch (e) { console.error(req.method, p, e); send(res, 500, { error: { code: 500, message: String(e) } }); }
}).listen(PORT, '127.0.0.1', () => console.log('http://127.0.0.1:' + PORT));
