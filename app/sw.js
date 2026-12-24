/* HexFront: keeps every file of the game on the phone, so it starts with no internet.
   tools/build.js writes the version and the list. A new version is fetched in the background and takes over at the next start,
   so a running match never gets half of one version and half of another. */
const VERSION = '@VERSION@', FILES = ['@FILES@'];
const HERE = 'hexfront-' + VERSION;

self.addEventListener('install', e => e.waitUntil((async () => {
  const box = await caches.open(HERE), line = FILES.slice();
  const fetchOne = async () => {
    for (let f = line.shift(); f !== undefined; f = line.shift()) {
      const r = await fetch(f, { cache: 'no-cache' });
      if (!r.ok) throw new Error(f + ' ' + r.status);
      await box.put(f, r.redirected ? new Response(await r.blob(), { headers: r.headers }) : r);
    }
  };
  await Promise.all([fetchOne(), fetchOne(), fetchOne(), fetchOne(), fetchOne(), fetchOne()]);
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('hexfront-') && k !== HERE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const q = e.request;
  if (q.method !== 'GET' || new URL(q.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    const box = await caches.open(HERE);
    return await box.match(q.mode === 'navigate' ? './' : q, { ignoreSearch: true }) || fetch(q);
  })());
});
