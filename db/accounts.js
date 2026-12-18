/* Supabase Edge Function "accounts" (deploy without JWT verification).
   The few things that need the server's own key: making logins and passwords.
   People sign in with their mobile number. Behind it sits an address on ".invalid",
   a domain that can never receive mail, so nothing can be reset by e-mail.

   join    anybody: ask for an account                {kind,name,phone,password,level,note,academy}
   hello   anybody with a link: whose link is this?   {code}
   claim   anybody with a link: choose a password     {code,password}
   set     office: choose a password for somebody      {person,password}
   phone   office: the number changed                 {person}
   remove  office: take a login away                  {person} or {request} */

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
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');

export function handler({ url, secret }) {
  /* new-style keys (sb_secret_…) go in "apikey" only, the older ones are tokens as well */
  const own = { apikey: secret, 'content-type': 'application/json', ...(secret.startsWith('sb_') ? {} : { authorization: `Bearer ${secret}` }) };
  async function call(path, method = 'GET', body, headers = own) {
    const r = await fetch(url + path, { method, headers: { ...headers, ...(method === 'GET' ? {} : { prefer: 'return=representation' }) }, body: body && JSON.stringify(body) });
    const t = await r.text(), data = t ? JSON.parse(t) : null;
    if (!r.ok) throw Object.assign(new Error(`${method} ${path.split('?')[0]}: ${r.status} ${t.slice(0, 300)}`), { http: r.status, data });
    return data;
  }
  const rows = q => call('/rest/v1/' + q);
  const exists = e => /email_exists|already been registered/.test(JSON.stringify(e.data ?? ''));

  async function password(p) {
    if (typeof p !== 'string' || p.length < 8 || p.length > 72) stop(400, 'password');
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
  async function office(req) {
    const authorization = req.headers.get('authorization') || '';
    const me = authorization ? await call('/rest/v1/rpc/whoami', 'POST', {}, { apikey: req.headers.get('apikey') || secret, authorization, 'content-type': 'application/json' }).catch(() => null) : null;
    if (me?.role !== 'admin') stop(403, 'not-allowed');
    return me;
  }
  async function invited(code) {
    if (typeof code !== 'string' || !/^[0-9a-f]{32}$/.test(code)) stop(404, 'link');
    const [i] = await rows(`invites?select=person_id,expires_at&hash=eq.${await sha(code)}`);
    if (!i || Date.parse(i.expires_at) < Date.now()) stop(404, 'link');
    const [p] = await rows(`people?select=id,kind,name,phone,user_id,status,academy_id&id=eq.${i.person_id}`);
    if (!p?.phone) stop(404, 'link');
    return p;
  }
  /* gives a person a login with this password, or the login that is there a new password */
  async function open(p, pass) {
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
  }
  const uuid = v => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v ?? '');
  const plain = async id => (await rows(`academies?select=plain&id=eq.${id}`))[0]?.plain;

  const act = {
    async join(b) {
      if (b.site) return { ok: true };                                // a field people do not see: only robots fill it
      const d = { kind: b.kind === 'instructor' ? 'instructor' : 'student', name: clean(b.name, 80), phone: phoneOf(b.phone), level: clean(b.level, 60), note: clean(b.note, 300) };
      if (d.name.length < 2) stop(400, 'name');
      if (!/^\d{8,15}$/.test(d.phone)) stop(400, 'phone');
      const pass = await password(b.password), switches = (await rows('settings?select=data'))[0]?.data || {};
      if (switches['join_' + d.kind] === false) stop(403, 'closed');
      if (d.kind === 'student' && uuid(b.academy) && (await rows(`academies?select=id&id=eq.${b.academy}`)).length) d.academy_id = b.academy;
      if ((await rows(`people?select=id&user_id=not.is.null&phone=eq.${d.phone}`)).length) stop(409, 'has-account');
      if ((await rows(`requests?select=id&phone=eq.${d.phone}`)).length) stop(409, 'waiting');
      if ((await rows('requests?select=id&limit=300')).length >= 300) stop(429, 'busy');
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
    async claim(b) { const pass = await password(b.password), p = await invited(b.code); await open(p, pass); return { phone: p.phone }; },
    async set(b, req) {
      const me = await office(req), pass = await password(b.password), [p] = uuid(b.person) ? await rows(`people?select=id,name,phone,user_id&id=eq.${b.person}`) : [];
      if (!p) stop(404, 'gone');
      if (p.id === me.id) stop(400, 'self');
      if (!p.phone) stop(400, 'phone');
      await open(p, pass);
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
  }));
}
