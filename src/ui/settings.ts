/** Settings and typed-in calculator values. Kept in memory, written through to SQLite. */
import {useSyncExternalStore} from 'react';
import {all, tx} from '../db/client';
import {FAMILIES, PIPE, SETS, SIZES} from '../data/tables';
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

const SCHEDULES = new Set(PIPE.sizes.flatMap(p => p.walls.flatMap(w => w.sch))), isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v), of = (...o: string[]) => (v: unknown) => typeof v === 'string' && o.includes(v) ? v : undefined;
const size = (v: unknown) => typeof v === 'string' && SIZES.includes(v) ? v : undefined, sch = (v: unknown) => typeof v === 'string' && SCHEDULES.has(v) ? v : undefined, keep = (v: Record<string, unknown>, ok: (k: string, x: unknown) => unknown) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === '__proto__' ? undefined : ok(k, x)]).filter(([, x]) => x !== undefined));
const CHECK: {[K in keyof Settings]: (v: unknown) => unknown} = {size, sch, units: of('frac', 'dec', 'mm'), press: of('psig', 'kPa'), temp: of('F', 'C'), theme: of('auto', 'light', 'dark'),
  elev: v => v === null || typeof v === 'number' && v >= -1000 && v <= 15000 ? v : undefined, cmp: v => v === null ? null : isObj(v) && size(v.size) && sch(v.sch) ? {size: v.size, sch: v.sch} : undefined,
  cls: v => isObj(v) ? keep(v, (k, x) => FAMILIES.some(f => f.id === k) && (x === '' || SETS[k as 'threaded'].tables.some(t => t.cls === x)) ? x : undefined) : undefined,
  calc: v => isObj(v) ? keep(v, (_, x) => isObj(x) ? keep(x, (_, y) => typeof y === 'string' && y.length <= 60 ? y : undefined) : undefined) : undefined};
/** A stored setting made safe to use. `value` is the parsed value, not its JSON text. Undefined means it is no good and the default should stand. Inside `cls` and `calc` only the bad parts are dropped. */
export function cleanSetting<K extends keyof Settings>(key: K, value: unknown): Settings[K] | undefined;
export function cleanSetting(key: string, value: unknown): unknown;
export function cleanSetting(key: string, value: unknown) { return Object.hasOwn(CHECK, key) ? CHECK[key as keyof Settings](value) : undefined; }
export async function loadSettings() {
  const next: any = {...DEFAULTS};
  for (const {key, value} of await all('SELECT key,value FROM setting')) { try { const v = cleanSetting(key, JSON.parse(value)); if (v !== undefined) next[key] = v; } catch { /* a damaged setting falls back to its default */ } }
  S = next; subs.forEach(f => f());
}
