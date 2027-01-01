/** Small pure helpers of the isometric editor: the pen, points on the page, and the shape at a point. */
import {SIZES, pipeOf, wallOf} from '../../data/tables';
import {armsAt} from '../../domain/iso/engine';
import {STEP, toScreen, type Plane, type Pt} from '../../domain/iso/project';
import type {Iso, Joint, Part, Run, V3} from '../../domain/iso/types';
import type {Grid} from './Stage';

/** What new pipe is drawn with. */
export type Pen = {size: string; sch: string; joint: Joint};
export const JOINT: Record<Joint, string> = {bw: 'Butt weld', sw: 'Socket weld', thd: 'Threaded'};
export const schedule = (s: string) => /^\d/.test(s) ? `Sch ${s}` : s;
export const penText = (p: Pen) => `${p.size}" · ${schedule(p.sch)} · ${JOINT[p.joint]}`;
/** Carries on with the last pipe drawn, or else the size picked in the app. */
export function firstPen(iso: Iso, size: string, sch: string): Pen { const r = iso.runs.at(-1), s = SIZES.includes(r?.size ?? size) ? r?.size ?? size : '2'; return {size: s, sch: fitSch(s, r?.sch ?? sch), joint: r?.joint ?? 'bw'}; }
/** A schedule that is listed for the size. */
export const fitSch = (size: string, sch: string) => pipeOf(size).walls.some(w => w.sch.includes(sch)) ? sch : wallOf(size, sch).sch[0];

export const same = (a: V3, b: V3) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
export const less = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const nodeAt = (iso: Iso, at: V3) => iso.nodes.find(n => same(n.at, at));
/** The grid point under a place on the page, at a given height. A page is flat, so the height has to be known. */
export function onLevel([x, y]: Pt, z: number): V3 { const sum = x / (Math.sqrt(3) / 2 * STEP), diff = 2 * (y / STEP + z); return [Math.round((sum + diff) / 2) + 0, Math.round((sum - diff) / 2) + 0, z]; }
/** The grid point on a run nearest to `t`, never one of its ends. Null when the run is one square long. */
export function onRun(iso: Iso, r: Run, t: number): V3 | null {
  const a = iso.nodes.find(n => n.id === r.a)!.at, b = iso.nodes.find(n => n.id === r.b)!.at, d = less(b, a), n = d.map(Math.abs).reduce((x, y) => { while (y) [x, y] = [y, x % y]; return x; }, 0); if (n < 2) return null;
  const i = Math.min(n - 1, Math.max(1, Math.round(t * n))); return [a[0] + d[0] / n * i, a[1] + d[1] / n * i, a[2] + d[2] / n * i];
}
/** Where drawing carries on from: the far end of the last run, if nothing better is known. */
export const lastPoint = (iso: Iso): V3 => { const r = iso.runs.at(-1); return (iso.nodes.find(n => n.id === r?.b) ?? iso.nodes.at(-1))?.at ?? [0, 0, 0]; };
export const middle = (iso: Iso, r: Run): V3 => { const a = iso.nodes.find(n => n.id === r.a)!.at, b = iso.nodes.find(n => n.id === r.b)!.at; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; };

export type Shape = 'loose' | 'end' | 'straight' | 'bend' | 'branch';
export function shapeAt(iso: Iso, id: string): Shape { const [a, b, c] = armsAt(iso, id); if (!a) return 'loose'; if (!b) return 'end'; if (c) return 'branch'; const u = a.dir, v = b.dir, dot = u[0] * v[0] + u[1] * v[1] + u[2] * v[2]; return dot < 0 && dot * dot === (u[0] ** 2 + u[1] ** 2 + u[2] ** 2) * (v[0] ** 2 + v[1] ** 2 + v[2] ** 2) ? 'straight' : 'bend'; }
export const hasFlow = (p: Part) => p.kind === 'valve';
/** The arrow on a valve follows the way the pipe beside it was drawn. Turning those runs round turns the arrow. Nothing measured changes. */
export const reverseFlow = (iso: Iso, node: string): Iso => ({...iso, runs: iso.runs.map(r => r.a === node || r.b === node ? {...r, a: r.b, b: r.a} : r)});

const X = toScreen([1, 0, 0]), Y = toScreen([0, 1, 0]), Z = toScreen([0, 0, 1]);
export const ISO_GRID: Grid = [{at: [0, 0], a: X, b: Y}, {at: [0, 0], a: Y, b: X}, {at: [0, 0], a: Z, b: X}];
export const SQUARE_GRID: Grid = [{at: [0, 0], a: [STEP, 0], b: [0, STEP]}, {at: [0, 0], a: [0, STEP], b: [STEP, 0]}];
export const PLANES: Plane[] = ['flat', 'north-up', 'east-up'];
