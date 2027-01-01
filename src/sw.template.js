/* Offline store. vite.config.ts fills in the exact list of built files, each with its SHA-256.
   Everything is fetched once, then always served from the phone.
   A new version waits until the person installs it, or until every window of the app has been closed: the browser then starts it by itself the next time the app opens. */
const VERSION = '__VERSION__', HOME = self.registration.scope;
const MINE = `refrig-ref ${new URL(HOME).pathname} `; // two copies on one site each keep to their own files. An address never contains a bare space, so one name cannot be the start of another
const CACHE = MINE + VERSION;
const FILES = /*FILES*/[];
const sha = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
/** The file's bytes, but only if they are exactly what was built. */
const right = async (r, print) => { if (!r || !r.ok) return null; const b = await r.arrayBuffer(); return await sha(b) === print ? b : null; };
const bad = (kind, m) => Object.assign(new Error(m), {kind});

/** Stores every file of this version. All or nothing: one wrong or missing file fails the whole install and the version already here carries on. */
async function store(recheck) {
  const c = await caches.open(CACHE), old = []; for (const k of await caches.keys()) if (k.startsWith(MINE) && k !== CACHE) old.push(await caches.open(k));
  const todo = [...FILES]; let stop;
  const one = async () => { for (let f; !stop && (f = todo.shift());) { try {
    const [path, print] = f, had = await c.match(path); if (had && (!recheck || await right(had.clone(), print))) continue; // checked before it was kept
    let type = '', b = null;
    for (const o of old) { const r = await o.match(path); if (!r) continue; type = r.headers.get('content-type') || ''; if ((b = await right(r, print))) break; } // unchanged since the last version, so an update is small
    // A web host or a cache on the way can hand out an old copy for a while after an update. The second try asks by an address nothing has cached.
    for (const url of [path, `${path}?v=${print.slice(0, 16)}`]) { if (b) break; let r; try { r = await fetch(new Request(url, {cache: 'reload'})); } catch (e) { throw bad('network', `${path}: ${e}`); }
      if (!r.ok && r.status !== 404) throw bad('network', `${path}: ${r.status}`); type = r.headers.get('content-type') || ''; try { b = await right(r, print); } catch (e) { throw bad('network', `${path}: ${e}`); } }
    if (!b) throw bad('mixed', `${path} is not the file this version was built with`);
    await c.put(path, new Response(b, {headers: {'content-type': type}})); // built fresh, because Safari refuses a stored page that was redirected
  } catch (e) { stop = e; } } };
  await Promise.all(Array.from({length: 8}, one)); if (stop) throw stop;
}
const kindOf = e => e.kind || (/quota|space|storage/i.test(`${e.name} ${e.message}`) ? 'space' : 'network');

self.addEventListener('install', e => e.waitUntil(store().catch(async x => { for (const w of await self.clients.matchAll({includeUncontrolled: true})) w.postMessage({type: 'failed', kind: kindOf(x), detail: String(x.message)}); throw x; })));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) { if (k.startsWith(MINE) && k !== CACHE) await caches.delete(k);
    else if (k.startsWith('refrig-ref-')) { const keys = await (await caches.open(k)).keys(); if (keys.some(r => r.url === HOME) && keys.every(r => r.url.startsWith(HOME))) await caches.delete(k); } } // named before copies were kept apart: removed only if it is plainly ours
  await self.clients.claim(); })()));
const status = async () => { const c = await caches.open(CACHE), have = new Set((await c.keys()).map(r => r.url)); return {type: 'status', have: FILES.filter(([p]) => have.has(new URL(p, HOME).href)).length, need: FILES.length, version: VERSION}; };
self.addEventListener('message', e => {
  if (e.data === 'update') self.skipWaiting();
  if (e.data === 'status') e.waitUntil(status().then(s => e.source.postMessage(s)));
  if (e.data === 'repair') e.waitUntil(store(true).then(() => ({ok: true}), x => ({ok: false, kind: kindOf(x)})).then(async r => { e.source.postMessage(await status()); e.ports[0].postMessage(r); }));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || !u.href.startsWith(HOME)) return;
  e.respondWith((async () => { const c = await caches.open(CACHE), hit = await c.match(e.request.mode === 'navigate' ? './' : e.request, {ignoreSearch: true, ignoreVary: true}); return hit || fetch(e.request); })());
});
