/**
 * What fingers on the drawing mean. Pure, so accidental lines can be tested for.
 *
 * One finger is a tap until it has moved SLOP pixels, then a drag. A second finger at any moment means pan and zoom:
 * whatever the first finger was doing is dropped, and nothing more happens until every finger is up.
 */
import {dist, type Pt} from './view';
export const SLOP = 12;
export type Fingers = {down: Map<number, Pt>; from: Pt | null; state: 'idle' | 'press' | 'drag' | 'pinch' | 'spent'};
export type Act =
  | {do: 'none'} | {do: 'tap'; at: Pt} | {do: 'start'; from: Pt; at: Pt} | {do: 'drag'; from: Pt; at: Pt} | {do: 'drop'; from: Pt; at: Pt}
  | {do: 'cancel'} | {do: 'pinch'; from: [Pt, Pt]; to: [Pt, Pt]};
export type Touch = {type: 'down' | 'move' | 'up' | 'lost'; id: number; at: Pt};
export const idle = (): Fingers => ({down: new Map(), from: null, state: 'idle'});
const NONE: Act = {do: 'none'};
const pair = (m: Map<number, Pt>) => [...m.values()].slice(0, 2) as [Pt, Pt];

export function touch(f: Fingers, t: Touch): [Fingers, Act] {
  const down = new Map(f.down);
  if (t.type === 'down') { down.set(t.id, t.at);
    if (down.size === 1) return [{down, from: t.at, state: 'press'}, NONE];
    return [{down, from: null, state: down.size === 2 && f.state !== 'spent' ? 'pinch' : f.state === 'pinch' ? 'pinch' : 'spent'}, f.state === 'drag' ? {do: 'cancel'} : NONE]; }
  if (!down.has(t.id)) return [f, NONE];
  if (t.type === 'move') { const was = pair(down); down.set(t.id, t.at);
    if (f.state === 'pinch' && down.size >= 2) return [{...f, down}, {do: 'pinch', from: was, to: pair(down)}];
    if (f.state === 'press' && dist(f.from!, t.at) > SLOP) return [{...f, down, state: 'drag'}, {do: 'start', from: f.from!, at: t.at}];
    return [{...f, down}, f.state === 'drag' ? {do: 'drag', from: f.from!, at: t.at} : NONE]; }
  down.delete(t.id); const end: Fingers = {down, from: null, state: down.size ? 'spent' : 'idle'};
  if (t.type === 'lost') return [end, f.state === 'drag' ? {do: 'cancel'} : NONE]; // the phone took the touch away: a call, a notification, the edge of the screen
  return [end, f.state === 'press' ? {do: 'tap', at: f.from!} : f.state === 'drag' ? {do: 'drop', from: f.from!, at: t.at} : NONE];
}
