/** Is the whole app stored on this phone, and is a newer version waiting? Talks to sw.js. Knows nothing about screens. */
import {useSyncExternalStore} from 'react';
export type Offline = {state: 'checking' | 'none' | 'saving' | 'ready' | 'failed'; have: number; need: number; version: string; /** a newer version is stored and waiting for the person to say yes */ update: boolean; why: string};
let S: Offline = {state: 'checking', have: 0, need: 0, version: '', update: false, why: ''}; const subs = new Set<() => void>();
const put = (p: Partial<Offline>) => { S = {...S, ...p}; subs.forEach(f => f()); };
export const useOffline = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => S);
let reg: ServiceWorkerRegistration | undefined, asked = false;
const ask = () => { (reg?.active ?? reg?.installing)?.postMessage('status'); };

export async function startOffline() {
  if (!import.meta.env.PROD) return put({state: 'none', why: 'This is the development version.'});
  if (!('serviceWorker' in navigator)) return put({state: 'none', why: window.isSecureContext ? 'This browser cannot store the app. Private browsing often blocks it. Open it in a normal Safari window.' : 'Open the app from an address that starts with https.'});
  const sw = navigator.serviceWorker, had = !!sw.controller;
  sw.addEventListener('controllerchange', () => { if (had || asked) location.reload(); });
  sw.addEventListener('message', e => { if (e.data?.type !== 'status') return; const {have, need, version} = e.data, ready = have === need; put({have, need, version, state: ready ? 'ready' : reg?.installing || !reg?.active ? 'saving' : 'failed', why: ready ? '' : S.why}); });
  try {
    reg = await sw.register('sw.js', {updateViaCache: 'none'});
    const follow = (w: ServiceWorker | null) => { if (!w) return; if (!reg!.active) put({state: 'saving'});
      w.addEventListener('statechange', () => { if (w.state === 'installed' && reg!.active && reg!.active !== w) put({update: true}); if (w.state === 'activated') ask(); if (w.state === 'redundant' && !reg!.active) put({state: 'failed', why: 'The connection dropped before everything was stored. Stay online and try again.'}); }); };
    follow(reg.installing); reg.addEventListener('updatefound', () => follow(reg!.installing)); if (reg.waiting && reg.active) put({update: true});
    await sw.ready; ask(); addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { ask(); if (reg?.waiting) put({update: true}); } });
  } catch { put({state: 'failed', why: 'The app could not be stored on this phone. Stay online and try again.'}); }
}
/** Looks for a newer version. Needs internet. */
export async function checkForUpdate(): Promise<'found' | 'latest' | 'offline'> {
  if (!reg) { await startOffline(); return S.state === 'failed' || S.state === 'none' ? 'offline' : 'latest'; }
  try { await reg.update(); } catch { return 'offline'; }
  const w = reg.installing; if (w) await new Promise<void>(done => { w.addEventListener('statechange', () => { if (w.state !== 'installing') done(); }); });
  ask(); if (reg.waiting) { put({update: true}); return 'found'; } return 'latest';
}
/** Only ever called from a button. The page reloads itself once the new version has taken over. */
export const installUpdate = () => { asked = true; reg?.waiting?.postMessage("update"); };
