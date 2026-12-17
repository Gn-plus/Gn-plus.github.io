/* A small interpreter for the part of the Firestore rules language that
   firestore.rules uses. It reads the real file, so the tests exercise the text
   that gets pasted into Firebase. It is NOT the official emulator: anything it
   does not know throws, and a throw means "denied", as in Firebase. */
import { createHash } from 'node:crypto';

const TOK = /\s+|\/\/[^\n]*|('(?:[^'\\]|\\.)*')|(\d+)|([A-Za-z_][\w]*)|(&&|\|\||==|!=|<=|>=|\$\(|[{}()[\].,;:=<>!?+\-*/])/y;
function lex(src) {
  const out = [];
  TOK.lastIndex = 0;
  while (TOK.lastIndex < src.length) {
    const at = TOK.lastIndex, m = TOK.exec(src);
    if (!m) throw new SyntaxError('rules: unexpected ' + src.slice(at, at + 20));
    if (m[1]) out.push({ t: 'str', v: m[1].slice(1, -1) });
    else if (m[2]) out.push({ t: 'num', v: +m[2] });
    else if (m[3]) out.push({ t: 'id', v: m[3] });
    else if (m[4]) out.push({ t: m[4], v: m[4] });
  }
  return out;
}

export function parse(src) {
  const T = lex(src); let i = 0;
  const peek = (k = 0) => T[i + k]?.t, val = () => T[i]?.v;
  const eat = t => { if (peek() !== t) throw new SyntaxError(`rules: expected ${t}, got ${val()} at token ${i}`); return T[i++].v; };
  const word = w => { if (val() !== w) throw new SyntaxError(`rules: expected ${w}, got ${val()}`); i++; };

  function binary(next, ops) {
    return () => { let l = next(); while (ops.includes(peek()) || (peek() === 'id' && ops.includes(val()))) { const op = T[i++].v; l = { k: 'bin', op, l, r: op === 'is' ? { k: 'lit', v: eat('id') } : next() }; } return l; };
  }
  function path() {
    const segs = [];
    while (peek() === '/') {
      eat('/');
      if (peek() === '$(') { eat('$('); segs.push(expr()); eat(')'); }
      else if (peek() === '(') { eat('('); word('default'); eat(')'); segs.push({ k: 'lit', v: '(default)' }); }
      else segs.push({ k: 'lit', v: eat('id') });
    }
    return { k: 'path', segs };
  }
  function args(end) { const a = []; while (peek() !== end) { a.push(expr()); if (peek() === ',') i++; } eat(end); return a; }
  function primary() {
    if (peek() === '(') { i++; const e = expr(); eat(')'); return e; }
    if (peek() === '[') { i++; return { k: 'list', v: args(']') }; }
    if (peek() === '/') return path();
    if (peek() === 'str' || peek() === 'num') return { k: 'lit', v: T[i++].v };
    const n = eat('id');
    if (n === 'true' || n === 'false') return { k: 'lit', v: n === 'true' };
    if (n === 'null') return { k: 'lit', v: null };
    if (peek() === '(') { i++; return { k: 'call', n, a: args(')') }; }
    return { k: 'var', n };
  }
  function postfix() {
    let e = primary();
    for (;;) {
      if (peek() === '.') { i++; const n = eat('id'); if (peek() === '(') { i++; e = { k: 'method', o: e, n, a: args(')') }; } else e = { k: 'get', o: e, n }; }
      else if (peek() === '[') { i++; const x = expr(); eat(']'); e = { k: 'index', o: e, x }; }
      else return e;
    }
  }
  const unary = () => { if (peek() === '!') { i++; return { k: 'not', e: unary() }; } return postfix(); };
  const cmp = binary(unary, ['==', '!=', '<', '<=', '>', '>=', 'in', 'is']);
  const and = binary(cmp, ['&&']);
  const expr = binary(and, ['||']);

  function body() {
    const b = { fns: {}, allows: [], kids: [] };
    eat('{');
    while (peek() !== '}') {
      if (val() === 'function') {
        i++; const n = eat('id'); eat('('); const ps = [];
        while (peek() !== ')') { ps.push(eat('id')); if (peek() === ',') i++; }
        eat(')'); eat('{'); const lets = [];
        while (val() === 'let') { i++; const v = eat('id'); eat('='); lets.push([v, expr()]); eat(';'); }
        word('return'); const e = expr(); eat(';'); eat('}');
        b.fns[n] = { ps, lets, e };
      } else if (val() === 'match') {
        i++; const segs = [];
        while (peek() === '/') { i++; if (peek() === '{') { i++; segs.push({ bind: eat('id') }); eat('}'); } else segs.push({ is: eat('id') }); }
        b.kids.push({ segs, ...body() });
      } else {
        word('allow'); const ops = [];
        do { if (peek() === ',') i++; ops.push(eat('id')); } while (peek() === ',');
        eat(':'); word('if'); b.allows.push({ ops, e: expr() }); eat(';');
      }
    }
    eat('}');
    return b;
  }
  word('rules_version'); eat('='); if (eat('str') !== '2') throw new SyntaxError('version'); eat(';');
  word('service'); word('cloud'); eat('.'); word('firestore');
  const top = body();
  if (i !== T.length) throw new SyntaxError('rules: text after the end');
  return top;
}

/* values: Map = map, Array = list, Set = set, {ts}=timestamp, Uint8Array = bytes */
const no = m => { throw new Error('rules: ' + m); };
const same = (a, b) => a?.ts !== undefined && b?.ts !== undefined ? a.ts === b.ts
  : a instanceof Map && b instanceof Map ? a.size === b.size && [...a].every(([k, v]) => b.has(k) && same(v, b.get(k)))
  : Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((v, i) => same(v, b[i])) : a === b;
const type = v => typeof v === 'string' ? 'string' : typeof v === 'boolean' ? 'bool' : typeof v === 'number' ? (Number.isInteger(v) ? 'int' : 'float')
  : Array.isArray(v) ? 'list' : v instanceof Map ? 'map' : v instanceof Uint8Array ? 'bytes' : v?.ts !== undefined ? 'timestamp' : 'null';
const M = {
  string: { size: s => s.length, lower: s => s.toLowerCase(), upper: s => s.toUpperCase(), matches: (s, r) => new RegExp(`^(?:${r})$`).test(s) },
  list: { size: l => l.length, hasAny: (l, o) => o.some(x => l.some(y => same(x, y))), hasAll: (l, o) => o.every(x => l.some(y => same(x, y))), hasOnly: (l, o) => l.every(x => o.some(y => same(x, y))) },
  map: { size: m => m.size, keys: m => [...m.keys()], get: (m, k, d) => m.has(k) ? m.get(k) : d },
  bytes: { toHexString: b => Buffer.from(b).toString('hex').toUpperCase(), toBase64: b => Buffer.from(b).toString('base64'), size: b => b.length },
};

/* read(path) -> Map of data, or null */
export function check(top, { method, path, auth, before, after, time, read }) {
  const op = { get: ['get', 'read'], list: ['list', 'read'], create: ['create', 'write'], update: ['update', 'write'], delete: ['delete', 'write'] }[method];
  const doc = m => m && { data: m };
  const G = {
    request: { auth: auth && { uid: auth.uid, token: new Map(Object.entries(auth.token || {})) }, time: { ts: time }, resource: doc(after), method },
    resource: doc(before),
  };
  let reads = new Set();
  function ev(e, env) {
    switch (e.k) {
      case 'lit': return e.v;
      case 'list': return e.v.map(x => ev(x, env));
      case 'path': return '/' + e.segs.map(x => { const v = ev(x, env); return typeof v === 'string' ? v : no('path part'); }).join('/');
      case 'var': return e.n in env.v ? env.v[e.n] : e.n in G ? G[e.n] : no('unknown ' + e.n);
      case 'not': { const v = ev(e.e, env); return typeof v === 'boolean' ? !v : no('! needs a bool'); }
      case 'get': {
        if (e.o.k === 'var' && e.o.n === 'hashing') return no('hashing');
        const o = ev(e.o, env);
        if (o == null) return no(`null.${e.n}`);
        if (o instanceof Map) return o.has(e.n) ? o.get(e.n) : no('no field ' + e.n);
        if (typeof o === 'object' && e.n in o && !Array.isArray(o)) return o[e.n];
        return no('no member ' + e.n);
      }
      case 'index': { const o = ev(e.o, env), x = ev(e.x, env); return o instanceof Map ? (o.has(x) ? o.get(x) : no('no key')) : Array.isArray(o) && x in o ? o[x] : no('index'); }
      case 'method': {
        if (e.o.k === 'var' && e.o.n === 'hashing') { if (e.n !== 'sha256') no('hashing.' + e.n); const s = ev(e.a[0], env); if (typeof s !== 'string') no('sha256'); return new Uint8Array(createHash('sha256').update(s).digest()); }
        const o = ev(e.o, env), f = M[type(o)]?.[e.n]; if (!f) return no(`${type(o)}.${e.n}()`);
        return f(o, ...e.a.map(x => ev(x, env)));
      }
      case 'call': {
        if (e.n === 'get' || e.n === 'exists') {
          const p = ev(e.a[0], env); reads.add(p); if (reads.size > 10) no('too many reads');
          const d = read(p.replace(/^\/databases\/[^/]+\/documents\//, ''));
          return e.n === 'exists' ? !!d : doc(d) ?? null;
        }
        const f = env.f[e.n] || no('unknown function ' + e.n);
        if (f.ps.length !== e.a.length) no('arguments');
        const v = { ...f.env.v }; f.ps.forEach((p, i) => { v[p] = ev(e.a[i], env); });
        const inner = { v, f: f.env.f };
        for (const [n, x] of f.lets) v[n] = ev(x, inner);
        return ev(f.e, inner);
      }
      case 'bin': {
        const bool = x => typeof x === 'boolean' ? x : no(e.op + ' needs a bool');
        if (e.op === '&&') return bool(ev(e.l, env)) && bool(ev(e.r, env));
        if (e.op === '||') return bool(ev(e.l, env)) || bool(ev(e.r, env));
        const l = ev(e.l, env);
        if (e.op === 'is') return type(l) === e.r.v || (e.r.v === 'number' && typeof l === 'number');
        const r = ev(e.r, env);
        if (e.op === '==') return same(l, r);
        if (e.op === '!=') return !same(l, r);
        if (e.op === 'in') return Array.isArray(r) ? r.some(x => same(x, l)) : r instanceof Map ? r.has(l) : no('in');
        if (typeof l !== typeof r || typeof l === 'object') no('compare');
        return e.op === '<' ? l < r : e.op === '<=' ? l <= r : e.op === '>' ? l > r : l >= r;
      }
    }
  }
  const parts = ['databases', '(default)', 'documents', ...path.split('/')];
  let allowed = false;
  const why = [];
  (function walk(b, at, env) {
    const e2 = { v: env.v, f: { ...env.f } };
    for (const [n, f] of Object.entries(b.fns)) e2.f[n] = { ...f, env: e2 };
    if (at === parts.length) for (const a of b.allows) if (a.ops.some(o => op.includes(o))) {
      reads = new Set();
      try { if (ev(a.e, e2) === true) allowed = true; } catch (x) { why.push(x.message); }
    }
    for (const m of b.kids) {
      const v = { ...e2.v };
      if (at + m.segs.length <= parts.length && m.segs.every((s, i) => s.is ? s.is === parts[at + i] : (v[s.bind] = parts[at + i], true)))
        walk(m, at + m.segs.length, { v, f: e2.f });
    }
  })(top, 0, { v: {}, f: {} });
  return { allowed, why };
}
