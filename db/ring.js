/* Supabase Edge Function "ring" (deploy without JWT verification): sends reminders to phones.
   The clock in the database (db/reminders.sql) calls it with the list of what is due; somebody who
   is signed in can call it to try his own phones. Web push: RFC 8291 (contents) and RFC 8292 (who is sending).
   Its two keys live in the vault of the database and are read with the server's own key, ring_keys():
   the password of the clock, and the key the platform signs with. The latter is made here, the first time it is needed. */

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info', 'access-control-allow-methods': 'POST, OPTIONS' };
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } });
const utf8 = s => new TextEncoder().encode(s);
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const raw = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const join = (...parts) => { const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const derive = async (secret, salt, info, length) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']), length * 8));

/* the message, readable by that one phone only. `mine` and `salt` are given in tests */
export async function seal(text, { key, auth }, mine, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const theirs = raw(key); mine ??= await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const own = new Uint8Array(await crypto.subtle.exportKey('raw', mine.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, mine.privateKey, 256));
  const ikm = await derive(shared, raw(auth), join(utf8('WebPush: info\0'), theirs, own), 32);
  const cek = await derive(ikm, salt, utf8('Content-Encoding: aes128gcm\0'), 16), nonce = await derive(ikm, salt, utf8('Content-Encoding: nonce\0'), 12);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']), join(utf8(text), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, own.length]), own, body);
}
/* who is sending: a signed note for the push service */
export async function note(endpoint, jwk, subject, now = Date.now()) {
  const part = o => b64(utf8(JSON.stringify(o))), head = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 43200, sub: subject });
  const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, d: jwk.d }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, utf8(head)), pub = b64(join(new Uint8Array([4]), raw(jwk.x), raw(jwk.y)));
  return `vapid t=${head}.${b64(sig)}, k=${pub}`;
}

export function handler({ url, secret, subject, send = fetch }) {
  const own = { apikey: secret, 'content-type': 'application/json', ...(secret.startsWith('sb_') ? {} : { authorization: `Bearer ${secret}` }) };
  const rest = (path, method = 'GET', body) => fetch(`${url}/rest/v1/${path}`, { method, headers: own, body: body && JSON.stringify(body) });
  let kept; const ask = async body => { const r = await rest('rpc/ring_keys', 'POST', body); if (!r.ok) throw new Error('ring_keys ' + r.status); return r.json(); };
  async function keys() {
    if (kept) return kept;
    let k = await ask({});
    if (!k.vapid) { const { x, y, d } = await crypto.subtle.exportKey('jwk', (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])).privateKey); k = await ask({ fresh: { x, y, d } }); }       // what comes back is the one that was kept
    return kept = k;
  }
  async function push(x) {
    const { vapid } = await keys(), r = await send(x.endpoint, { method: 'POST', headers: { authorization: await note(x.endpoint, vapid, subject), ttl: '1800', urgency: 'high', 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream' }, body: await seal(JSON.stringify({ title: x.title, body: x.body, url: x.url, tag: x.tag }), x) });
    if (r.status === 404 || r.status === 410) await rest(`pushes?endpoint=eq.${encodeURIComponent(x.endpoint)}`, 'DELETE');          // that phone does not want them any more
    else if (!r.ok) console.error('push', new URL(x.endpoint).host, r.status, (await r.text()).slice(0, 200));
    return r.ok;
  }
  const same = (a, b) => { if (!a || !b || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

  return async req => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
    try {
      const b = await req.json().catch(() => ({}));
      let list; const clock = req.headers.get('x-ring');
      if (clock) { if (!same(clock, (await keys()).bell)) return reply(403, { error: 'not-allowed' }); list = Array.isArray(b.list) ? b.list.slice(0, 500) : []; }
      else {
        const authorization = req.headers.get('authorization') || '', r = authorization && await fetch(`${url}/rest/v1/rpc/whoami`, { method: 'POST', headers: { apikey: req.headers.get('apikey') || secret, authorization, 'content-type': 'application/json' }, body: '{}' }), me = r?.ok ? await r.json() : null;
        if (!['admin', 'instructor', 'student'].includes(me?.role)) return reply(403, { error: 'not-allowed' });
        if (b.do === 'key') { const { x, y } = (await keys()).vapid; return reply(200, { key: b64(join(new Uint8Array([4]), raw(x), raw(y))) }); }
        list = (await (await rest(`pushes?select=endpoint,key,auth&person_id=eq.${me.id}`)).json()).map(p => ({ ...p, title: 'GN+', body: 'التذكير شغال على الموبايل ده.', url: '', tag: 'try' }));
      }
      const done = await Promise.all(list.map(x => push(x).catch(e => { console.error(e.message); return false; })));
      return reply(200, { sent: done.filter(Boolean).length, of: list.length });
    } catch (e) { console.error(e.message); return reply(500, { error: 'server' }); }
  };
}

if (globalThis.Deno) {
  const env = k => Deno.env.get(k);
  Deno.serve(handler({
    url: env('SUPABASE_URL'), secret: JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}').default || env('SUPABASE_SERVICE_ROLE_KEY'), subject: 'https://mahmoudsparrow1.github.io',
  }));
}
