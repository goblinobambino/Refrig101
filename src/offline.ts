/** Is the whole app stored on this phone, and is a newer version waiting? Talks to sw.js. Knows nothing about screens. */
import {useSyncExternalStore} from 'react';
export type Offline = {state: 'checking' | 'none' | 'saving' | 'ready' | 'failed'; have: number; need: number; version: string; /** a newer version is stored. It starts when the person says so, or by itself once every window has been closed and the app is opened again */ update: boolean; why: string};
let S: Offline = {state: 'checking', have: 0, need: 0, version: '', update: false, why: ''}; const subs = new Set<() => void>();
const put = (p: Partial<Offline>) => { S = {...S, ...p}; subs.forEach(f => f()); };
export const useOffline = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => S);

type Kind = 'mixed' | 'network' | 'space';
/** Why a download did not finish, and what to do about it. */
const WHY: Record<Kind, string> = {network: 'The download did not finish. Stay online and try again.', mixed: 'The website is part way through an update, so nothing was installed. Try again in about ten minutes.', space: 'There is not enough free space on this phone. Free some up and try again.'};
let reg: ServiceWorkerRegistration | undefined, asked = false, lastFail: Kind | null = null, started = false;
const ask = () => { reg?.active?.postMessage('status'); };
/** The screens say when a reload would lose something being typed. */
let mayReload = () => true; export const reloadOnlyWhen = (f: () => boolean) => { mayReload = f; };
const reload = () => { if (asked || mayReload()) location.reload(); else setTimeout(reload, 1000); };

/** Resolves once a version that is downloading is stored, or has failed. */
const settled = (w: ServiceWorker) => new Promise<boolean>(done => { const f = () => { if (w.state !== 'installing') { w.removeEventListener('statechange', f); done(w.state !== 'redundant'); } }; w.addEventListener('statechange', f); f(); });
function follow(w: ServiceWorker | null) {
  if (!w) return; const first = !reg!.active; if (first) put({state: 'saving', why: ''});
  settled(w).then(ok => { if (!ok) { if (!reg?.active) put({state: 'failed', why: WHY[lastFail ?? 'network']}); } else if (!first && reg!.waiting) put({update: true}); });
  w.addEventListener('statechange', () => { if (w.state === 'activated') ask(); });
}
async function register() { const r = await navigator.serviceWorker.register('sw.js', {updateViaCache: 'none'}); if (r !== reg) { reg = r; r.addEventListener('updatefound', () => follow(r.installing)); } follow(r.installing); return r; }

export async function startOffline() {
  if (!import.meta.env.PROD) return put({state: 'none', why: 'This is the development version.'});
  if (!('serviceWorker' in navigator)) return put({state: 'none', why: window.isSecureContext ? 'This browser cannot store the app. Private browsing often blocks it. Open it in a normal Safari window.' : 'Open the app from an address that starts with https.'});
  const sw = navigator.serviceWorker, had = !!sw.controller;
  if (!started) { started = true;
    sw.addEventListener('controllerchange', () => { if (had || asked) reload(); });
    sw.addEventListener('message', e => { const d = e.data; if (d?.type === 'failed') lastFail = d.kind; if (d?.type !== 'status') return; const ready = d.have === d.need; put({have: d.have, need: d.need, version: d.version, state: ready ? 'ready' : 'failed', why: ready ? '' : `${d.need - d.have} of ${d.need} app files are missing. Stay online and tap the button below to get them.`}); });
    addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { ask(); if (reg?.waiting && reg.active) put({update: true}); } }); }
  try { await register(); if (reg!.waiting && reg!.active) put({update: true}); ask(); } catch { if (!reg?.active) put({state: 'failed', why: WHY.network}); }
}
export type Look = {found: 'new' | 'latest' | 'repaired' | 'offline' | 'failed'; /** what went wrong, in plain words */ why?: string};
/** Looks for a newer version, and puts back any file this version is missing. Needs internet. */
export async function checkForUpdate(): Promise<Look> {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return {found: 'offline'};
  lastFail = null; const failed = (k: Kind): Look => ({found: 'failed', why: WHY[k]});
  if (!reg?.active) { // the first download never finished
    try { await register(); } catch { return {found: 'offline'}; } const w = reg!.installing; if (w && !await settled(w)) return failed(lastFail ?? 'network'); await navigator.serviceWorker.ready; ask(); return {found: 'latest'}; }
  let gone = false; const seen = () => { const w = reg!.installing; if (w) void settled(w).then(ok => { gone = !ok; }); }; reg.addEventListener('updatefound', seen); // a quick failure can be over before update() returns
  let look: Look = {found: 'latest'};
  try { await reg.update(); const w = reg.installing; if (w) gone = !await settled(w); await new Promise(r => setTimeout(r, 50)); if (reg.waiting) { put({update: true}); return {found: 'new'}; } if (gone) look = failed(lastFail ?? 'network'); } catch { look = {found: 'offline'}; } finally { reg.removeEventListener('updatefound', seen); }
  if (S.state === 'failed' && reg.active) { const fix = await repair(); if (fix.ok) return look.found === 'failed' ? look : {found: 'repaired'}; return look.found === 'latest' ? failed(fix.kind) : look; }
  ask(); return look;
}
const repair = () => new Promise<{ok: boolean; kind: Kind}>(done => { const c = new MessageChannel(); c.port1.onmessage = e => done(e.data); setTimeout(() => done({ok: false, kind: 'network'}), 120_000); // the phone may stop the worker part way
  reg!.active!.postMessage('repair', [c.port2]); });
/** From a button. The page reloads itself once the new version has taken over. */
export const installUpdate = () => { asked = true; reg?.waiting?.postMessage('update'); };
