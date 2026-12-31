/* The app on the phone. It keeps the shell (the page, its script, style, letters and icons), so it opens at once and also
   without a connection. What people see inside always comes fresh from the database: nothing of that is kept here.
   It also shows reminders, while the platform is closed too. Built by tools/build.mjs, which fills in the two lists. */
const SHELL = 'gn-47400fb5d4', FILES = ["assets/app.js?v=cb4e502f","assets/early.js?v=f6e26744","assets/style.css?v=8937d8ce","config.js?v=b7be0f27","assets/fonts/el-messiri-arabic.woff2","assets/fonts/el-messiri-latin.woff2","assets/fonts/readex-pro-arabic.woff2","assets/fonts/readex-pro-latin.woff2","assets/icon.svg","assets/icon-192.png"], MARK = 'assets/app.js?v=cb4e502f';
const root = new URL('./', self.registration.scope), mine = new Set(FILES.map(f => new URL(f, root).href));

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(SHELL); await c.addAll(FILES);
  const page = await fetch(root, { cache: 'reload' }); if (!page.ok || !(await page.clone().text()).includes(MARK)) throw new Error('the page is of another version');
  await c.put(root, page); await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('gn-') && k !== SHELL) await caches.delete(k);
  await self.clients.claim();
})()));

/* the page itself: the newest one, or the one we keep when the network takes too long */
async function page() {
  const kept = await caches.match(root), fresh = fetch(root, { cache: 'no-cache' }).then(r => r.ok ? r : kept || r);
  if (!kept) return fresh;
  return Promise.race([fresh.catch(() => kept), new Promise(yes => setTimeout(() => yes(kept.clone()), 2500))]);
}
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== root.origin) return;
  if (r.mode === 'navigate') { if (u.pathname === root.pathname) e.respondWith(page()); }
  else if (mine.has(u.href)) e.respondWith(caches.match(u.href).then(x => x || fetch(r)));
});

self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(d.title || 'GN+', { body: d.body || '', tag: d.tag, dir: 'rtl', lang: 'ar', icon: 'assets/icon-192.png', badge: 'assets/badge.png', data: { url: d.url || '' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const to = new URL('./#' + (e.notification.data?.url || ''), self.registration.scope).href;
  e.waitUntil((async () => {
    for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) if (c.url.startsWith(self.registration.scope)) { await c.focus(); await c.navigate?.(to).catch(() => {}); return; }
    await self.clients.openWindow(to);
  })());
});
