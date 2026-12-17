/* The only file that talks to Firebase. demo.js offers the same functions with fake data. */
import { initializeApp } from 'firebase/app';
import {
  initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, connectAuthEmulator,
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut,
  sendPasswordResetEmail, verifyPasswordResetCode, confirmPasswordReset,
  EmailAuthProvider, reauthenticateWithCredential, updatePassword,
} from 'firebase/auth';
import {
  getFirestore, connectFirestoreEmulator, doc, collection, getDoc, getDocs, setDoc, updateDoc,
  deleteDoc, query, where, serverTimestamp, increment, arrayUnion, writeBatch, Bytes, Timestamp,
} from 'firebase/firestore/lite';
import { gunzipSync, gzipSync, strToU8, strFromU8 } from 'fflate';
import { codeFits, unwrap, unseal } from './crypto.js';

export const RULES_VERSION = '__RULES_VERSION__';
const PART = 900000;                    // a Firestore document holds 1 MiB at most
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
export const root = new URL('../', document.querySelector('script[type=module][src]').src).href;

const plain = v => v instanceof Timestamp ? v.toMillis()
  : Array.isArray(v) ? v.map(plain)
  : v && v.constructor === Object ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]))
  : v;
const day = () => new Date().toLocaleDateString('en-CA');   // 2026-12-17, the student's own day

export async function inbox() {
  const r = await fetch(root + 'lessons/inbox.json', { cache: 'no-cache' });
  if (!r.ok) throw new Error('inbox');
  return r.json();
}

export function connect(cfg) {
  const app = initializeApp(cfg);
  const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
  const db = getFirestore(app);
  auth.languageCode = 'ar';
  let rest = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents/`;
  if (local && cfg.emu) {
    connectAuthEmulator(auth, cfg.emu.auth, { disableWarnings: true });
    connectFirestoreEmulator(db, ...cfg.emu.db);
    rest = `http://${cfg.emu.db.join(':')}/v1/projects/${cfg.projectId}/databases/(default)/documents/`;
  }
  const ref = (...p) => doc(db, ...p);
  const uid = () => auth.currentUser.uid;
  const read = async (...p) => { const s = await getDoc(ref(...p)); return s.exists() ? plain(s.data()) : null; };
  const list = async q => (await getDocs(q)).docs.map(d => ({ id: d.id, ...plain(d.data()) }));
  let priv = null, pub = null;

  async function bytesOf(L) {
    if (L.src === 'repo') {
      const [k, r] = await Promise.all([read('keys', L.id), fetch(root + L.file)]);
      if (!k || !r.ok) throw new Error('lesson-missing');
      return unseal(await r.arrayBuffer(), k.k);
    }
    const parts = await Promise.all(Array.from({ length: L.parts }, (_, i) => getDoc(ref('content', `${L.id}__${L.v}__${i}`))));
    const bs = parts.map(p => { if (!p.exists()) throw new Error('lesson-missing'); return p.data().b.toUint8Array(); });
    const out = new Uint8Array(bs.reduce((n, b) => n + b.length, 0));
    let at = 0;
    for (const b of bs) { out.set(b, at); at += b.length; }
    return out;
  }

  return {
    demo: false,
    onUser: cb => onAuthStateChanged(auth, u => cb(u && { uid: u.uid, email: u.email })),
    signIn: (e, p) => signInWithEmailAndPassword(auth, e, p),
    signUp: (e, p) => createUserWithEmailAndPassword(auth, e, p),
    signOut: () => signOut(auth),
    sendReset: e => sendPasswordResetEmail(auth, e),
    resetEmail: code => verifyPasswordResetCode(auth, code),
    finishReset: (code, p) => confirmPasswordReset(auth, code, p),
    async changePassword(now, next) {
      const u = auth.currentUser;
      await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, now));
      await updatePassword(u, next);
    },

    /* student */
    me: () => read('users', uid()),
    join: d => setDoc(ref('users', uid()), {
      name: d.name, phone: d.phone, hint: d.hint || '', email: auth.currentUser.email,
      status: 'pending', groups: [], at: serverTimestamp(),
    }),
    lessons: () => list(query(collection(db, 'lessons'), where('on', '==', true))),
    progress: () => read('progress', uid()),
    html: async L => strFromU8(gunzipSync(await bytesOf(L))),
    state: id => read('users', uid(), 'states', id),
    saveState: (id, d, c) => setDoc(ref('users', uid(), 'states', id), { d, c, at: serverTimestamp() }),
    track(id, t, device) {
      const L = { t: Date.now() };
      if (t.open) L.o = increment(1);
      if (t.min) L.m = increment(t.min);
      if (t.items) L.x = t.items;
      if (t.pct != null) L.p = t.pct;
      if (t.quiz?.length) L.q = arrayUnion(...t.quiz);
      if (t.miss && Object.keys(t.miss).length) L.w = Object.fromEntries(Object.entries(t.miss).map(([k, n]) => [k, increment(n)]));
      const d = { last: serverTimestamp(), L: { [id]: L }, V: { [device.id]: { n: device.name, t: Date.now() } } };
      if (t.min) d.D = { [day()]: increment(t.min) };
      return setDoc(ref('progress', uid()), d, { merge: true });
    },

    /* teacher */
    admin: {
      claimed: async () => !!(await read('config', 'public')),
      async claim(email, pass, code) {
        pub ??= (await inbox()).pub;
        if (!await codeFits(pub, code)) throw Object.assign(new Error(), { code: 'mm/bad-code' });
        try { await createUserWithEmailAndPassword(auth, email, pass); }
        catch (e) {
          if (e.code !== 'auth/email-already-in-use') throw e;
          await signInWithEmailAndPassword(auth, email, pass);
        }
        await setDoc(ref('config', 'admin'), { uid: uid(), email, priv: code, at: serverTimestamp() });
        await setDoc(ref('config', 'public'), { at: serverTimestamp() });
      },
      async is() {
        try { const a = await read('config', 'admin'); priv = a?.priv ?? null; return a?.uid === uid(); }
        catch (e) { if (e.code === 'permission-denied') return false; throw e; }
      },
      async load() {
        const [users, progress, lessons, app, box] = await Promise.all([
          list(collection(db, 'users')), list(collection(db, 'progress')),
          list(collection(db, 'lessons')), read('config', 'app'), inbox().catch(() => null)]);
        if (box) pub = box.pub;
        return {
          users, lessons, groups: app?.groups || [], inbox: box?.items || [],
          progress: Object.fromEntries(progress.map(p => [p.id, p])),
        };
      },
      setUser: (id, d) => updateDoc(ref('users', id), d.status === 'active' ? { ...d, okAt: serverTimestamp() } : d),
      async removeUser(id) {
        const st = await getDocs(collection(db, 'users', id, 'states'));
        const b = writeBatch(db);
        st.docs.forEach(d => b.delete(d.ref));
        b.delete(ref('progress', id));
        b.delete(ref('users', id));
        await b.commit();
      },
      saveGroups: groups => setDoc(ref('config', 'app'), { groups }),
      setLesson: (id, d) => updateDoc(ref('lessons', id), d),
      async order(ids) {
        const b = writeBatch(db);
        ids.forEach((id, i) => b.update(ref('lessons', id), { n: i + 1 }));
        await b.commit();
      },
      async publishInbox(it, d) {
        const b = writeBatch(db);
        b.set(ref('keys', it.id), { k: await unwrap(it, pub, priv), v: it.v });
        b.set(ref('lessons', it.id), { ...d, src: 'repo', file: it.file, v: it.v, at: serverTimestamp() });
        await b.commit();
      },
      async upload(id, html, d, old) {
        const z = gzipSync(strToU8(html), { level: 9 });
        if (z.length > 8e6) throw Object.assign(new Error(), { code: 'mm/too-big' });
        const v = (old?.v || 0) + 1, parts = Math.ceil(z.length / PART);
        for (let i = 0; i < parts; i++)
          await setDoc(ref('content', `${id}__${v}__${i}`), { lesson: id, b: Bytes.fromUint8Array(z.slice(i * PART, (i + 1) * PART)) });
        await setDoc(ref('lessons', id), { ...d, src: 'db', parts, v, at: serverTimestamp() });
        if (old?.src === 'db') await this.dropParts(old);
      },
      dropParts: L => Promise.all(Array.from({ length: L.parts || 0 }, (_, i) => deleteDoc(ref('content', `${L.id}__${L.v}__${i}`)))),
      async removeLesson(L) {
        if (L.src === 'db') await this.dropParts(L); else await deleteDoc(ref('keys', L.id));
        await deleteDoc(ref('lessons', L.id));
      },
      /* Asks the live database, as a stranger, for things a stranger must not get. */
      async security() {
        const ask = async p => (await fetch(rest + p)).status;
        const [ours, ...shut] = await Promise.all(
          ['rules/' + RULES_VERSION, 'rules/other', 'users?pageSize=1', 'progress?pageSize=1', 'lessons?pageSize=1',
            'keys?pageSize=1', 'content?pageSize=1', 'config/admin', 'config/app'].map(ask));
        return { version: ours === 404 || ours === 200, locked: shut.every(s => s === 403) };
      },
    },

    /* setup page: is everything switched on? */
    async probe() {
      const out = { auth: 'ok', db: 'ok' };
      try { await signInWithEmailAndPassword(auth, 'probe@example.com', 'probe-probe'); }
      catch (e) {
        if (['auth/operation-not-allowed', 'auth/configuration-not-found'].includes(e.code)) out.auth = 'off';
        else if (e.code === 'auth/network-request-failed') out.auth = 'net';
        else if (/api-key/.test(e.code)) out.auth = 'key';
      }
      try {
        const s = await fetch(rest + 'rules/' + RULES_VERSION);
        const msg = (await s.json().catch(() => ({}))).error?.message || '';
        if (s.status === 200 || (s.status === 404 && /^Document/.test(msg))) out.db = 'ok';
        else out.db = s.status === 403 && /insufficient permissions/i.test(msg) ? 'rules' : 'none';
      } catch { out.db = 'net'; }
      return out;
    },
  };
}
