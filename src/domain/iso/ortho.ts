/**
 * Plan, front and side views made from the isometric, with the same symbols.
 *   plan  = looking down, north at the top
 *   front = looking north, east on the right, up at the top
 *   side  = looking west, north on the right, up at the top (the view from the right-hand end of the front view)
 * When every point has a true position the view is to scale. Otherwise it is laid out in grid steps and says "Not to scale".
 */
import type {Iso, Node, Prim, V3, Worked} from './types';
import {STEP} from './project';
import {bounds, draft, northAxis, TEXT, type Drawn, type RenderOpts, type View} from './render';

export type OrthoView = 'plan' | 'front' | 'side';
export type OrthoScene = Drawn & {/** drawing units to one real inch. Only set when the view is to scale */ perInch?: number};
export const VIEW_NAMES: Record<OrthoView, {name: string; from: string}> = {
  plan: {name: 'PLAN', from: 'Looking down, north at top'}, front: {name: 'FRONT VIEW', from: 'Looking north'}, side: {name: 'SIDE VIEW', from: 'Looking west'},
};
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], far = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function renderOrtho(iso: Iso, worked: Worked | null, which: OrthoView, o: RenderOpts = {}): OrthoScene {
  const N = northAxis(iso.north), E: V3 = [N[1], -N[0], 0], Z: V3 = [0, 0, 1], less = (v: V3): V3 => [-v[0], -v[1], -v[2]];
  const [right, up, eye] = which === 'plan' ? [E, N, Z] : which === 'front' ? [E, Z, less(N)] : [N, Z, E];
  const place = worked?.place, real = !!place && iso.runs.length > 0 && iso.runs.every(r => place.has(r.a) && place.has(r.b)), joined = new Set(iso.runs.flatMap(r => [r.a, r.b]));
  let f = 0;
  if (real) {
    const ps = iso.nodes.filter(n => joined.has(n.id)).map(n => place.get(n.id)!), span = Math.max(...[right, up].map(a => { const q = ps.map(p => dot(p, a)); return Math.max(...q) - Math.min(...q); }), 1e-6);
    const short = Math.min(...iso.runs.map(r => far(place.get(r.a)!, place.get(r.b)!)).filter(x => x > 1e-6), span);
    f = Math.min(1100 / span, Math.max(44 / short, 420 / span)) / STEP;
  }
  const pos = (n: Node): V3 => { if (!real) return n.at; if (!joined.has(n.id)) return noteSpot({...iso, nodes: iso.nodes.filter(m => joined.has(m.id))}, n.at, pos); const p = place!.get(n.id)!; return [p[0] * f, p[1] * f, p[2] * f]; };
  const view: View = {flat: true, pos, to: v => [dot(v, right) * STEP, -dot(v, up) * STEP], depth: v => dot(v, eye), north: which === 'plan' ? [0, -1] : null,
    note: real ? at => noteSpot(iso, at, pos) : undefined};
  const s = draft(iso, worked, view, o), size = o.text ?? TEXT, cx = s.box.x + s.box.w / 2, y = s.box.y + s.box.h + size, v = VIEW_NAMES[which];
  const word = (t: string, i: number, k: number, bold?: boolean): Prim => ({t: 'text', at: [cx, y + i * size * 1.35], s: t, size: size * k, ink: 'text', anchor: 'middle', bold, id: 'title'});
  const title = [word(v.name, 0, 1.15, true), word(v.from, 1, 1), word(real ? 'Drawn to scale' : 'Not to scale', 2, 1)], t = bounds(title), x0 = Math.min(s.box.x, t.x - 8), x1 = Math.max(s.box.x + s.box.w, t.x + t.w + 8);
  return {...s, prims: [...s.prims, ...title], box: {x: x0, y: s.box.y, w: x1 - x0, h: t.y + t.h + 8 - s.box.y}, ...(real ? {perInch: f * STEP} : {})};
}

/** Notes sit on grid points. In a view to scale they follow the pipe or the point they were put on. */
function noteSpot(iso: Iso, at: V3, pos: (n: Node) => V3): V3 {
  const byId = new Map(iso.nodes.map(n => [n.id, n])), mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  for (const r of iso.runs) { const a = byId.get(r.a), b = byId.get(r.b); if (!a || !b) continue; const L = far(a.at, b.at), t = L ? far(a.at, at) / L : 0; if (t <= 1 && far(mix(a.at, b.at, t), at) < 0.01) return mix(pos(a), pos(b), t); }
  const n = [...iso.nodes].sort((a, b) => far(a.at, at) - far(b.at, at))[0]; if (!n) return at;
  const p = pos(n); return [p[0] + at[0] - n.at[0], p[1] + at[1] - n.at[1], p[2] + at[2] - n.at[2]];
}
