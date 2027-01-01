import {useSyncExternalStore} from 'react';
export type Route = {path: string[]; q: URLSearchParams; raw: string};
const read = () => location.hash || '#/';
const sub = (f: () => void) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); };
/** A mistyped or cut-off link (`100%`) is taken as it stands instead of stopping the app. */
const plain = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };
export const parse = (raw: string): Route => { const [p, q = ''] = raw.replace(/^#\/?/, '').split('?'); return {path: p.split('/').filter(Boolean).map(plain), q: new URLSearchParams(q), raw}; };
export const useRoute = (): Route => parse(useSyncExternalStore(sub, read));
export const go = (to: string, replace = false) => { if (replace) { try { history.replaceState(history.state, '', to); } catch { return location.replace(to); /* Safari allows only so many a minute */ } dispatchEvent(new HashChangeEvent('hashchange')); } else location.hash = to; };
