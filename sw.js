// Serves Squall Line from the phone's own storage. A version is used only once every one of its files has been saved, and a newer one
// takes over the next time the game is opened, never in the middle of a flight.
const META = 'squall-meta', get = async k => { const r = await (await caches.open(META)).match(k); return r ? r.text() : ''; }, put = async (k, v) => (await caches.open(META)).put(k, new Response(v)); let now = null;
self.addEventListener('install', () => self.skipWaiting()); self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin || u.searchParams.has('fresh')) return;
  e.respondWith((async () => {
    if (r.mode === 'navigate' || now === null) { const ready = await get('ready'); if (r.mode === 'navigate') { now = ready; if (ready) { await put('now', ready); for (const k of await caches.keys()) if (k.startsWith('squall-v-') && k !== 'squall-v-' + ready) await caches.delete(k); } } else now = await get('now') || ready; }
    if (now) { const base = new URL(self.registration.scope).pathname; let p = u.pathname.slice(base.length); if (!p || p.endsWith('/')) p += 'index.html'; const hit = await (await caches.open('squall-v-' + now)).match(base + decodeURI(p)); if (hit) return hit; }
    return fetch(r);
  })());
});
