/* A phone with a fingerprint reader, made of software: it hands over what a browser hands over after a finger (WebAuthn).
   `over` changes one thing in the answer, to see that it is refused. */
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
const sha = b => createHash('sha256').update(b).digest();

export function phone(origin, { rsa = false } = {}) {
  const pair = rsa ? generateKeyPairSync('rsa', { modulusLength: 2048 }) : generateKeyPairSync('ec', { namedCurve: 'P-256' });
  return {
    id: randomBytes(32).toString('base64url'), alg: rsa ? -257 : -7, key: pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64url'),
    touch(challenge, over = {}) {
      const at = over.origin || origin, data = Buffer.from(JSON.stringify({ type: over.type || 'webauthn.get', challenge: Buffer.from(challenge).toString('base64url'), origin: at, crossOrigin: !!over.cross }));
      const auth = Buffer.concat([sha(over.host || new URL(at).hostname), Buffer.from([over.flags ?? 0x1d]), Buffer.alloc(4), over.tail || Buffer.alloc(0)]), sig = sign('sha256', Buffer.concat([auth, sha(data)]), (over.by || pair).privateKey);
      const b = x => x.toString('base64url'); return { id: over.id || this.id, data: b(over.data || data), auth: b(over.auth || auth), sig: b(over.sig?.(sig) || sig) };
    },
    pair,
  };
}
