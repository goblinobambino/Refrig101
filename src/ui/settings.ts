/** Settings and typed-in calculator values. Kept in memory, written through to SQLite. */
import {useSyncExternalStore} from 'react';
import {all, tx} from '../db/client';
export type Settings = {size: string; sch: string; units: 'frac' | 'dec' | 'mm'; press: 'psig' | 'kPa'; temp: 'F' | 'C'; theme: 'auto' | 'light' | 'dark'; elev: number | null; cmp: {size: string; sch: string} | null; cls: Record<string, string>; calc: Record<string, Record<string, string>>};
export const DEFAULTS: Settings = {size: '2', sch: '40', units: 'frac', press: 'psig', temp: 'F', theme: 'auto', elev: null, cmp: null, cls: {}, calc: {}};
let S: Settings = {...DEFAULTS}; const subs = new Set<() => void>(); let failed: (m: string) => void = () => {};
export const onSaveError = (f: (m: string) => void) => { failed = f; };
export const getSettings = () => S;
export const useSettings = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => S);
export function set(p: Partial<Settings>) { // null and nested objects are stored as JSON text
  S = {...S, ...p}; subs.forEach(f => f());
  if (p.theme) try { localStorage.setItem('theme', p.theme); } catch { /* only used to avoid a flash at start-up */ }
  tx(Object.entries(p).map(([k, v]) => ['INSERT INTO setting(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [k, JSON.stringify(v)]])).catch(() => failed('Could not save that setting.'));
}
export const setCalc = (id: string, k: string, v: string) => set({calc: {...S.calc, [id]: {...S.calc[id], [k]: v}}});
export const clearCalc = (id: string) => set({calc: {...S.calc, [id]: {}}});
export async function loadSettings() {
  const next: any = {...DEFAULTS};
  for (const {key, value} of await all('SELECT key,value FROM setting')) { try { const v = JSON.parse(value), d = (DEFAULTS as any)[key]; if (key in DEFAULTS && (d === null || v === null || typeof v === typeof d)) next[key] = v; } catch { /* a damaged setting falls back to its default */ } }
  S = next; subs.forEach(f => f());
}
