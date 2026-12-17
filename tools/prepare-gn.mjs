#!/usr/bin/env node
/* The GN+ A1-A2 page was written before this platform. This adds two lines to a
   copy of it so quiz results and progress reach the dashboard. Nothing visible changes.
     node tools/prepare-gn.mjs <original.html> <out.plain.html>
     node tools/lesson.mjs add <out.plain.html> --id gn-a1-a2 */
import { readFileSync, writeFileSync } from 'node:fs';

const [from, to] = process.argv.slice(2);
let s = readFileSync(from, 'utf8');
const swap = (a, b) => { if (s.split(a).length !== 2) throw new Error('anchor not found exactly once: ' + a); s = s.replace(a, () => b); };

swap("const saveU=()=>store.set('gn-prep',U);",
  "const saveU=()=>{store.set('gn-prep',U);try{const r=U.ready.length,b=U.best?U.best[0]/U.best[1]:0,n=U.pr&&U.pr.n||0;" +
  "window.MM&&MM.report({items:[{k:'t',label:'مواضيع حضّرها',v:r,of:T.length},{k:'s',label:'جمل نطقها صح',v:(U.said||[]).length},{k:'p',label:'بروفات',v:n}],pct:(r/T.length+b+Math.min(1,n/3))/3})}catch(e){}};");
swap('function end(){const s=R.filter(Boolean).length,n=R.length,p=s/n;',
  'function end(){const s=R.filter(Boolean).length,n=R.length,p=s/n;try{window.MM&&MM.report({quiz:[s,n],miss:L.filter((_,x)=>!R[x]).map(z=>refName(z.q.r))})}catch(e){}');
writeFileSync(to, s);
console.log('ok', s.length);
