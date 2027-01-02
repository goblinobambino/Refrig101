/**
 * Isometric projection. Screen units, y down, one grid step = STEP units on every axis.
 *
 *   +x (east)  runs right and DOWN at 30°
 *   +y (north) runs right and UP at 30°
 *   +z (up)    runs straight up
 *
 * So the eye sits above the south-east corner. Of two points that land on the same spot, the nearer one has the bigger x - y + z.
 * Editor, renderer and hit test all use these numbers, so a finger and a line cannot disagree.
 */
import type {Iso, V3} from './types';

export type Pt = [x: number, y: number];
/** A slanted plane to draw 45s in: flat on the floor, standing north-south, standing east-west. */
export type Plane = 'flat' | 'north-up' | 'east-up';

export const STEP = 48;
const C = Math.sqrt(3) / 2;

export const toScreen = (v: V3): Pt => [(v[0] + v[1]) * C * STEP, ((v[0] - v[1]) / 2 - v[2]) * STEP];
export const depth = (v: V3): number => v[0] - v[1] + v[2];

export const AXES: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
export const DIAGONALS: Record<Plane, V3[]> = {
  flat: [[1, 1, 0], [-1, -1, 0], [1, -1, 0], [-1, 1, 0]],
  'north-up': [[0, 1, 1], [0, -1, -1], [0, 1, -1], [0, -1, 1]],
  'east-up': [[1, 0, 1], [-1, 0, -1], [1, 0, -1], [-1, 0, 1]],
};

/**
 * Turns a drag of (dx, dy) screen units into the nearest grid point along one of the six axis directions.
 * With a plane it uses the four 45° diagonals of that plane INSTEAD, because on isometric paper some diagonals lie exactly
 * on top of an axis (north-and-down looks the same as east) and a guess would be wrong half the time.
 * A drag too short to reach the next grid point gives back the starting point.
 */
export function snap(from: V3, dx: number, dy: number, plane?: Plane): V3 {
  let best: V3 = [...from], off = Infinity;
  for (const d of plane ? DIAGONALS[plane] : AXES) {
    const [ux, uy] = toScreen(d), n = Math.round((dx * ux + dy * uy) / (ux * ux + uy * uy));
    if (n < 1) continue;
    // Direction counts before length: how far the finger is from the LINE, then from the grid point on it.
    const len = Math.hypot(ux, uy), across = Math.abs(dx * uy - dy * ux) / len, along = Math.abs((dx * ux + dy * uy) / len - n * len), score = across + along / 1000;
    if (score < off) { off = score; best = [from[0] + d[0] * n, from[1] + d[1] * n, from[2] + d[2] * n]; }
  }
  return best;
}

/** How far a point is from a line piece, and where along it (0 to 1). */
export function toSegment(p: Pt, a: Pt, b: Pt): {far: number; t: number} {
  const x = b[0] - a[0], y = b[1] - a[1], q = x * x + y * y, t = q ? Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / q)) : 0;
  return {far: Math.hypot(p[0] - a[0] - x * t, p[1] - a[1] - y * t), t};
}

export type Hit = {kind: 'node' | 'run' | 'note'; id: string; /** run only: how far along it from a to b, 0 to 1 */ t?: number};
/**
 * What is under a finger at `point`, within `reach` screen units. Points win over pipe, pipe over notes. Of two equally close, the one in front wins.
 * A run wins over the points when the tap is nearer its middle third than either of its ends, so a short run can still be picked with the whole drawing on the screen.
 * With `only` nothing but points is looked for, for moving them.
 */
export function hit(iso: Iso, point: Pt, reach: number, only?: 'node'): Hit | null {
  let best: Hit | null = null, far = reach, near = -Infinity;
  const take = (h: Hit, f: number, d: number) => { if (f <= reach && (!best || f < far - 0.5 || (f <= far + 0.5 && d > near))) { best = h; far = f; near = d; } };
  const point_ = (kind: 'node' | 'note', list: {id: string; at: V3}[]) => { for (const n of list) { const s = toScreen(n.at); take({kind, id: n.id}, Math.hypot(s[0] - point[0], s[1] - point[1]), depth(n.at)); } };
  point_('node', iso.nodes);
  if (only) return best;
  const node = best as Hit | null, close = node ? far : Infinity, at = new Map(iso.nodes.map(n => [n.id, n.at])), off = (p: Pt) => Math.hypot(p[0] - point[0], p[1] - point[1]);
  best = null; far = reach; near = -Infinity;
  for (const r of iso.runs) {
    const a = at.get(r.a), b = at.get(r.b); if (!a || !b) continue;
    const A = toScreen(a), B = toScreen(b), s = toSegment(point, A, B);
    if (node) { const third = (t: number): Pt => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t], mid = toSegment(point, third(1 / 3), third(2 / 3)).far; if (mid >= Math.min(off(A), off(B), close)) continue; }
    take({kind: 'run', id: r.id, t: s.t}, s.far, depth(a) + (depth(b) - depth(a)) * s.t);
  }
  if (best ?? node) return best ?? node;
  point_('note', iso.notes);
  return best;
}
