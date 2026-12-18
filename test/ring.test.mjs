/* node test/ring.test.mjs   Reminders: the example of RFC 8291 byte for byte, and a whole trip to a made-up phone. */
import { seal, note, handler } from '../db/ring.js';
const raw = s => Buffer.from(s, 'base64url'), b64 = b => Buffer.from(b).toString('base64url'), { subtle } = crypto;
let n = 0, bad = 0; const ok = (what, yes, more = '') => { n++; if (!yes) { bad++; console.log('FAIL', what, more); } };

/* RFC 8291, appendix A */
const P = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8', D = 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', pub = raw(P);
const jwk = { kty: 'EC', crv: 'P-256', x: b64(pub.subarray(1, 33)), y: b64(pub.subarray(33)), d: D, ext: true }, mine = { privateKey: await subtle.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']), publicKey: await subtle.importKey('raw', pub, { name: 'ECDH', namedCurve: 'P-256' }, true, []) };
const phone = { key: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' };
const out = b64(await seal('When I grow up, I want to be a watermelon', phone, mine, raw('DGv6ra1nlYgDCS1FRnbzlw')));
ok('the example in the standard comes out exactly', out === 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN', out);

/* a phone of our own: can it read what it gets? */
const own = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']), me = { key: b64(await subtle.exportKey('raw', own.publicKey)), auth: b64(crypto.getRandomValues(new Uint8Array(16))) };
async function read(body) {
  const b = Buffer.from(body), salt = b.subarray(0, 16), theirs = b.subarray(21, 21 + b[20]), hk = async (k, s, i, l) => Buffer.from(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: s, info: i }, await subtle.importKey('raw', k, 'HKDF', false, ['deriveBits']), l * 8));
  const shared = await subtle.deriveBits({ name: 'ECDH', public: await subtle.importKey('raw', theirs, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, own.privateKey, 256), ikm = await hk(shared, raw(me.auth), Buffer.concat([Buffer.from('WebPush: info\0'), raw(me.key), theirs]), 32);
  const text = Buffer.from(await subtle.decrypt({ name: 'AES-GCM', iv: await hk(ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12) }, await subtle.importKey('raw', await hk(ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt']), b.subarray(21 + b[20])));
  return JSON.parse(text.subarray(0, text.lastIndexOf(2)).toString());
}
const keys = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']), vapid = await subtle.exportKey('jwk', keys.privateKey);
const auth = await note('https://fcm.googleapis.com/fcm/send/abc', vapid, 'https://x.nl', 1e12), [, t, k] = /^vapid t=([^,]+), k=(.+)$/.exec(auth), [h, c, s] = t.split('.');
ok('the note is signed by us', await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, keys.publicKey, raw(s), Buffer.from(h + '.' + c)) && k === b64(await subtle.exportKey('raw', keys.publicKey))); ok('and meant for that service, for half a day', JSON.stringify(JSON.parse(raw(c))) === JSON.stringify({ aud: 'https://fcm.googleapis.com', exp: 1e9 + 43200, sub: 'https://x.nl' }), raw(c).toString());

/* the whole function, with the database and the push service played here */
const got = [], gone = [], asked = [], store = { bell: 'bell-1', vapid: null }; const real = globalThis.fetch;
globalThis.fetch = async (u, o) => { u = String(u); if (u.endsWith('/rpc/whoami')) return new Response(JSON.stringify(o.headers.authorization === 'Bearer sara' ? { role: 'student', id: 'S' } : { role: 'waiting' })); if (u.endsWith('/rpc/ring_keys')) { const b = JSON.parse(o.body); asked.push(b); if (b.fresh && !store.vapid) store.vapid = b.fresh; return new Response(JSON.stringify(store)); } if (o.method === 'DELETE') { gone.push(decodeURIComponent(u.split('eq.')[1])); return new Response(null, { status: 204 }); } if (u.includes('pushes?select=')) return new Response(JSON.stringify(u.endsWith('eq.S') ? [{ endpoint: 'https://fcm.googleapis.com/a', ...me }] : [])); return new Response('', { status: 404 }); };
const ring = handler({ url: 'https://db', secret: 'x', subject: 'https://x.nl', send: async (u, o) => { got.push([u, o]); return new Response('', { status: u.endsWith('/gone') ? 410 : 201 }); } });
const call = (headers, body) => ring(new Request('https://f/ring', { method: 'POST', headers, body: JSON.stringify(body) })).then(async r => [r.status, await r.json()]);
let r = await call({ 'x-ring': 'bell-1' }, { list: [{ endpoint: 'https://fcm.googleapis.com/a', ...me, title: 'Tu.A1.On', body: 'بعد 30 دقيقة، 11 ص', url: 'calendar', tag: 't' }, { endpoint: 'https://fcm.googleapis.com/gone', ...me, title: 'x', body: 'y' }] });
ok('two sent, one arrived', r[0] === 200 && r[1].sent === 1 && r[1].of === 2, JSON.stringify(r)); ok('the phone can read it', JSON.stringify(await read(got[0][1].body)) === JSON.stringify({ title: 'Tu.A1.On', body: 'بعد 30 دقيقة، 11 ص', url: 'calendar', tag: 't' })); ok('a phone that is gone is forgotten', gone.join() === 'https://fcm.googleapis.com/gone');
got.length = 0; r = await call({ 'x-ring': 'bell-2' }, { list: [{ endpoint: 'https://fcm.googleapis.com/a', ...me, title: 'spam', body: '' }] }); ok('not without the secret', r[0] === 403 && !got.length); r = await call({}, {}); ok('nor without anything', r[0] === 403); r = await call({ authorization: 'Bearer waiting' }, {}); ok('nor for somebody who is not in yet', r[0] === 403);
r = await call({ authorization: 'Bearer sara' }, { list: [{ endpoint: 'https://fcm.googleapis.com/b', ...me, title: 'spam', body: '' }] }); ok('somebody who is signed in rings only his own phones, with our words', r[1].sent === 1 && got.length === 1 && got[0][0].endsWith('/a') && (await read(got[0][1].body)).title === 'GN+');
r = await call({ authorization: 'Bearer sara' }, { do: 'key' }); ok('the public half of the key is for who is signed in', r[0] === 200 && r[1].key === b64(Buffer.concat([Buffer.from([4]), raw(store.vapid.x), raw(store.vapid.y)])) && Object.keys(r[1]).join() === 'key', JSON.stringify(r)); ok('not for others', (await call({}, { do: 'key' }))[0] === 403 && (await call({ authorization: 'Bearer waiting' }, { do: 'key' }))[0] === 403);
ok('the key is made once, the first time, and kept', asked.length === 2 && !asked[0].fresh && asked[1].fresh.d && got[0][1].headers.authorization.includes('k=' + b64(Buffer.concat([Buffer.from([4]), raw(store.vapid.x), raw(store.vapid.y)]))));
globalThis.fetch = real; console.log(`${n - bad} of ${n} reminder checks passed`); process.exit(bad ? 1 : 0);
