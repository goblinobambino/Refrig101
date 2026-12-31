import {useSyncExternalStore} from 'react';
export type Route = {path: string[]; q: URLSearchParams; raw: string};
const read = () => location.hash || '#/';
const sub = (f: () => void) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); };
export const parse = (raw: string): Route => { const [p, q = ''] = raw.replace(/^#\/?/, '').split('?'); return {path: p.split('/').filter(Boolean).map(decodeURIComponent), q: new URLSearchParams(q), raw}; };
export const useRoute = (): Route => parse(useSyncExternalStore(sub, read));
export const go = (to: string, replace = false) => { if (replace) { history.replaceState(null, '', to); dispatchEvent(new HashChangeEvent('hashchange')); } else location.hash = to; };
