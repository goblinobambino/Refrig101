/** Undo and redo. Pure: every drawing is a whole, unchanging value, so a step is just the drawing as it was. */
export type History<T> = {past: T[]; now: T; next: T[]};
export const STEPS = 200;
export const begin = <T>(now: T): History<T> => ({past: [], now, next: []});
/** The same drawing back means nothing happened, so there is no step to undo. */
export const change = <T>(h: History<T>, now: T): History<T> => now === h.now ? h : {past: [...h.past, h.now].slice(-STEPS), now, next: []};
export const undo = <T>(h: History<T>): History<T> => h.past.length ? {past: h.past.slice(0, -1), now: h.past.at(-1)!, next: [h.now, ...h.next]} : h;
export const redo = <T>(h: History<T>): History<T> => h.next.length ? {past: [...h.past, h.now], now: h.next[0], next: h.next.slice(1)} : h;
/** The same change to every step. Steps that do not need it stay the same value. */
export const every = <T>(h: History<T>, f: (d: T) => T): History<T> => ({past: h.past.map(f), now: f(h.now), next: h.next.map(f)});

// ---- writing the steps down. Most steps share nearly everything with the next one, so each different part is written once.
type Obj = Record<string, unknown>;
/** Every list item that two steps share is stored once and pointed at. */
export function pack<T extends object>(h: History<T>): string {
  const parts: string[] = [], at = new Map<string, number>(), ref = (v: unknown) => { const s = JSON.stringify(v); let i = at.get(s); if (i == null) { i = parts.length; at.set(s, i); parts.push(s); } return i; };
  const one = (d: T) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, Array.isArray(v) ? v.map(ref) : ref(v)]));
  return JSON.stringify({parts, steps: [...h.past, h.now, ...h.next].map(one), here: h.past.length});
}
/** Reads the steps back. Every one is checked; a single bad one and the steps are dropped, never the drawing. */
export function unpack<T>(s: string, ok: (v: unknown) => T | null): History<T> | null {
  try { const {parts, steps, here} = JSON.parse(s) as {parts: string[]; steps: Obj[]; here: number}, v = parts.map(p => JSON.parse(p)), get = (i: unknown) => { if (!Number.isInteger(i) || (i as number) >= v.length) throw new Error('gap'); return v[i as number]; };
    const all = steps.map(d => { const x = ok(Object.fromEntries(Object.entries(d).map(([k, i]) => [k, Array.isArray(i) ? i.map(get) : get(i)]))); if (!x) throw new Error('bad'); return x; });
    return Number.isInteger(here) && all[here] ? {past: all.slice(0, here), now: all[here], next: all.slice(here + 1)} : null; } catch { return null; }
}
