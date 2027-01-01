/**
 * A drawing that is open: what it is now, its undo steps, and whether it is stored.
 * Kept for as long as the app runs, so leaving the screen loses nothing. The drawing is stored at once; the steps are written down a moment after the last change, and when the app goes to the background.
 * If the app was closed between the two, the drawing as stored becomes the newest step, so going back from it still works.
 */
import {useEffect, useSyncExternalStore} from 'react';
import {keepSteps, keptSteps, loadDrawing, saver, type DrawingRow} from '../../db/drawings';
import {check} from '../../domain/iso/edit';
import type {Drawing} from '../../domain/iso/types';
import {begin, change, pack, redo, undo, unpack, type History} from './history';

export type Session = {id: string; state: 'loading' | 'missing' | 'broken' | 'failed' | 'ready'; row: DrawingRow | null; job: string; hist: History<Drawing> | null; save: 'saved' | 'saving' | 'failed'; /** the last change could not be read back, so it was not made */ refused?: boolean};
type Live = {s: Session; subs: Set<() => void>; saver: ReturnType<typeof saver>; stepsFor: unknown; timer: number};
const live = new Map<string, Live>();
const put = (l: Live, p: Partial<Session>) => { l.s = {...l.s, ...p}; l.subs.forEach(f => f()); };
function get(id: string): Live {
  let l = live.get(id); if (l) return l;
  l = {s: {id, state: 'loading', row: null, job: '', hist: null, save: 'saved'}, subs: new Set(), saver: saver(id, save => put(l!, {save})), stepsFor: null, timer: 0}; live.set(id, l); return l;
}
/** Reads what is stored. What is already open stays, unless something else, such as a restored backup, has replaced it. */
async function load(l: Live) {
  const {id} = l.s; try {
    if (l.saver.pending()) return; const r = await loadDrawing(id); if (l.saver.pending()) return;
    if (!r) return put(l, {state: 'missing', hist: null}); const {row, job} = r;
    if (l.s.hist && JSON.stringify(l.s.hist.now) === r.body) return put(l, {state: 'ready', row, job});
    if (!r.drawing) return put(l, {state: 'broken', row, job, hist: null});
    const kept = await keptSteps(id).catch(() => null), old = kept ? unpack(kept, check) : null; if (l.s.state === 'ready' && l.saver.pending()) return;
    put(l, {state: 'ready', row, job, save: 'saved', hist: !old ? begin(r.drawing) : JSON.stringify(old.now) === r.body ? old : change(old, r.drawing)});
  } catch (e) { console.warn('drawing', e); if (!l.s.hist) put(l, {state: 'failed'}); }
}
function writeSteps(l: Live) { const h = l.s.hist; if (!h || l.stepsFor === h || !(h.past.length + h.next.length)) return; l.stepsFor = h; void keepSteps(l.s.id, pack(h)).catch(() => { l.stepsFor = null; }); }

export function useSession(id: string) {
  const l = get(id), s = useSyncExternalStore(f => { l.subs.add(f); return () => { l.subs.delete(f); }; }, () => l.s);
  useEffect(() => { void load(l); const hide = () => { if (document.visibilityState === 'hidden') writeSteps(l); }; document.addEventListener('visibilitychange', hide); addEventListener('pagehide', hide); return () => { document.removeEventListener('visibilitychange', hide); removeEventListener('pagehide', hide); writeSteps(l); }; }, [l]);
  const to = (f: (h: History<Drawing>) => History<Drawing>) => { const h = l.s.hist; if (!h) return; const n = f(h); if (n === h) return; put(l, {hist: n}); if (n.now !== h.now) void l.saver.save(n.now); clearTimeout(l.timer); l.timer = window.setTimeout(() => writeSteps(l), 1200); };
  return {...s, /** one change, one undo step */ set: (d: Drawing) => { const ok = !!check(d); put(l, {refused: !ok}); if (ok) to(h => change(h, d)); }, undo: () => to(undo), redo: () => to(redo), retry: () => void l.saver.retry(), reload: () => void load(l)};
}
export type Open = ReturnType<typeof useSession>;
/** Deleted for good: nothing of it may be written again. */
export const forgetSession = (id: string) => { clearTimeout(live.get(id)?.timer); live.delete(id); };
