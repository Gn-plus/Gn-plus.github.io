/* Shows reminders, also while the platform is closed. It keeps no files: every page still comes from the network. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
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
