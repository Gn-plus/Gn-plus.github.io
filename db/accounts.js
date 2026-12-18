/* Supabase Edge Function "accounts" (deploy without JWT verification).
   The few things that need the server's own key: making logins and passwords.
   People sign in with their mobile number. Behind it sits an address on ".invalid",
   a domain that can never receive mail, so nothing can be reset by e-mail. Whoever forgot
   the password shows with a fingerprint who it is (a passkey), or asks the office for a link.

   join       anybody: ask for an account                     {kind,name,phone,password,level,note,academy}
   hello      anybody with a link: whose link is this?        {code}
   claim      anybody with a link: choose a password          {code,password}
   forgot     anybody: the office should send me a link       {phone}
   challenge  anybody: what a fingerprint has to sign
   touch      anybody with a fingerprint we know: come in     {id,data,auth,sig}
   enrol      after signing in: know me by this fingerprint   {id,key,alg}
   unlearn    after signing in: forget my fingerprints
   weigh      after signing in: is this password a safe one?  {password}
   set        office: choose a password for somebody          {person,password}
   phone      office: the number changed                      {person}
   remove     office: take a login away                       {person} or {request} */

const LOGIN = phone => `${phone}@gnplus.invalid`;
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
  'access-control-allow-methods': 'POST, OPTIONS',
};
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } });
const stop = (status, error) => { throw Object.assign(new Error(error), { status, error }); };
const clean = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/* the same rule as app.phone() in schema.sql */
export function phoneOf(t) {
  const n = String(t ?? '').replace(/[٠-٩]/g, c => c.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, c => c.charCodeAt(0) - 0x6f0).replace(/\D/g, '').replace(/^00/, '');
  return /^01\d{9}$/.test(n) ? '2' + n : /^1\d{9}$/.test(n) ? '20' + n : n;
}
const utf = s => new TextEncoder().encode(s), text = b => new TextDecoder().decode(b), hash = async b => new Uint8Array(await crypto.subtle.digest('SHA-256', b));
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join(''), sha = async s => hex(await hash(utf(s)));
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), raw = s => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const random = n => crypto.getRandomValues(new Uint8Array(n)), same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/* ---- fingerprints. The phone keeps a key that signs only after a fingerprint, a face or the code of its lock; we keep the other half ---- */
const ALG = { '-7': { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' }, '-257': { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } };      // the two that phones and Windows use
const ID = /^[\w-]{16,1400}$/, keyOf = (key, alg) => crypto.subtle.importKey('spki', raw(key), ALG[alg], false, ['verify']);
/* the signature of a phone is two numbers in a wrapping (DER); here they have to be 32 bytes each */
function unwrap(der) {
  let at = 2; const out = new Uint8Array(64);
  if (der[0] !== 0x30 || der[1] !== der.length - 2) throw new Error('signature');
  for (const end of [32, 64]) {
    const size = der[at + 1]; let n = der.slice(at + 2, at + 2 + size);
    if (der[at] !== 2 || !size || n.length !== size) throw new Error('signature');
    at += 2 + size; while (n.length > 32 && n[0] === 0) n = n.slice(1);
    if (n.length > 32) throw new Error('signature');
    out.set(n, end - n.length);
  }
  if (at !== der.length) throw new Error('signature');
  return out;
}

/* homes: the addresses of the platform. A fingerprint belongs to one address, so after a move everybody switches it on again */
export function handler({ url, secret, homes = [], lists = 'https://api.pwnedpasswords.com/range/' }) {
  /* new-style keys (sb_secret_…) go in "apikey" only, the older ones are tokens as well */
  const own = { apikey: secret, 'content-type': 'application/json', ...(secret.startsWith('sb_') ? {} : { authorization: `Bearer ${secret}` }) };
  async function call(path, method = 'GET', body, headers = own) {
    const r = await fetch(url + path, { method, headers: { ...(method === 'GET' ? {} : { prefer: 'return=representation' }), ...headers }, body: body && JSON.stringify(body) });
    const t = await r.text(), data = t ? JSON.parse(t) : null;
    if (!r.ok) throw Object.assign(new Error(`${method} ${path.split('?')[0]}: ${r.status} ${t.slice(0, 300)}`), { http: r.status, data });
    return data;
  }
  const rows = q => call('/rest/v1/' + q);
  const exists = e => /email_exists|already been registered/.test(JSON.stringify(e.data ?? ''));

  /* Passwords that were ever stolen somewhere are the first ones a thief tries. Of this one only five letters of a scrambled
     form leave here, and the answer is a page of endings. When the list does not answer, nobody has to wait for it */
  async function stolen(p) {
    const h = hex(new Uint8Array(await crypto.subtle.digest('SHA-1', utf(p)))).toUpperCase();
    try { const r = await fetch(lists + h.slice(0, 5), { headers: { 'add-padding': 'true' }, signal: AbortSignal.timeout(2500) }); return r.ok && new RegExp(`^${h.slice(5)}:0*[1-9]`, 'm').test(await r.text()); }
    catch (e) { console.error('the list of stolen passwords: ' + e.message); return false; }
  }
  /* phone: whose password it becomes. The number is on every list of students, so it does not belong in there */
  async function password(p, phone) {
    if (typeof p !== 'string' || p.length < 8 || p.length > 72) stop(400, 'password');
    if (phone && p.replace(/\D/g, '').includes(phone.slice(-8))) stop(400, 'password-own');
    if (await stolen(p)) stop(400, 'password-known');
    return p;
  }
  /* a login with this number that belongs to nobody is cleared out of the way, open sessions and all */
  async function free(phone) {
    const id = await call('/rest/v1/rpc/loose_login', 'POST', { number: phone });
    if (id) await call(`/auth/v1/admin/users/${id}`, 'DELETE');
  }
  async function newLogin(phone, pass, name) {
    await free(phone);
    try { return (await call('/auth/v1/admin/users', 'POST', { email: LOGIN(phone), password: pass, email_confirm: true, user_metadata: { name } })).id; }
    catch (e) { if (exists(e)) stop(409, 'has-account'); throw e; }
  }
  /* who is signed in: the database checks the token */
  async function who(req) {
    const authorization = req.headers.get('authorization') || '';
    return authorization ? await call('/rest/v1/rpc/whoami', 'POST', {}, { apikey: req.headers.get('apikey') || secret, authorization, 'content-type': 'application/json' }).catch(() => null) : null;
  }
  async function office(req) {
    const me = await who(req);
    if (me?.role !== 'admin') stop(403, 'not-allowed');
    return me;
  }
  async function invited(code) {
    if (typeof code !== 'string' || !/^[0-9a-f]{32}$/.test(code)) stop(404, 'link');
    const [i] = await rows(`invites?select=person_id,expires_at,own&hash=eq.${await sha(code)}`);
    if (!i || Date.parse(i.expires_at) < Date.now()) stop(404, 'link');
    const [p] = await rows(`people?select=id,kind,name,phone,user_id,status,academy_id&id=eq.${i.person_id}`);
    if (!p?.phone) stop(404, 'link');
    return { ...p, own: i.own };
  }
  const unlearn = person => call(`/rest/v1/fingers?person_id=eq.${person}`, 'DELETE');
  /* gives a person a login with this password, or the login that is there a new password.
     When the office is behind it, every fingerprint has to be switched on again: nobody else stays in with one */
  async function open(p, pass, own) {
    let id = p.user_id;
    if (!id) {
      /* maybe the same person signed up as well and is still waiting */
      const [r] = await rows(`requests?select=id,user_id&phone=eq.${p.phone}`);
      id = r?.user_id;
      if (!id) id = await newLogin(p.phone, pass, p.name);
      await call(`/rest/v1/people?id=eq.${p.id}`, 'PATCH', { user_id: id });
      if (r) await call(`/rest/v1/requests?id=eq.${r.id}`, 'DELETE');
    } else await free(p.phone);
    await call(`/auth/v1/admin/users/${id}`, 'PUT', { password: pass, email: LOGIN(p.phone), email_confirm: true });
    await call(`/rest/v1/invites?person_id=eq.${p.id}`, 'DELETE');
    await call(`/rest/v1/people?id=eq.${p.id}&forgot_at=not.is.null`, 'PATCH', { forgot_at: null });
    if (!own) await unlearn(p.id);
  }

  /* a question carries its own time and our stamp, so nothing has to be written down until it is answered */
  const stamp = crypto.subtle.importKey('raw', utf('gn question ' + secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  /* a good answer gives the moment of its question, anything else 0 */
  async function answer(f, b) {
    try {
      const data = raw(b.data), auth = raw(b.auth), c = JSON.parse(text(data)), [at, salt, mac] = text(raw(c.challenge)).split('.');
      if (c.type !== 'webauthn.get' || !homes.includes(c.origin) || c.crossOrigin === true) return 0;
      if (!await crypto.subtle.verify('HMAC', await stamp, raw(mac), utf(`${at}.${salt}`)) || Date.now() - at > 6e5) return 0;
      /* meant for this address, by somebody who was there (1) and whom the phone recognised (4) */
      if (auth.length < 37 || !same(auth.slice(0, 32), await hash(utf(new URL(c.origin).hostname))) || (auth[32] & 5) !== 5) return 0;
      const sig = raw(b.sig), said = new Uint8Array([...auth, ...await hash(data)]);
      return await crypto.subtle.verify(ALG[f.alg], await keyOf(f.key, f.alg), f.alg === -7 ? unwrap(sig) : sig, said) ? +at : 0;
    } catch { return 0; }
  }
  /* did this session begin with the password, less than a quarter of an hour ago? */
  const justNow = req => { try { return JSON.parse(text(raw(req.headers.get('authorization').split('.')[1]))).amr.some(m => m.method === 'password' && Date.now() / 1000 - m.timestamp < 900); } catch { return false; } };
  const uuid = v => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v ?? '');
  const plain = async id => (await rows(`academies?select=plain&id=eq.${id}`))[0]?.plain;

  const act = {
    async join(b) {
      if (b.site) return { ok: true };                                // a field people do not see: only robots fill it
      const d = { kind: b.kind === 'instructor' ? 'instructor' : 'student', name: clean(b.name, 80), phone: phoneOf(b.phone), level: clean(b.level, 60), note: clean(b.note, 300) };
      if (d.name.length < 2) stop(400, 'name');
      if (!/^\d{8,15}$/.test(d.phone)) stop(400, 'phone');
      const switches = (await rows('settings?select=data'))[0]?.data || {};
      if (switches['join_' + d.kind] === false) stop(403, 'closed');
      if (d.kind === 'student' && uuid(b.academy) && (await rows(`academies?select=id&id=eq.${b.academy}`)).length) d.academy_id = b.academy;
      if ((await rows(`people?select=id&user_id=not.is.null&phone=eq.${d.phone}`)).length) stop(409, 'has-account');
      if ((await rows(`requests?select=id&phone=eq.${d.phone}`)).length) stop(409, 'waiting');
      if ((await rows('requests?select=id&limit=300')).length >= 300) stop(429, 'busy');
      const pass = await password(b.password, d.phone);
      /* the office can let in by itself whoever it wrote down with this number */
      const [known] = switches.auto === true ? await rows(`people?select=id,kind,name,phone,user_id,academy_id&status=eq.active&kind=eq.${d.kind}&phone=eq.${d.phone}`) : [];
      if (known) {
        await open(known, pass);
        if (d.academy_id && await plain(known.academy_id)) await call(`/rest/v1/people?id=eq.${known.id}`, 'PATCH', { academy_id: d.academy_id });
        return { ok: true, open: true };
      }
      const user_id = await newLogin(d.phone, pass, d.name);
      try { await call('/rest/v1/requests', 'POST', { ...d, user_id }); }
      catch (e) { await call(`/auth/v1/admin/users/${user_id}`, 'DELETE').catch(() => {}); throw e; }
      return { ok: true };
    },
    async hello(b) {
      const p = await invited(b.code), [academy] = p.kind === 'student' ? await rows(`academies?select=id,slug,name,color,logo,plain&id=eq.${p.academy_id}`) : [];
      return { name: p.name, phone: p.phone, again: !!p.user_id, academy: academy || null };
    },
    async claim(b) { const p = await invited(b.code), pass = await password(b.password, p.phone); await open(p, pass, p.own); return { phone: p.phone }; },
    /* the answer is always the same: a stranger does not learn who has an account */
    async forgot(b) {
      const phone = phoneOf(b.phone); if (!/^\d{8,15}$/.test(phone)) stop(400, 'phone');
      await call(`/rest/v1/people?phone=eq.${phone}&status=eq.active&forgot_at=is.null`, 'PATCH', { forgot_at: new Date().toISOString() });
      return { ok: true };
    },
    async challenge() { const q = `${Date.now()}.${b64(random(16))}`; return { challenge: `${q}.${b64(await crypto.subtle.sign('HMAC', await stamp, utf(q)))}` }; },
    async touch(b) {
      const [f] = ID.test(b.id ?? '') ? await rows(`fingers?select=*&id=eq.${b.id}`) : [], [p] = f ? await rows(`people?select=id,phone,user_id&id=eq.${f.person_id}`) : [];
      if (!p?.user_id || !p.phone) stop(404, 'finger');
      const at = await answer(f, b);
      if (!at || at <= f.answered || !(await call(`/rest/v1/fingers?id=eq.${f.id}&answered=eq.${f.answered}`, 'PATCH', { answered: at })).length) stop(403, 'finger-again');
      /* two ways on: a code to choose a new password with (ten minutes), and a token that signs in as it is */
      const code = hex(random(16)), way = { ...own, prefer: 'resolution=merge-duplicates' };
      await call('/rest/v1/invites?on_conflict=person_id', 'POST', { person_id: p.id, hash: await sha(code), expires_at: new Date(Date.now() + 6e5).toISOString(), own: true }, way);
      const pass = await call('/auth/v1/admin/generate_link', 'POST', { type: 'magiclink', email: LOGIN(p.phone) }).catch(e => console.error(e.message));
      return { code, token: pass?.hashed_token || null };
    },
    async enrol(b, req) {
      const me = await who(req); if (!['student', 'instructor', 'admin'].includes(me?.role)) stop(403, 'not-allowed');
      if (!justNow(req)) stop(403, 'stale');
      if (!ID.test(b.id ?? '') || typeof b.alg !== 'number' || !ALG[b.alg] || !await keyOf(b.key, b.alg).catch(() => null)) stop(400, 'finger-kind');
      if (me.fingers.includes(b.id)) return { ok: true };
      for (const id of me.fingers.slice(0, -9)) await call(`/rest/v1/fingers?id=eq.${id}`, 'DELETE');                    // ten devices is plenty: the oldest makes room
      await call('/rest/v1/fingers', 'POST', { id: b.id, person_id: me.id, key: b.key, alg: b.alg });
      return { ok: true };
    },
    async unlearn(b, req) { const me = await who(req); if (!me?.id) stop(403, 'not-allowed'); await unlearn(me.id); return { ok: true }; },
    /* for whoever signs in with a password from before this rule, or is about to take another one */
    async weigh(b, req) {
      const me = await who(req), [p] = me?.id ? await rows(`people?select=phone&id=eq.${me.id}`) : []; if (!me?.role) stop(403, 'not-allowed');
      await password(b.password, p?.phone); return { ok: true };
    },
    async set(b, req) {
      const me = await office(req), [p] = uuid(b.person) ? await rows(`people?select=id,name,phone,user_id&id=eq.${b.person}`) : [];
      if (!p) stop(404, 'gone');
      if (p.id === me.id) stop(400, 'self');
      if (!p.phone) stop(400, 'phone');
      await open(p, await password(b.password, p.phone));
      return { phone: p.phone };
    },
    async phone(b, req) {
      await office(req);
      const [p] = await rows(`people?select=phone,user_id&id=eq.${encodeURIComponent(b.person)}`);
      if (p?.user_id && p.phone) await free(p.phone);
      if (p?.user_id && p.phone) await call(`/auth/v1/admin/users/${p.user_id}`, 'PUT', { email: LOGIN(p.phone), email_confirm: true });
      return { ok: true };
    },
    async remove(b, req) {
      const me = await office(req);
      const [x] = b.request ? await rows(`requests?select=user_id&id=eq.${encodeURIComponent(b.request)}`) : await rows(`people?select=id,user_id&id=eq.${encodeURIComponent(b.person)}`);
      if (x?.id === me.id) stop(400, 'self');
      if (x?.user_id) await call(`/auth/v1/admin/users/${x.user_id}`, 'DELETE');
      if (x?.id) await unlearn(x.id);
      return { ok: true };
    },
  };

  return async req => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
    try {
      const b = await req.json().catch(() => stop(400, 'body'));
      if (!Object.hasOwn(act, b?.do)) stop(400, 'do');
      return reply(200, await act[b.do](b, req));
    } catch (e) {
      if (!e.error) console.error(e.message);
      return reply(e.status || 500, { error: e.error || 'server' });
    }
  };
}

if (globalThis.Deno) {
  const env = k => Deno.env.get(k);
  Deno.serve(handler({
    url: env('SUPABASE_URL'),
    secret: JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}').default || env('SUPABASE_SERVICE_ROLE_KEY'),
    homes: ['https://gn-plus.github.io'],
  }));
}
