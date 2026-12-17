/* Lesson encryption, shared by the browser and tools/lesson.mjs.
   Anyone can seal a lesson with the public key in lessons/inbox.json.
   Only the teacher's dashboard (which holds the private key) can unwrap the
   lesson key, and it hands that key to Firestore, where the rules guard it. */
const te = new TextEncoder();
const S = () => globalThis.crypto.subtle;
const EC = { name: 'ECDH', namedCurve: 'P-256' };
const rnd = n => globalThis.crypto.getRandomValues(new Uint8Array(n));

export const b64 = buf => {
  const u = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
  return btoa(s);
};
export const unb64 = s =>
  Uint8Array.from(atob(s.trim().replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

async function wrapper(shared, eph) {
  const base = await S().importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  return S().deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: eph, info: te.encode('mm-lesson-v1') },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function seal(bytes, pub) {
  const raw = rnd(32), iv = rnd(12);
  const key = await S().importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await S().encrypt({ name: 'AES-GCM', iv }, key, bytes));
  const bin = new Uint8Array(12 + ct.length);
  bin.set(iv); bin.set(ct, 12);

  const P = await S().importKey('jwk', { kty: 'EC', crv: 'P-256', x: pub.x, y: pub.y }, EC, false, []);
  const e = await S().generateKey(EC, true, ['deriveBits']);
  const eph = new Uint8Array(await S().exportKey('raw', e.publicKey));
  const shared = await S().deriveBits({ name: 'ECDH', public: P }, e.privateKey, 256);
  /* the wrapping key is used exactly once, so a fixed IV is safe here */
  const wrap = await S().encrypt({ name: 'AES-GCM', iv: new Uint8Array(12) }, await wrapper(shared, eph), raw);
  return { bin, eph: b64(eph), wrap: b64(wrap) };
}

const privateKey = (pub, d) =>
  S().importKey('jwk', { kty: 'EC', crv: 'P-256', x: pub.x, y: pub.y, d }, EC, false, ['deriveBits']);

/* true when the activation code belongs to this site */
export async function codeFits(pub, d) {
  try {
    const me = await privateKey(pub, d);
    const e = await S().generateKey(EC, true, ['deriveBits']);
    const P = await S().importKey('jwk', { kty: 'EC', crv: 'P-256', x: pub.x, y: pub.y }, EC, false, []);
    const [a, b] = await Promise.all([
      S().deriveBits({ name: 'ECDH', public: e.publicKey }, me, 256),
      S().deriveBits({ name: 'ECDH', public: P }, e.privateKey, 256)]);
    return b64(a) === b64(b);
  } catch { return false; }
}

export async function unwrap(item, pub, d) {
  const eph = unb64(item.eph);
  const E = await S().importKey('raw', eph, EC, false, []);
  const shared = await S().deriveBits({ name: 'ECDH', public: E }, await privateKey(pub, d), 256);
  const raw = await S().decrypt({ name: 'AES-GCM', iv: new Uint8Array(12) }, await wrapper(shared, eph), unb64(item.wrap));
  return b64(raw);
}

export async function unseal(bin, rawB64) {
  const u = new Uint8Array(bin);
  const key = await S().importKey('raw', unb64(rawB64), 'AES-GCM', false, ['decrypt']);
  return new Uint8Array(await S().decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, key, u.subarray(12)));
}
