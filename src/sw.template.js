/* Offline store. vite.config.ts fills in the exact list of built files, each with a fingerprint.
   Everything is fetched once, then always served from the phone. A new version waits until the person installs it. */
const VERSION = '__VERSION__', PREFIX = 'refrig-ref-', CACHE = PREFIX + VERSION, LIST = '__list';
const FILES = /*FILES*/[];
const clean = async r => r.redirected ? new Response(await r.blob(), {status: 200, headers: r.headers}) : r; // Safari refuses pages that were redirected
async function older(path, print) { // unchanged files are copied from the version already here, so an update is small
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) { const c = await caches.open(k), l = await c.match(LIST); if (l && (await l.json())[path] === print) { const hit = await c.match(path); if (hit) return hit; } }
}
async function store() {
  const c = await caches.open(CACHE), todo = [...FILES]; let bad;
  const one = async () => { for (let f; !bad && (f = todo.shift());) { try {
    const [path, print] = f; if (await c.match(path)) continue; // left from an install that was cut off
    let r = await older(path, print);
    if (!r) { r = await fetch(new Request(path, {cache: 'reload'})); const html = (r.headers.get('content-type') || '').includes('text/html');
      if (!r.ok) throw new Error(path + ' ' + r.status); if (html !== (path === './')) throw new Error(path + ' is not the real file'); // a hotel or site wifi sign-in page answers 200 to everything
      if (path === './' && !(await r.clone().text()).includes('id="root"')) throw new Error('not the app page'); r = await clean(r); }
    await c.put(path, r); } catch (e) { bad = e; } } };
  await Promise.all(Array.from({length: 8}, one)); if (bad) throw bad; // all or nothing: a half-stored app never goes live
  await c.put(LIST, new Response(JSON.stringify(Object.fromEntries(FILES)), {headers: {'content-type': 'application/json'}}));
}
self.addEventListener('install', e => e.waitUntil(store()));
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('message', e => {
  if (e.data === 'update') self.skipWaiting();
  if (e.data === 'status') e.waitUntil((async () => { const c = await caches.open(CACHE), have = new Set((await c.keys()).map(r => r.url)); e.source.postMessage({type: 'status', have: FILES.filter(([p]) => have.has(new URL(p, self.registration.scope).href)).length, need: FILES.length, version: VERSION}); })());
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => { const c = await caches.open(CACHE), hit = await c.match(e.request.mode === 'navigate' ? './' : e.request, {ignoreSearch: true, ignoreVary: true}); return hit || fetch(e.request); })());
});
