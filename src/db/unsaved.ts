/**
 * Drawings with a change the phone has not stored yet. Every screen can ask, so a failed save is never hidden by leaving the drawing.
 * Kept small and apart, because it is loaded with the app and the drawing screens are not.
 */
type Open = {name: () => string; /** the last try did not work */ failed: () => boolean; /** tries now; true when nothing is left to store */ flush: () => Promise<boolean>; /** forgets it: something else has taken its place */ drop: () => void};
export type Unsaved = {id: string; name: string};
const open = new Map<string, Open>(), subs = new Set<() => void>(); let bad: Unsaved[] = [];
/** Called when a save fails or works again. */
export const lookAgain = () => { const now = [...open].filter(([, o]) => o.failed()).map(([id, o]) => ({id, name: o.name()})); if (JSON.stringify(now) !== JSON.stringify(bad)) { bad = now; subs.forEach(f => f()); } };
export const watchOpen = (id: string, o: Open) => { open.set(id, o); };
export const forget = (id: string) => { open.delete(id); lookAgain(); };
export const onUnsaved = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const unsaved = () => bad;
export class NotStored extends Error {}
/** Stores what is waiting, before anything that reads or replaces the stored drawings. Refuses in plain words when the phone cannot. */
export async function storeFirst(after: string, id?: string): Promise<void> {
  const list = [...open].filter(([k]) => id == null || k === id), left = (await Promise.all(list.map(async ([, o]) => await o.flush() ? '' : o.name()))).filter(Boolean); lookAgain();
  if (left.length) throw new NotStored(`The phone could not store the last changes to ${left.map(n => `“${n}”`).join(' and ')}. It may be out of space. Free up some space and try again. ${after}`);
}
/** Tries again now, without complaint. */
export const tryAgain = () => { for (const o of open.values()) void o.flush().then(lookAgain); };
/** After a restore: what was open belongs to the old data, so it must never be written over the new. */
export const dropAll = () => { for (const o of [...open.values()]) o.drop(); open.clear(); lookAgain(); };
