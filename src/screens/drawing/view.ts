/** Where the drawing sits on the screen. Pure. Screen point = drawing point x k + (x, y). */
export type Pt = [number, number];
export type View = {k: number; x: number; y: number};
export type Box = {x: number; y: number; w: number; h: number};
export const MIN = .2, MAX = 5;
export const toView = (v: View, [x, y]: Pt): Pt => [x * v.k + v.x, y * v.k + v.y];
export const fromView = (v: View, [x, y]: Pt): Pt => [(x - v.x) / v.k, (y - v.y) / v.k];
export const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
/** Zooms about a point on the screen, so what is there stays there. */
export function zoomAt(v: View, at: Pt, by: number): View { const k = Math.min(MAX, Math.max(MIN, v.k * by)), f = k / v.k; return {k, x: at[0] - (at[0] - v.x) * f, y: at[1] - (at[1] - v.y) * f}; }
/** Two fingers: what was under each finger stays under it. */
export function pinch(v: View, from: [Pt, Pt], to: [Pt, Pt]): View { const a = mid(...from), b = mid(...to), z = zoomAt(v, a, dist(...to) / Math.max(1, dist(...from))); return {...z, x: z.x + b[0] - a[0], y: z.y + b[1] - a[1]}; }
/** Everything in sight, in the middle, without blowing a small drawing up past `most`. */
export function fit(box: Box, w: number, h: number, pad = 44, most = 1.4): View {
  const k = Math.min(most, Math.max(MIN, Math.min((w - pad * 2) / Math.max(box.w, 1), (h - pad * 2) / Math.max(box.h, 1))));
  return {k, x: w / 2 - (box.x + box.w / 2) * k, y: h / 2 - (box.y + box.h / 2) * k};
}
/** Moves the view just enough to bring a point inside the edges. */
export function reveal(v: View, p: Pt, w: number, h: number, edge = 70): View { const [x, y] = toView(v, p), e = Math.min(edge, w / 3, h / 3), d = (n: number, m: number) => n < e ? e - n : n > m - e ? m - e - n : 0; const dx = d(x, w), dy = d(y, h); return dx || dy ? {...v, x: v.x + dx, y: v.y + dy} : v; }
