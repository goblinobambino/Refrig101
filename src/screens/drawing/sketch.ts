/** Changes to a blank-grid sketch, and what is under a finger on it. Pure. One unit is one square; y goes down the page. */
import type {Sketch, TitleBlock} from '../../domain/iso/types';
type P = [number, number];
export type LineStyle = Sketch['lines'][number]['style'];
export type Kind = 'line' | 'circle' | 'dim' | 'text';
export type Picked = {kind: Kind; id: string};
const LIST = {line: 'lines', circle: 'circles', dim: 'dims', text: 'texts'} as const;
const uid = () => crypto.randomUUID().slice(0, 8);
export const newSketch = (view: Sketch['view'], title: TitleBlock): Sketch => ({v: 1, kind: 'sketch', view, lines: [], circles: [], dims: [], texts: [], title});
export const near = ([x, y]: P): P => [Math.round(x) + 0, Math.round(y) + 0];
/** The far end of a line: a grid point, straight across or up when the finger is close to straight. */
export function end(a: P, to: P): P { const dx = to[0] - a[0], dy = to[1] - a[1], flat = Math.abs(dy) < Math.abs(dx) * .18, up = Math.abs(dx) < Math.abs(dy) * .18; return near([up ? a[0] : to[0], flat ? a[1] : to[1]]); }
export const half = (r: number) => Math.round(r * 2) / 2;

export const addLine = (s: Sketch, a: P, b: P, style: LineStyle): Sketch => a[0] === b[0] && a[1] === b[1] ? s : {...s, lines: [...s.lines, {id: uid(), pts: [a, b], style}]};
export const addCircle = (s: Sketch, at: P, r: number): Sketch => r > 0 ? {...s, circles: [...s.circles, {id: uid(), at, r}]} : s;
export const addDim = (s: Sketch, a: P, b: P, text: string): Sketch => a[0] === b[0] && a[1] === b[1] || !text.trim() ? s : {...s, dims: [...s.dims, {id: uid(), a, b, text: text.trim()}]};
export const addText = (s: Sketch, at: P, text: string): Sketch => text.trim() ? {...s, texts: [...s.texts, {id: uid(), at, text: text.trim()}]} : s;
export const remove = (s: Sketch, {kind, id}: Picked): Sketch => ({...s, [LIST[kind]]: (s[LIST[kind]] as {id: string}[]).filter(x => x.id !== id)});
export const setStyle = (s: Sketch, id: string, style: LineStyle): Sketch => ({...s, lines: s.lines.map(l => l.id === id ? {...l, style} : l)});
/** Text emptied is text removed. */
export const setText = (s: Sketch, p: Picked, text: string): Sketch => p.kind !== 'dim' && p.kind !== 'text' ? s : !text.trim() ? remove(s, p) : {...s, [LIST[p.kind]]: (s[LIST[p.kind]] as {id: string}[]).map(x => x.id === p.id ? {...x, text: text.trim()} : x)};
export function move(s: Sketch, {kind, id}: Picked, [dx, dy]: P): Sketch {
  if (!dx && !dy) return s; const m = ([x, y]: P): P => [x + dx, y + dy];
  switch (kind) { case 'line': return {...s, lines: s.lines.map(l => l.id === id ? {...l, pts: l.pts.map(m)} : l)}; case 'circle': return {...s, circles: s.circles.map(c => c.id === id ? {...c, at: m(c.at)} : c)};
    case 'dim': return {...s, dims: s.dims.map(d => d.id === id ? {...d, a: m(d.a), b: m(d.b)} : d)}; case 'text': return {...s, texts: s.texts.map(t => t.id === id ? {...t, at: m(t.at)} : t)}; }
}
function away(p: P, a: P, b: P) { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); }
/** The nearest thing within `reach` squares. Words win over lines, because they are smaller. */
export function pick(s: Sketch, p: P, reach: number): Picked | null {
  let best: Picked | null = null, d = reach; const see = (kind: Kind, id: string, n: number) => { if (n < d) { d = n; best = {kind, id}; } };
  for (const t of s.texts) see('text', t.id, away(p, t.at, [t.at[0] + t.text.length * .35, t.at[1]]) * .6); for (const x of s.dims) see('dim', x.id, away(p, x.a, x.b) * .8);
  for (const c of s.circles) see('circle', c.id, Math.min(Math.abs(Math.hypot(p[0] - c.at[0], p[1] - c.at[1]) - c.r), Math.hypot(p[0] - c.at[0], p[1] - c.at[1]))); for (const l of s.lines) for (let i = 1; i < l.pts.length; i++) see('line', l.id, away(p, l.pts[i - 1], l.pts[i]));
  return best;
}
