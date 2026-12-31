/* Frostline offline store. Everything is fetched once, then always served from the phone. */
const VERSION = '1.0.0';
const CACHE = 'frostline-' + VERSION;
const FILES = ['./','css.css','manifest.webmanifest','icons/icon-180.png','icons/icon-192.png','icons/icon-512.png',
  'js/app.js','js/ui.js','js/calcs.js','js/calc.js','js/draw.js','js/examples.js','data/index.js',
  'data/pipe.js','data/threaded.js','data/threads.js','data/buttweld.js','data/socketweld.js','data/flanges.js','data/supports.js','data/expansion.js','data/r717.js'];
const clean = async r => r.redirected ? new Response(await r.blob(), {status:200, headers:r.headers}) : r; // Safari refuses redirected pages
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await Promise.all(FILES.map(async f => {
    const r = await fetch(new Request(f, {cache:'reload'}));
    if (!r.ok) throw new Error(f + ' ' + r.status);      // all or nothing: a half-saved app must not go live
    await c.put(f, await clean(r));
  }));
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('frostline-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('message', e => {
  if (e.data === 'update') self.skipWaiting();
  if (e.data === 'status') e.waitUntil((async () => {
    const c = await caches.open(CACHE); let n = 0;
    for (const f of FILES) if (await c.match(f)) n++;
    e.source.postMessage({type:'status', have:n, need:FILES.length, version:VERSION});
  })());
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(e.request.mode === 'navigate' ? './' : e.request, {ignoreSearch:true});
    return hit || fetch(e.request);
  })());
});
