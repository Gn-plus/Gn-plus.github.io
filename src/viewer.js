/* Shows a lesson page inside the platform.
   The page runs as it was written. Its localStorage is swapped for a copy that
   belongs to this student and this lesson, and that copy is saved to the cloud.
   A page can also report results: window.MM?.report({ quiz:[17,20], miss:['النفي'], items:[...], pct:.4 }) */
import { h, icon, nm } from './ui.js';

const BRIDGE = `<script>(()=>{const B=parent.__mm,m=B.state,has=k=>Object.prototype.hasOwnProperty.call(m,k);
const api={getItem:k=>has(k=String(k))?m[k]:null,setItem(k,v){m[String(k)]=String(v);B.touch()},removeItem(k){delete m[String(k)];B.touch()},
clear(){for(const k of Object.keys(m))delete m[k];B.touch()},key:i=>Object.keys(m)[i]??null,get length(){return Object.keys(m).length}};
const box=new Proxy(api,{get:(t,k)=>k in t?t[k]:typeof k==='string'&&has(k)?m[k]:undefined,set:(t,k,v)=>(t.setItem(k,v),true),
deleteProperty:(t,k)=>(t.removeItem(k),true),has:(t,k)=>k in t||has(k),ownKeys:()=>Object.keys(m),getOwnPropertyDescriptor:(t,k)=>has(k)?{value:m[k],writable:true,enumerable:true,configurable:true}:undefined});
try{Object.defineProperty(window,'localStorage',{configurable:true,get:()=>box})}catch(e){}
window.MM={report:o=>B.report(o)};
document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a[href]');if(a&&/^https?:/.test(a.getAttribute('href'))&&!a.target)a.target='_blank'},true);
})()</${'script'}>`;

export function show(host, { title, html, state = {}, note, onClose, onTouch, onReport, onMinute }) {
  const status = h('span.saved', { role: 'status' }, note || '');
  const frame = h('iframe', { title, allow: 'microphone; autoplay; clipboard-write; fullscreen' });
  const box = h('div.viewer', null,
    h('header', null,
      h('button.btn.quiet', { type: 'button', onclick: () => onClose() }, icon('back'), 'الدروس'),
      h('b', null, nm(title)), status),
    frame);
  host.replaceChildren(box);

  window.__mm = { state, touch: () => onTouch?.(), report: o => onReport?.(JSON.parse(JSON.stringify(o || {}))) };   // objects from the frame are foreign to Firestore
  const page = /<head(\s[^>]*)?>/i.test(html) ? html.replace(/<head(\s[^>]*)?>/i, m => m + BRIDGE) : BRIDGE + html;
  /* Count study time only while the page is visible and somebody is using it. */
  let seen = Date.now(), sec = 0;
  const alive = () => { seen = Date.now(); };
  let wrote = 0;
  function write() {
    wrote = Date.now();
    const d = frame.contentDocument;
    d.open(); d.write(page); d.close();
    for (const ev of ['pointerdown', 'keydown', 'touchstart', 'scroll', 'wheel'])
      frame.contentWindow.addEventListener(ev, alive, { passive: true, capture: true });
  }
  write();
  /* a page that reloads itself comes back empty: give it its content again */
  frame.addEventListener('load', () => { if (!frame.contentWindow?.MM && Date.now() - wrote > 300) write(); });
  const STEP = 10;
  const clock = setInterval(() => {
    const talking = frame.contentWindow?.speechSynthesis?.speaking;
    if (document.visibilityState !== 'visible' || (Date.now() - seen > 90000 && !talking)) return;
    sec += STEP;
    if (sec >= 60) { sec -= 60; onMinute?.(1); }
  }, STEP * 1000);

  return {
    say: t => { status.textContent = t; },
    close() {
      clearInterval(clock);
      if (sec >= 30) onMinute?.(1);
      box.remove();
      delete window.__mm;
    },
  };
}
