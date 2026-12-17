/* node test/rules.test.mjs <activation code>   (the code is only needed for the claim tests) */
import { readFileSync } from 'node:fs';
import { parse, check } from './rules.mjs';

const top = parse(readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'));
const code = process.argv[2] || 'x';
const m = o => new Map(Object.entries(o).map(([k, v]) => [k, v && v.constructor === Object && v.ts === undefined ? m(v) : v]));
const now = 1000, T = { ts: now };
const DB = {
  'config/admin': m({ uid: 'teach', priv: 'secret' }), 'config/public': m({ at: T }), 'config/app': m({ groups: [] }),
  'users/sara': m({ name: 'Sara', status: 'active', groups: ['g1'], email: 's@x.com' }),
  'users/omar': m({ name: 'Omar', status: 'active', groups: ['g2'], email: 'o@x.com' }),
  'users/wait': m({ name: 'Wait', status: 'pending', groups: [], email: 'w@x.com' }),
  'users/out': m({ name: 'Out', status: 'blocked', groups: ['g1'], email: 'b@x.com' }),
  'lessons/open': m({ on: true, all: true, groups: [] }), 'lessons/g1': m({ on: true, all: false, groups: ['g1'] }), 'lessons/hid': m({ on: false, all: true, groups: [] }),
  'keys/open': m({ k: 'K' }), 'keys/g1': m({ k: 'K' }), 'keys/hid': m({ k: 'K' }),
  'content/g1__1__0': m({ lesson: 'g1' }), 'content/hid__1__0': m({ lesson: 'hid' }),
  'progress/sara': m({ last: T }), 'users/sara/states/open': m({ d: '{}', c: 1, at: T }),
};
const U = id => id && { uid: id, token: { email: { teach: 't@x.com', sara: 's@x.com', omar: 'o@x.com', wait: 'w@x.com', out: 'b@x.com', neu: 'n@x.com' }[id] } };
let bad = 0, n = 0;
function t(want, who, method, path, after, db = DB) {
  const before = db[path] ?? null;
  const r = check(top, { method, path, auth: U(who), before: method === 'create' ? null : before, after: after && m(after), time: now, read: p => db[p] ?? null });
  n++;
  if (r.allowed !== want) { bad++; console.log(`FAIL ${want ? 'should allow' : 'SHOULD DENY'}: ${who || 'stranger'} ${method} ${path}`, r.why); }
}
const yes = (...a) => t(true, ...a), no = (...a) => t(false, ...a);
const req = o => ({ name: 'New Student', phone: '01012345678', hint: '', email: 'n@x.com', status: 'pending', groups: [], at: T, ...o });

/* strangers get nothing but the "is it set up" flag */
for (const p of Object.keys(DB)) if (p !== 'config/public') { no(null, 'get', p); no(null, 'list', p); no(null, 'delete', p); no(null, 'update', p, { a: 1 }); }
yes(null, 'get', 'config/public'); no(null, 'update', 'config/public', { at: T });
no(null, 'create', 'users/neu', req()); yes(null, 'get', 'rules/v1'); no(null, 'get', 'rules/v0'); no(null, 'create', 'anything/x', { a: 1 });

/* asking to join */
yes('neu', 'create', 'users/neu', req());
for (const o of [{ status: 'active' }, { groups: ['g1'] }, { email: 'other@x.com' }, { extra: 1 }, { name: 'x' }, { name: 'a'.repeat(61) }, { at: { ts: 5 } }, { name: 7 }, { hint: 'h'.repeat(121) }]) no('neu', 'create', 'users/neu', req(o));
no('neu', 'create', 'users/other', req());

/* a student cannot raise himself, read others, or touch the lessons */
for (const s of ['sara', 'wait', 'out', 'neu']) {
  no(s, 'update', `users/${s}`, req({ status: 'active' }));
  no(s, 'delete', `users/${s}`); no(s, 'list', 'users/omar'); no(s, 'get', 'users/omar');
  no(s, 'get', 'config/admin'); no(s, 'get', 'config/app'); no(s, 'update', 'config/app', { groups: [] });
  no(s, 'create', 'config/admin', { uid: s, email: 'x', priv: 'wrong', at: T }); no(s, 'update', 'config/admin', { uid: s, email: 'x', priv: code, at: T });
  no(s, 'update', 'lessons/open', { on: true, all: true, groups: [] }); no(s, 'create', 'keys/new', { k: 'x' }); no(s, 'update', 'keys/open', { k: 'x' });
  no(s, 'create', 'content/x', { lesson: 'open' }); no(s, 'list', 'keys/open'); no(s, 'list', 'content/g1__1__0'); no(s, 'list', 'progress/sara');
}
yes('sara', 'get', 'users/sara'); yes('wait', 'get', 'users/wait');

/* lessons: approved, published, right group */
yes('sara', 'get', 'keys/open'); yes('sara', 'get', 'keys/g1'); no('sara', 'get', 'keys/hid'); yes('sara', 'get', 'content/g1__1__0'); no('sara', 'get', 'content/hid__1__0');
yes('omar', 'get', 'keys/open'); no('omar', 'get', 'keys/g1'); no('omar', 'get', 'content/g1__1__0');
for (const s of ['wait', 'out', 'neu']) { no(s, 'get', 'keys/open'); no(s, 'get', 'keys/g1'); no(s, 'get', 'content/g1__1__0'); no(s, 'list', 'lessons/open'); }
yes('sara', 'list', 'lessons/open'); no('sara', 'list', 'lessons/hid'); no('sara', 'get', 'lessons/hid');

/* progress and saved work: own only, approved only */
yes('sara', 'update', 'progress/sara', { last: T, L: {}, D: {}, V: {} }); yes('omar', 'create', 'progress/omar', { last: T, L: {} });
no('omar', 'update', 'progress/sara', { last: T }); no('omar', 'get', 'progress/sara'); no('wait', 'create', 'progress/wait', { last: T }); no('out', 'create', 'progress/out', { last: T });
no('sara', 'update', 'progress/sara', { last: T, status: 'active' }); no('sara', 'update', 'progress/sara', { last: { ts: 1 } });
yes('sara', 'create', 'users/sara/states/new', { d: '{}', c: 1, at: T }); yes('sara', 'get', 'users/sara/states/open');
no('omar', 'get', 'users/sara/states/open'); no('omar', 'update', 'users/sara/states/open', { d: '{}', c: 1, at: T }); no('out', 'create', 'users/out/states/x', { d: '{}', c: 1, at: T });
no('sara', 'create', 'users/sara/states/big', { d: 'x'.repeat(500001), c: 1, at: T });

/* the teacher */
for (const p of Object.keys(DB)) if (!['config/public'].includes(p)) yes('teach', 'get', p);
for (const p of ['users/sara', 'progress/sara', 'lessons/open', 'keys/open', 'content/g1__1__0', 'users/sara/states/open']) { yes('teach', 'list', p); yes('teach', 'delete', p); }
yes('teach', 'update', 'users/wait', { status: 'active' }); yes('teach', 'create', 'lessons/new', { on: true }); yes('teach', 'update', 'config/app', { groups: [] });
no('teach', 'update', 'config/admin', { uid: 'teach', email: 'x', priv: code, at: T }); no('teach', 'delete', 'config/admin');

/* claiming: right code, once */
const fresh = {};
no('neu', 'create', 'config/admin', { uid: 'neu', email: 'n@x.com', priv: 'guess', at: T }, fresh);
no('neu', 'create', 'config/public', { at: T }, fresh); no('neu', 'get', 'users/sara', undefined, fresh);
if (code !== 'x') { yes('neu', 'create', 'config/admin', { uid: 'neu', email: 'n@x.com', priv: code, at: T }, fresh); no('neu', 'create', 'config/admin', { uid: 'sara', email: 'n@x.com', priv: code, at: T }, fresh); no(null, 'create', 'config/admin', { uid: 'neu', email: 'n@x.com', priv: code, at: T }, fresh); }

console.log(`${n - bad} of ${n} rules checks passed`);
process.exit(bad ? 1 : 0);
