/* A stand-in for Supabase on this machine: a real Postgres engine (PGlite) with the real
   db/schema.sql and the real db/accounts.js behind the same web addresses. Serves the site too.
     node test/server.mjs [port]
   POST /_test/reset   GET /_test/sql?q=…   GET /_test/offline?on=1   GET /_test/fail?uploads=1 (the next uploads break off)   GET /_test/slow?ms=500 (uploads take their time)   GET /_test/rang (what went to phones)   GET /_test/nolink?on=1 (no tokens to sign in with)   GET /_test/next?v=2 (the site as if a newer version was published) */
import { createServer } from 'node:http';
import { createHash, createHmac } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { handler } from '../db/accounts.js';
import { handler as bell } from '../db/ring.js';

const ROOT = new URL('../', import.meta.url), PORT = +(process.argv[2] || 8124), BASE = `http://127.0.0.1:${PORT}`;
const read = f => readFileSync(new URL(f, ROOT), 'utf8');
const b64 = s => Buffer.from(s).toString('base64url'), sign = s => createHmac('sha256', 'test').update(s).digest('base64url');
const jwt = c => { const h = b64('{"alg":"HS256","typ":"JWT"}') + '.' + b64(JSON.stringify(c)); return h + '.' + sign(h); };
const claims = t => { const [h, c, s] = t.split('.'); if (s !== sign(h + '.' + c)) throw Object.assign(new Error('bad token'), { code: 401 }); const x = JSON.parse(Buffer.from(c, 'base64url')); if (x.exp && x.exp < Date.now() / 1000) throw Object.assign(new Error('JWT expired'), { code: 401 }); return x; };
const ANON = jwt({ role: 'anon' }), SERVICE = jwt({ role: 'service_role' });
const accounts = handler({ url: BASE, secret: SERVICE, homes: [`http://localhost:${PORT}`], lists: BASE + '/_test/leaks/' });      // a fingerprint belongs to a name, not to a number: open the site as localhost to try it
/* passwords that were stolen before, as far as this machine is concerned */
const STOLEN = ['12345678', 'password1', 'mahmoud123'].map(x => createHash('sha1').update(x).digest('hex').toUpperCase());
/* the page names the real addresses; here they are on this machine */
const CONF = read('config.js'), REAL = [/url: '(https:\/\/[^/']+)/.exec(CONF)[1], /stage: '(https:\/\/[^/']+)/.exec(CONF)[1]], here = t => t.replaceAll(REAL[0], BASE).replaceAll(REAL[1], `http://127.0.0.1:${PORT + 1}`);
const rang = [], vault = { bell: 'test-bell', vapid: null };
const ring = bell({ url: BASE, secret: SERVICE, subject: BASE, send: async (u, o) => { rang.push({ to: u, size: o.body.length }); return new Response('', { status: 201 }); } });
let db, blobs, offline = false, broken = 0, slow = 0, nolink = false, next = ''; const tokens = new Map();
async function reset() { db = new PGlite(); blobs = new Map(); offline = false; await db.exec(read('test/stub.sql')); await db.exec(read('db/schema.sql')); }
await reset();

const id = s => '"' + s.replace(/"/g, '""') + '"';
const run = (c, f) => db.transaction(async t => {
  await t.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(c)]);
  await t.exec('set local role ' + { anon: 'anon', authenticated: 'authenticated', service_role: 'service_role' }[c.role]);
  return f(t);
});

async function rest(req, url, c, body) {
  const path = url.pathname.slice('/rest/v1/'.length), prefer = req.headers.prefer || '';
  if (path === 'rpc/ring_keys') { if (c.role !== 'service_role') return [403, { code: '42501', message: 'permission denied' }]; vault.vapid ??= body?.fresh ?? null; return [200, vault]; }       // on the real database: db/reminders.sql
  if (path.startsWith('rpc/')) {
    const fn = path.slice(4), sig = (await db.query("select proargnames n, array(select format_type(x,null) from unnest(proargtypes) x) t, prorettype::regtype::text r from pg_proc where proname=$1 and pronamespace='public'::regnamespace", [fn])).rows[0];
    if (!sig) return [404, { code: 'PGRST202', message: 'Could not find the function' }];
    const a = Object.entries(body || {}); for (const [k] of a) if (!(sig.n || []).includes(k)) return [404, { code: 'PGRST202', message: 'Could not find the function with ' + k }];
    const r = await run(c, t => t.query(`select to_jsonb(public.${id(fn)}(${a.map(([k], i) => `${id(k)} => $${i + 1}::text::${sig.t[sig.n.indexOf(k)]}`).join(', ')})) as r`, a.map(([k, v]) => v === null ? null : sig.t[sig.n.indexOf(k)].endsWith('[]') ? `{${v.join(',')}}` : typeof v === 'object' ? JSON.stringify(v) : String(v))));
    return sig.r === 'void' ? [204, null] : [200, r.rows[0].r];
  }
  const args = [], where = [];
  for (const [k, v] of url.searchParams) {
    if (['select', 'order', 'limit', 'on_conflict', 'columns'].includes(k)) continue;
    const m = /^(eq|neq|in|is|not\.is)\.(.*)$/s.exec(v); if (!m) return [400, { message: 'filter ' + v }];
    if (m[1] === 'in') { const list = m[2].slice(1, -1).split(',').filter(Boolean).map(x => x.replace(/^"|"$/g, '')); where.push(`${id(k)}::text in (${list.map(x => `$${args.push(x)}`).join(',') || 'null'})`); }
    else if (m[1].endsWith('is')) where.push(`${id(k)} is ${m[1] === 'not.is' ? 'not ' : ''}${{ null: 'null', true: 'true', false: 'false' }[m[2]]}`);
    else where.push(`${id(k)}::text ${m[1] === 'eq' ? '=' : '<>'} $${args.push(m[2])}`);
  }
  const cond = where.length ? ' where ' + where.join(' and ') : '', T = `public.${id(path)}`, back = prefer.includes('return=representation');
  const cols = (url.searchParams.get('select') || '*').split(',').map(x => x === '*' ? '*' : id(x.trim())).join(',');
  let q;
  if (req.method === 'GET') q = `select ${cols} from ${T}${cond} limit ${+(url.searchParams.get('limit') || 1000)}`;
  else if (!cond && req.method !== 'POST') return [400, { code: '21000', message: 'needs a filter' }];
  else if (req.method === 'DELETE') q = `delete from ${T}${cond} returning *`;
  else {
    const rows = Array.isArray(body) ? body : [body], keys = [...new Set(rows.flatMap(Object.keys))]; args.push(JSON.stringify(req.method === 'POST' ? rows : body));
    if (req.method === 'PATCH') q = `update ${T} set (${keys.map(id)}) = row(${keys.map(k => `(jsonb_populate_record(null::${T}, $${args.length}::text::jsonb)).${id(k)}`)})${cond} returning *`;
    else { const key = url.searchParams.get('on_conflict'); q = `insert into ${T} (${keys.map(id)}) select ${keys.map(id)} from jsonb_populate_recordset(null::${T}, $1::text::jsonb)${key ? ` on conflict (${key.split(',').map(id)}) do ${prefer.includes('ignore-duplicates') ? 'nothing' : 'update set ' + keys.map(k => `${id(k)}=excluded.${id(k)}`)}` : ''} returning *`; }
  }
  const r = await run(c, t => t.query(`with x as (${q}) select coalesce(jsonb_agg(to_jsonb(x)),'[]') r from x`.replace(/^with x as \((select|insert|update|delete)/, (m, v) => m), args));
  let out = r.rows[0].r; if (req.method !== 'GET' && !back) return [req.method === 'POST' ? 201 : 204, null];
  if ((req.headers.accept || '').includes('pgrst.object')) { if (out.length !== 1) return [406, { code: 'PGRST116', message: 'Cannot coerce the result to a single JSON object' }]; out = out[0]; }
  return [req.method === 'POST' ? 201 : 200, out];
}

const userOut = u => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, user_metadata: u.meta || {}, app_metadata: {}, created_at: u.created_at });
const began = new Map(), session = (u, how, sid = crypto.randomUUID()) => { const exp = (Date.now() / 1000 | 0) + 3600; if (how) began.set(sid, [{ method: how, timestamp: exp - 3600 }]); return { access_token: jwt({ sub: u.id, role: 'authenticated', email: u.email, exp, session_id: sid, amr: began.get(sid) || [] }), token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: `r.${u.id}.${sid}`, user: userOut(u) }; };
async function auth(req, url, c, body) {
  const p = url.pathname.slice('/auth/v1/'.length), one = async (q, a) => (await db.query(q, a)).rows[0];
  if (p === 'token') {
    const word = url.searchParams.get('grant_type') === 'password', u = word ? await one('select * from auth.users where email=$1 and pass=$2', [body.email, body.password]) : await one('select * from auth.users where id=$1', [String(body.refresh_token).split('.')[1]]);
    return u ? [200, session(u, word && 'password', word ? undefined : String(body.refresh_token).split('.')[2])] : [400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }];
  }
  if (p === 'logout') return [204, null];
  if (p === 'verify') { const id = tokens.get(body.token_hash); tokens.delete(body.token_hash); const u = id && body.type === 'email' && await one('select * from auth.users where id=$1', [id]); return u ? [200, session(u, 'otp')] : [403, { code: 403, error_code: 'otp_expired', msg: 'Email link is invalid or has expired' }]; }
  if (p === 'admin/generate_link') {
    if (c.role !== 'service_role') return [403, { msg: 'not admin' }]; const u = await one('select * from auth.users where email=$1', [body.email]); if (!u || nolink) return [404, { code: 404, error_code: 'user_not_found', msg: 'User not found' }];
    const hashed_token = createHmac('sha256', 'link').update(String(Math.random())).digest('hex').slice(0, 56); tokens.set(hashed_token, u.id); return [200, { ...userOut(u), action_link: '', email_otp: '000000', hashed_token, verification_type: body.type }];
  }
  if (p === 'user') { const u = c.sub && await one('select * from auth.users where id=$1', [c.sub]); if (!u) return [403, { code: 403, error_code: 'user_not_found', msg: 'User not found' }]; if (req.method === 'PUT' && body.password) await db.query('update auth.users set pass=$1 where id=$2', [body.password, u.id]); return [200, userOut(u)]; }
  if (p.startsWith('admin/users')) {
    if (c.role !== 'service_role') return [403, { msg: 'not admin' }];
    const uid = p.split('/')[2];
    if (req.method === 'POST') { if (await one('select 1 from auth.users where email=$1', [body.email])) return [422, { code: 422, error_code: 'email_exists', msg: 'A user with this email address has already been registered' }]; return [200, userOut(await one('insert into auth.users(email,pass,meta) values ($1,$2,$3) returning *', [body.email, body.password, body.user_metadata || {}]))]; }
    if (req.method === 'PUT') return [200, userOut(await one('update auth.users set email=coalesce($1,email), pass=coalesce($2,pass) where id=$3 returning *', [body.email ?? null, body.password ?? null, uid]))];
    if (req.method === 'DELETE') { await db.query('delete from auth.users where id=$1', [uid]); return [200, {}]; }
  }
  return [404, { msg: 'no ' + p }];
}

async function storage(req, res, url, c, raw, body) {
  const p = decodeURIComponent(url.pathname.slice('/storage/v1/object/'.length)), err = (s, m) => send(res, s, { statusCode: String(s), error: m, message: m });
  const visible = async n => (await run(c, t => t.query("select mime from storage.objects where bucket_id='files' and name=$1", [n]))).rows[0];
  const out = (n, dl) => { const b = blobs.get(n); res.writeHead(200, { ...CORS, 'content-type': /html/.test(b.type) ? 'text/plain' : b.type, ...(dl === null ? {} : { 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(dl)}` }) }); res.end(b.data); };
  if (p.startsWith('sign/files/')) {
    const n = p.slice(11);
    if (req.method === 'GET') return claims(url.searchParams.get('token')).url === n ? out(n, url.searchParams.get('download')) : err(400, 'bad token');
    return await visible(n) ? send(res, 200, { signedURL: `/object/sign/files/${n}?token=${jwt({ url: n, exp: Date.now() / 1000 + 60 })}` }) : err(400, 'Object not found');
  }
  if (p === 'list/files') return send(res, 200, (await run(c, t => t.query("select name from storage.objects where bucket_id='files'"))).rows);
  const n = p.replace(/^(authenticated\/)?files\//, '');
  const part = /^bytes=(\d+)-(\d+)$/.exec(req.headers.range || '');
  if (req.method === 'GET' && part && await visible(n)) { const b = blobs.get(n), d = b.data.subarray(+part[1], +part[2] + 1); res.writeHead(206, { ...CORS, 'content-type': b.type, 'content-range': `bytes ${part[1]}-${+part[1] + d.length - 1}/${b.data.length}` }); return res.end(d); }
  if (req.method === 'GET') return await visible(n) ? out(n, null) : err(400, 'Object not found');
  if (req.method === 'DELETE') { const gone = (await run(c, t => t.query("delete from storage.objects where bucket_id='files' and name = any($1) returning name", [body.prefixes]))).rows; gone.forEach(x => blobs.delete(x.name)); return send(res, 200, gone); }
  if (!/^[\w!\-.*'()& $@=;:+,?/]+$/.test(n)) return err(400, 'Invalid key: ' + n);
  if (raw.length > 52428800) return err(413, 'The object exceeded the maximum allowed size');
  try { await run(c, t => t.query("insert into storage.objects(bucket_id,name,mime) values ('files',$1,$2)", [n, req.headers['content-type']])); }
  catch (e) { return err(e.code === '23505' ? 409 : 403, e.message); }
  blobs.set(n, { data: raw, type: req.headers['content-type'] }); send(res, 200, { Key: 'files/' + n, path: n });
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const send = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json', ...CORS }); res.end(body === null ? '' : JSON.stringify(body)); };
createServer(async (req, res) => {
  const url = new URL(req.url, BASE), p = url.pathname;
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }
  const chunks = []; for await (const x of req) chunks.push(x); const raw = Buffer.concat(chunks);
  let body; try { body = /json/.test(req.headers['content-type'] || '') && raw.length ? JSON.parse(raw) : undefined; } catch { body = undefined; }
  try {
    if (p === '/_test/reset') { await reset(); return send(res, 200, {}); }
    if (p === '/_test/sql') return send(res, 200, (await db.query(url.searchParams.get('q'))).rows);
    if (p === '/_test/fail') { broken = +url.searchParams.get('uploads'); return send(res, 200, {}); }
    if (p === '/_test/slow') { slow = +url.searchParams.get('ms'); return send(res, 200, {}); }
    if (p === '/_test/nolink') { nolink = url.searchParams.get('on') === '1'; return send(res, 200, {}); }
    if (p === '/_test/next') { next = url.searchParams.get('v') || ''; return send(res, 200, {}); }
    if (p === '/_test/rang') return send(res, 200, rang.splice(0));
    if (p === '/_test/offline') { offline = url.searchParams.get('on') === '1'; return send(res, 200, {}); }
    if (p.startsWith('/_test/leaks/')) { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end([...STOLEN.filter(x => x.startsWith(p.slice(13))).map(x => x.slice(5) + ':42'), '0'.repeat(35) + ':0'].join('\r\n')); }
    if (p === '/config.js') { res.writeHead(200, { 'content-type': MIME['.js'], 'cache-control': 'no-store' }); return res.end(`window.GN_CONFIG={url:${JSON.stringify(BASE)},key:${JSON.stringify(ANON)},push:true,stage:'http://127.0.0.1:${PORT + 1}/stage/'}`); }
    if (/^\/(rest|auth|storage|functions)\//.test(p)) {
      if (offline) return req.socket.destroy();
      if (slow && req.method === 'POST' && /^\/storage\/v1\/object\/files\//.test(p)) await new Promise(r => setTimeout(r, slow));
      if (broken && req.method === 'POST' && /^\/storage\/v1\/object\/files\//.test(p)) { broken--; return send(res, 500, { statusCode: '500', error: 'InternalError', message: 'broken off' }); }
      if (!req.headers.apikey && !p.startsWith('/storage/v1/object/sign/')) return send(res, 401, { message: 'No API key found in request' });
      if (/^\/functions\/v1\/(accounts|ring)$/.test(p)) { const r = await (p.endsWith('ring') ? ring : accounts)(new Request(BASE + req.url, { method: 'POST', headers: req.headers, body: raw })); res.writeHead(r.status, Object.fromEntries(r.headers)); return res.end(await r.text()); }
      const t = /^Bearer (.+)$/.exec(req.headers.authorization || '')?.[1] || req.headers.apikey, c = t ? claims(t) : { role: 'anon' };
      if (p.startsWith('/storage/')) return await storage(req, res, url, c, raw, body);
      return send(res, ...await (p.startsWith('/rest/') ? rest : auth)(req, url, c, body));
    }
    let f = new URL('.' + decodeURIComponent(p), ROOT);
    if (existsSync(f) && statSync(f).isDirectory()) f = new URL('.' + p.replace(/\/?$/, '/index.html'), ROOT);
    if (!existsSync(f)) { res.writeHead(404); return res.end('not found'); }
    if (/\/(index\.html)$/.test(f.pathname)) { const t = here(readFileSync(f, 'utf8')); res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-store' }); return res.end(next ? t.replace(/(app\.js\?v=\w+)/g, '$1' + next) : t); }
    const newer = next && /\/(index\.html|sw\.js)$/.test(f.pathname) && readFileSync(f, 'utf8').replace(/(app\.js\?v=\w+)/g, '$1' + next).replace(/(SHELL = 'gn-\w+)/, '$1' + next);
    res.writeHead(200, { 'content-type': MIME[extname(f.pathname)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(newer || readFileSync(f));
  } catch (e) {
    const http = e.code === 401 ? 401 : e.code === '42501' ? 403 : e.code === '23505' ? 409 : /^(2|P0)/.test(e.code || '') ? 400 : 500;
    if (http === 500) console.error(req.method, req.url, e.message);
    send(res, http, { code: String(e.code || 500), message: e.message, details: e.detail || null, hint: null });
  }
}).listen(PORT, '127.0.0.1', () => console.log(BASE));
/* the second address, where lessons are played. It belongs to whichever name this site was opened with */
createServer((req, res) => {
  const from = /^http:\/\/(localhost|127\.0\.0\.1):\d+/.exec(req.headers.referer || '')?.[0] || BASE; if (!/^\/stage\/(\?|$)/.test(req.url)) { res.writeHead(404); return res.end(); }
  if (offline) return req.socket.destroy();
  res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-store' }); res.end(read('src/stage.txt').replace(/const HOME = '[^']+'/, `const HOME = '${from}'`));
}).listen(PORT + 1, '127.0.0.1');
