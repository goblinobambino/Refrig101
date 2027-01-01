/**
 * Turns a pipe drawing into drawing primitives. One set of symbols and one label placer serve the isometric AND the plan, front
 * and side views, so they can never disagree. Nothing here works out a length: a length is printed as typed, or "?" when missing.
 *
 * SYMBOLS (single line): shop butt weld = solid dot, field weld = X, socket weld = cup open to the pipe, threaded = short tick.
 */
import {calc} from '../engine';
import type {Ink, Iso, Joint, Node, Part, Prim, Run, Scene, Sketch, V3, ValveType, Worked} from './types';
import {depth as isoDepth, STEP, toScreen, toSegment, type Pt} from './project';

export type Hide = 'dims' | 'marks' | 'sizes' | 'tags' | 'notes' | 'north';
export type Area = {x: number; y: number; w: number; h: number};
export type RenderOpts = {
  /** ids of points, pipe or notes to highlight. Never changes `box` */ selected?: string | string[];
  /** highlight everything in worked.problems */ problems?: boolean;
  /** small ring at every point, for editing */ handles?: boolean;
  /** isometric grid behind the drawing, over the drawing or over the area given */ grid?: boolean | Area;
  hide?: Hide[]; /** text height in screen units */ text?: number;
};
export const TEXT = 13;
const PIPE = 3.4, SYM = 1.9, FINE = 1.1;

// ---------- text size, from the published Helvetica widths (per 1000), so boxes are right in SVG, PNG and PDF alike ----------
const W = '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584'.split(' ').map(Number);
const WB = '278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584'.split(' ').map(Number);
const EXTRA: Record<string, number> = {'°': 400, '×': 584, '½': 834, '¼': 834, '¾': 834, 'Ø': 778, 'ø': 611, '–': 556, '—': 1000, '’': 222, '‘': 222, '“': 333, '”': 333, '•': 350, '±': 584, '…': 1000, '·': 278};
export function textWidth(s: string, size: number, bold = false): number {
  let n = 0;
  for (const ch of s) { const c = ch.charCodeAt(0); n += c >= 32 && c < 127 ? (bold ? WB : W)[c - 32] : EXTRA[ch] ?? (c < 0x250 ? textWidth(ch.normalize('NFD')[0], 1000, bold) * (c < 0xc0 ? 0 : 1) || 600 : 1000); }
  return n * size / 1000;
}

// ---------- small geometry ----------
const add = (p: Pt, q: Pt, k = 1): Pt => [p[0] + q[0] * k, p[1] + q[1] * k];
const sub = (p: Pt, q: Pt): Pt => [p[0] - q[0], p[1] - q[1]];
const len = (p: Pt) => Math.hypot(p[0], p[1]);
const unit = (p: Pt): Pt => { const l = len(p) || 1; return [p[0] / l, p[1] / l]; };
const cross = (p: Pt, q: Pt) => p[0] * q[1] - p[1] * q[0];
const dot = (p: Pt, q: Pt) => p[0] * q[0] + p[1] * q[1];
const mix = (p: Pt, q: Pt, t: number): Pt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
const straight = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] < -0.999 * Math.hypot(...a) * Math.hypot(...b);
const v3 = (a: V3, b: V3): V3 => [b[0] - a[0], b[1] - a[1], b[2] - a[2]];

/** A turned rectangle: the space a label takes up. */
export type Box = {c: Pt; hw: number; hh: number; /** degrees */ angle: number};
const corners = (b: Box): Pt[] => { const r = b.angle * Math.PI / 180, x: Pt = [Math.cos(r) * b.hw, Math.sin(r) * b.hw], y: Pt = [-Math.sin(r) * b.hh, Math.cos(r) * b.hh]; return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [b.c[0] + x[0] * i + y[0] * j, b.c[1] + x[1] * i + y[1] * j]); };
export function boxesTouch(a: Box, b: Box): boolean {
  if (len(sub(a.c, b.c)) > Math.hypot(a.hw, a.hh) + Math.hypot(b.hw, b.hh)) return false;
  const A = corners(a), B = corners(b);
  for (const g of [a.angle, a.angle + 90, b.angle, b.angle + 90]) {
    const n: Pt = [Math.cos(g * Math.PI / 180), Math.sin(g * Math.PI / 180)], p = A.map(q => dot(q, n)), q = B.map(r => dot(r, n));
    if (Math.max(...p) <= Math.min(...q) || Math.max(...q) <= Math.min(...p)) return false;
  }
  return true;
}
/** Does a line piece of half width r come into a label's space? */
export function lineTouches(box: Box, a: Pt, b: Pt, r = 0): boolean {
  const g = -box.angle * Math.PI / 180, c = Math.cos(g), s = Math.sin(g), loc = (p: Pt): Pt => { const d = sub(p, box.c); return [d[0] * c - d[1] * s, d[0] * s + d[1] * c]; };
  const p = loc(a), q = loc(b), d = sub(q, p), h = [box.hw + r, box.hh + r]; let t0 = 0, t1 = 1;
  for (const i of [0, 1]) {
    if (Math.abs(d[i]) < 1e-9) { if (Math.abs(p[i]) >= h[i]) return false; continue; }
    let u = (-h[i] - p[i]) / d[i], v = (h[i] - p[i]) / d[i]; if (u > v) [u, v] = [v, u];
    t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 >= t1) return false;
  }
  return true;
}
type TextPrim = Extract<Prim, {t: 'text'}>;
/** The space a text primitive takes up. `at` is on the baseline. */
export function textBox(p: TextPrim): Box {
  const w = textWidth(p.s, p.size, p.bold), r = (p.angle ?? 0) * Math.PI / 180, x = p.anchor === 'middle' ? 0 : p.anchor === 'end' ? -w / 2 : w / 2, y = -p.size * 0.26;
  return {c: [p.at[0] + x * Math.cos(r) - y * Math.sin(r), p.at[1] + x * Math.sin(r) + y * Math.cos(r)], hw: w / 2, hh: p.size * 0.48, angle: p.angle ?? 0};
}
/** Centred text. Capitals and figures sit in the middle of the point given. */
function label(c: Pt, s: string, size: number, angle = 0, o: Partial<TextPrim> = {}): TextPrim {
  const r = angle * Math.PI / 180, y = size * 0.36;
  return {t: 'text', at: [c[0] - y * Math.sin(r), c[1] + y * Math.cos(r)], s, size, ink: 'text', anchor: 'middle', angle, halo: true, ...o};
}
/** Reading direction along a line, never upside down. Upright text reads from the right-hand side, as on any shop drawing. */
export function readAngle(d: Pt): number { let g = Math.atan2(d[1], d[0]) * 180 / Math.PI; while (g >= 89.9) g -= 180; while (g < -90.1) g += 180; return Math.abs(g) < 1e-6 ? 0 : g; }

const sizeOf = (s: string) => calc.parseLen(s) ?? 0;
/** 4 reads 4", 1200 mm stays as typed. */
export const inchMark = (s: string) => { const t = s.trim(); return /[\d½¼¾⅛⅜⅝⅞]$/.test(t) ? t + '"' : t; };

// ---------- label placement ----------
type Solid = {a: Pt; b: Pt; r: number; owner?: string};
type Dim = {id: string; a: Pt; b: Pt; text: string; /** how close the extension lines come to the points, 9 if not given. 0 runs them under the symbol to its middle */ from?: [number, number]};
type Put = {d: Dim; off: Pt; prims: Prim[]; soft: Solid[]; box: Box};
/** Remembers what is already on the sheet and finds free space for the next label. */
export class Placer {
  solid: Solid[] = []; soft: Solid[] = []; boxes: Box[] = [];
  addPrims(ps: Prim[], soft = false) {
    const to = soft ? this.soft : this.solid;
    for (const p of ps) {
      if (p.t === 'line') to.push({a: p.a, b: p.b, r: p.w / 2, owner: p.id});
      else if (p.t === 'circle') to.push({a: p.c, b: p.c, r: p.r, owner: p.id});
      else if (p.t === 'poly') { const q = p.close ? [...p.pts, p.pts[0]] : p.pts; for (let i = 1; i < q.length; i++) to.push({a: q[i - 1], b: q[i], r: (p.w ?? 1) / 2, owner: p.id}); }
      else this.boxes.push(textBox(p));
    }
  }
  /** 0 when the space is free. Gives up early once it costs more than `limit`. Steel and other words cost far more than thin lines. */
  cost(b: Box, gap = 2.5, limit = Infinity): number {
    const g = {...b, hw: b.hw + gap, hh: b.hh + gap}, R = Math.hypot(g.hw, g.hh), [x, y] = b.c; let n = 0;
    const clear = (s: Solid) => { const m = R + s.r + 1; return s.a[0] > x + m && s.b[0] > x + m || s.a[0] < x - m && s.b[0] < x - m || s.a[1] > y + m && s.b[1] > y + m || s.a[1] < y - m && s.b[1] < y - m; }; // plainly nowhere near
    for (const s of this.solid) if (!clear(s) && lineTouches(g, s.a, s.b, s.r)) { n += 1000; if (n >= limit) return n; }
    for (const o of this.boxes) if (boxesTouch(g, o)) { n += 1000; if (n >= limit) return n; }
    for (const s of this.soft) if (!clear(s) && lineTouches(b, s.a, s.b, s.r + 1)) n += 200;
    return n;
  }
  /** What it costs to draw a thin line here. */
  lineCost(a: Pt, b: Pt, own?: string[], limit = Infinity): number {
    let n = 0; const d = unit(sub(b, a)), L = len(sub(b, a)), x0 = Math.min(a[0], b[0]) - 8, x1 = Math.max(a[0], b[0]) + 8, y0 = Math.min(a[1], b[1]) - 8, y1 = Math.max(a[1], b[1]) + 8;
    const clear = (s: Solid) => s.a[0] + s.r < x0 && s.b[0] + s.r < x0 || s.a[0] - s.r > x1 && s.b[0] - s.r > x1 || s.a[1] + s.r < y0 && s.b[1] + s.r < y0 || s.a[1] - s.r > y1 && s.b[1] - s.r > y1;
    for (const o of this.boxes) if (Math.abs(o.c[0] - (x0 + x1) / 2) < (x1 - x0) / 2 + o.hw + o.hh && Math.abs(o.c[1] - (y0 + y1) / 2) < (y1 - y0) / 2 + o.hw + o.hh && lineTouches(o, a, b, 2.5)) { n += 400; if (n >= limit) return n; }
    for (const s of this.solid) {
      if (n >= limit) return n;
      if (own && s.owner && own.includes(s.owner) || clear(s)) continue;
      const e = sub(s.b, s.a), el = len(e);
      if (!el) { if (toSegment(s.a, a, b).far < s.r + 1) n += 40; continue; }
      if (Math.abs(cross(d, e)) / el < 0.1) { const p = dot(sub(s.a, a), d), q = dot(sub(s.b, a), d); if (Math.abs(cross(d, sub(s.a, a))) < s.r + 5 && Math.min(Math.max(p, q), L) - Math.max(Math.min(p, q), 0) > 1) n += 300; }
      else if (meet(a, b, s.a, s.b)) n += 60;
    }
    for (const s of this.soft) {
      if (n >= limit) return n;
      if (clear(s)) continue;
      const e = sub(s.b, s.a), el = len(e); if (!el) continue;
      if (Math.abs(cross(d, e)) / el < 0.05) { const p = dot(sub(s.a, a), d), q = dot(sub(s.b, a), d); if (Math.abs(cross(d, sub(s.a, a))) < 6 && Math.min(Math.max(p, q), L) - Math.max(Math.min(p, q), 0) > 1) n += 120; }
      else if (meet(a, b, s.a, s.b)) n += 8;
    }
    return n;
  }
}
function meet(a: Pt, b: Pt, c: Pt, d: Pt): {t: number; u: number} | null {
  const r = sub(b, a), s = sub(d, c), k = cross(r, s); if (Math.abs(k) < 1e-6 * len(r) * len(s) || !k) return null;
  const q = sub(c, a), t = cross(q, s) / k, u = cross(q, r) / k, e = 1e-6;
  return t >= -e && t <= 1 + e && u >= -e && u <= 1 + e ? {t, u} : null;
}

// ---------- the view ----------
/** How 3D becomes flat. `pos` gives positions in grid-step units (true inches scaled, when a view is to scale). */
export type View = {flat: boolean; pos(n: Node): V3; to(v: V3): Pt; depth(v: V3): number; /** which way north points on the sheet, or null */ north: Pt | null; /** where a note goes, when points have been moved to true positions */ note?(at: V3): V3};
type Leg = {run: Run; u: Pt; d3: V3; len: number; /** the run stops here, so flow as drawn arrives */ arrives: boolean};
type Spot = {n: Node; /** every pipe here with its true direction, those seen end on included */ arms: {run: Run; d3: V3}[]; p: Pt; z: number; legs: Leg[]; through: number; k: number; stack: Spot[] | null; front: boolean; hidden: boolean; trim: number};
const AX: V3[] = [[0, 0, 1], [1, 0, 0], [0, 1, 0]];

const fam = (v: ValveType) => v === 'angle' || v === 'relief';
const H = 13, HW = 8.5; // half length and half width of a valve body
function reach(p: Part, legs: number): number {
  switch (p.kind) {
    case 'auto': return legs < 2 ? 0 : 15;
    case 'outlet': return 20;
    case 'open': return 4;
    case 'cap': return 14;
    case 'joint': return 13;
    case 'union': return 17;
    case 'reducer': return 20;
    case 'flange': return 14;
    case 'valve': return p.ends === 'flanged' ? 27 : 20;
    case 'equipment': return 6;
  }
}

/** Everything that is steel or a symbol, then labels around it. */
export function draft(iso: Iso, worked: Worked | null, view: View, o: RenderOpts = {}): Scene {
  const size = o.text ?? TEXT, off = (h: Hide) => o.hide?.includes(h), chosen = new Set(typeof o.selected === 'string' ? [o.selected] : o.selected ?? []);
  const spots = new Map<string, Spot>();
  for (const n of iso.nodes) { const v = view.pos(n); spots.set(n.id, {n, arms: [], p: view.to(v), z: view.depth(v), legs: [], through: 0, k: 1, stack: null, front: false, hidden: false, trim: 0}); }
  type Way = {run: Run; A: Spot; B: Spot; a: Pt; b: Pt; L: number; end: boolean; gaps: [number, number][]; dashed: {t0: number; t1: number; side: Pt}[]};
  const ways: Way[] = [];
  for (const run of iso.runs) {
    const A = spots.get(run.a), B = spots.get(run.b); if (!A || !B || A === B) continue;
    const g = v3(A.n.at, B.n.at), full = v3(view.pos(A.n), view.pos(B.n)), G = Math.hypot(...g) || 1, along = (full[0] * g[0] + full[1] * g[1] + full[2] * g[2]) / G;
    // Past an eccentric reducer the centreline steps over. In a view to scale the small pipe starts at the step, so it is drawn straight and not leaning.
    const step = full.map((x, i) => x - g[i] / G * along) as V3, steps = Math.hypot(...step) > 1e-6 && G > 0, zero = view.to([0, 0, 0]), by = sub(view.to(step), zero), small = (s: Spot) => s.n.part.kind === 'reducer' && s.n.part.shape === 'ecc' && iso.runs.some(r => r !== run && (r.a === s.n.id || r.b === s.n.id) && sizeOf(r.size) > sizeOf(run.size));
    const atA = steps && small(A), atB = steps && !atA && small(B), a = atA ? add(A.p, by) : A.p, b = atB ? sub(B.p, by) : B.p, d3 = atA || atB ? v3(step, full) : full, d = sub(b, a), L = len(d), end = L < 0.05 * STEP;
    if (end && Math.hypot(...d3) < 1e-9) continue;
    ways.push({run, A, B, a, b, L, end, gaps: [], dashed: []}); A.arms.push({run, d3}); B.arms.push({run, d3: v3(d3, [0, 0, 0])});
    if (end) { A.through++; B.through++; continue; }
    A.legs.push({run, u: unit(d), d3, len: L, arrives: false}); B.legs.push({run, u: unit([-d[0], -d[1]]), d3: v3(d3, [0, 0, 0]), len: L, arrives: true});
  }
  /** two fittings welded straight together, with no pipe between */
  const direct = (r: Run) => !!worked?.direct?.has(r.id);
  const all = [...spots.values()], flatWays = ways.filter(w => !w.end);
  // Pipe seen end on: every point along it lands on one spot.
  for (const w of ways) if (w.end) { const s = [...new Set([...(w.A.stack ?? [w.A]), ...(w.B.stack ?? [w.B])])]; for (const x of s) x.stack = s; }
  for (const s of all) { if (s.stack) s.front = s.z >= Math.max(...s.stack.map(x => x.z)) - 1e-9; }
  const RING = 8;
  /** the two runs an outlet is welded to: one pipe going straight through */
  const header = (s: Spot): Run[] => { for (const [i, a] of s.arms.entries()) for (const b of s.arms.slice(i + 1)) if (straight(a.d3, b.d3)) return [a.run, b.run]; return []; };
  /** an outlet whose branch goes straight away behind the header: nothing breaks the header */
  const behind = (s: Spot) => s.n.part.kind === 'outlet' && !!s.stack && s.front && header(s).every(r => s.legs.some(l => l.run === r)) && s.legs.length > 1;
  for (const s of all) {
    const need = Math.max(reach(s.n.part, s.legs.length + s.through), s.stack ? 16 : 0);
    if (need && s.legs.length) s.k = Math.max(0.3, Math.min(1, 0.46 * Math.min(...s.legs.map(l => l.len)) / need));
  }
  for (const s of all) if (s.stack) s.k = Math.min(...s.stack.map(x => x.k));
  for (const s of all) { const p = s.n.part, L2 = s.legs.length;
    s.trim = behind(s) ? 0 : s.stack ? (s.front ? RING : RING + 4) * s.k : p.kind === 'valve' ? H * s.k : p.kind === 'reducer' ? 12 * s.k : p.kind === 'cap' ? 8 * s.k
      : p.kind === 'auto' && L2 === 2 && s.legs.every(l => l.run.joint === 'bw') && dot(s.legs[0].u, s.legs[1].u) > -0.999 ? 12 * s.k : 0; }
  const radius = (s: Spot) => s.stack ? RING * s.k + 3 : s.n.part.kind === 'valve' ? 12 * s.k : s.n.part.kind === 'auto' && s.legs.length < 2 ? 0 : 9 * s.k;

  // ---- what passes in front of what
  const depthAt = (w: Way, t: number) => w.A.z + (w.B.z - w.A.z) * t, ends = (w: Way, s: Spot) => w.A === s || w.B === s || !!s.stack?.some(x => x === w.A || x === w.B);
  for (let i = 0; i < flatWays.length; i++) for (let j = i + 1; j < flatWays.length; j++) {
    const a = flatWays[i], b = flatWays[j], ua = unit(sub(a.b, a.a)), ub = unit(sub(b.b, b.a));
    if (Math.abs(cross(ua, ub)) < 0.02) { // the same line on the sheet: the one behind is moved a hair to the side and dashed
      if (!view.flat || Math.abs(cross(ua, sub(b.a, a.a))) > 1.5) continue;
      const pos = (w: Way, p: Pt) => dot(sub(p, w.a), unit(sub(w.b, w.a))) / w.L, q0 = pos(a, b.a), q1 = pos(a, b.b), lo = Math.max(0, Math.min(q0, q1)), hi = Math.min(1, Math.max(q0, q1));
      if ((hi - lo) * a.L < 3) continue;
      const za = depthAt(a, (lo + hi) / 2), m = mix(a.a, a.b, (lo + hi) / 2), zb = depthAt(b, pos(b, m)); if (Math.abs(za - zb) < 0.01) continue;
      const rear = za < zb ? a : b, e = [pos(rear, mix(a.a, a.b, lo)), pos(rear, mix(a.a, a.b, hi))].sort((x, y) => x - y);
      rear.gaps.push([e[0], e[1]]); rear.dashed.push({t0: e[0], t1: e[1], side: Math.abs(ua[0]) > 0.7 ? [0, 6] : [6, 0]});
      continue;
    }
    if (ends(a, b.A) || ends(a, b.B)) continue;
    const x = meet(a.a, a.b, b.a, b.b); if (!x) continue;
    const za = depthAt(a, x.t), zb = depthAt(b, x.u); if (Math.abs(za - zb) < 0.01) continue;
    const half = 7 / Math.max(0.5, Math.abs(cross(ua, ub)));
    if (za < zb) a.gaps.push([x.t - half / a.L, x.t + half / a.L]); else b.gaps.push([x.u - half / b.L, x.u + half / b.L]);
  }
  const over: {w: Way; t: number}[] = [];
  for (const s of all) for (const w of flatWays) {
    if (ends(w, s)) continue;
    const h = toSegment(s.p, w.a, w.b), R = radius(s), z = depthAt(w, h.t);
    if (view.flat && z > s.z + 0.01 && h.far < 3) { s.hidden = true; continue; }
    if (!R || h.far >= R) continue;
    if (z < s.z - 0.01) { const half = Math.sqrt(R * R - h.far * h.far) + 3; w.gaps.push([h.t - half / w.L, h.t + half / w.L]); }
    else if (z > s.z + 0.01) over.push({w, t: h.t});
  }
  if (view.flat) for (const s of all) for (const q of all) if (s !== q && !s.stack?.includes(q) && len(sub(s.p, q.p)) < 3 && q.z > s.z + 0.01) s.hidden = true;

  // ---- skew planes, pipe, symbols
  const under: Prim[] = [], skew: Prim[] = [], steel: Prim[] = [], sym: Prim[] = [], labels: Prim[] = [];
  const line = (to: Prim[], a: Pt, b: Pt, w: number, ink: Ink, id?: string, dash?: number[]) => { to.push({t: 'line', a, b, ink, w, ...(dash ? {dash} : {}), ...(id ? {id} : {})}); };
  for (const w of flatWays) if (!view.flat) skewPlane(w.A, w.B, w.run.id);
  function skewPlane(A: Spot, B: Spot, id: string) {
    const a = view.pos(A.n), b = view.pos(B.n), d = v3(a, b), on = d.map(x => Math.abs(x) > 1e-6), n = on.filter(Boolean).length; if (n < 2) return;
    const tri = (p: V3, q: V3, cs: V3[], hatch: V3) => {
      const score = (c: V3) => flatWays.reduce((s, w) => { for (const e of [p, q]) { const m = mix(view.to(c), view.to(e), 0.5); if (toSegment(m, w.a, w.b).far < 3) s++; } return s; }, 0);
      const c = cs.length > 1 && score(cs[1]) < score(cs[0]) ? cs[1] : cs[0], P = view.to(p), Q = view.to(q), K = view.to(c);
      line(skew, P, K, FINE, 'thin', id); line(skew, K, Q, FINE, 'thin', id);
      // Hatch lines run along one leg of the corner, from the other leg to the pipe.
      const along = unit(sub(view.to(hatch), view.to([0, 0, 0]))), first = Math.abs(cross(unit(sub(P, K)), along)) < 0.05, [s, e] = first ? [Q, P] : [P, Q], L = len(sub(s, K)), N = Math.max(2, Math.round(L / 9));
      for (let i = 1; i < N; i++) line(skew, mix(K, s, i / N), mix(e, s, i / N), 0.7, 'thin', id);
    };
    if (n === 2 && !on[2]) tri(a, b, [[b[0], a[1], a[2]], [a[0], b[1], a[2]]], [1, 0, 0]);
    else if (n === 2) tri(a, b, [[b[0], b[1], a[2]], [a[0], a[1], b[2]]], [0, 0, 1]);
    else { const low: V3 = d[2] > 0 ? [b[0], b[1], a[2]] : [a[0], a[1], b[2]], from = d[2] > 0 ? a : b; tri(a, b, [low], [0, 0, 1]); tri(from, low, [[low[0], from[1], low[2]], [from[0], low[1], low[2]]], [1, 0, 0]); }
  }
  for (const w of flatWays) {
    const id = w.run.id, P = (t: number) => mix(w.a, w.b, t), t0 = w.A.trim / w.L, t1 = 1 - w.B.trim / w.L, d = unit(sub(w.b, w.a));
    if (w.run.broken) {
      const free = [0.5, 0.42, 0.58, 0.34, 0.66].find(t => !w.gaps.some(g => t > g[0] - 8 / w.L && t < g[1] + 8 / w.L)) ?? 0.5, c = P(free), v = crossAxis(w.A.legs.find(l => l.run === w.run)!);
      w.gaps.push([free - 3.5 / w.L, free + 3.5 / w.L]);
      for (const s of [-3.5, 3.5]) line(steel, add(add(c, d, s - 2.5), v, 8), add(add(c, d, s + 2.5), v, -8), 1.6, 'pipe', id);
    }
    let from = t0; const gaps = w.gaps.filter(g => g[1] > t0 && g[0] < t1).sort((a, b) => a[0] - b[0]);
    for (const g of gaps) { if ((g[0] - from) * w.L > 1) line(steel, P(from), P(g[0]), PIPE, 'pipe', id); from = Math.max(from, g[1]); }
    if ((t1 - from) * w.L > 0.5) line(steel, P(from), P(t1), PIPE, 'pipe', id);
    if (direct(w.run)) { const c = P((t0 + t1) / 2), v = crossAxis(w.A.legs.find(l => l.run === w.run)!), q = (a: number, b: number) => add(add(c, d, a), v, b); if (w.run.weld === 'field') { line(sym, q(-4.6, -5.2), q(4.6, 5.2), 2, 'pipe', id); line(sym, q(-4.6, 5.2), q(4.6, -5.2), 2, 'pipe', id); } else sym.push({t: 'circle', c, r: 4.3, fill: 'pipe', id}); }
    for (const h of w.dashed) line(steel, add(P(Math.max(h.t0, t0)), h.side), add(P(Math.min(h.t1, t1)), h.side), 1.7, 'pipe', id, [7, 4]);
  }

  /** Which way "across" a pipe is drawn: along another axis of the sheet, so symbols lie in the isometric plane. Upright first. */
  function crossAxis(l: {u: Pt; d3: V3}): Pt {
    const upright = Math.abs(l.d3[2]) > 0.9 * Math.hypot(...l.d3), zero = view.to([0, 0, 0]);
    for (const min of [0.6, 0.3]) for (const a of upright ? AX.slice(1) : AX) { const s = sub(view.to(a), zero); if (len(s) > STEP / 2 && Math.abs(cross(l.u, unit(s))) > min) return unit(s); }
    return [-l.u[1], l.u[0]];
  }
  /** true when a valve stem, which stands up on level pipe, points straight at the viewer or away */
  const stemEndOn = (l: {d3: V3}) => { const a = Math.abs(l.d3[2]) > 0.9 * Math.hypot(...l.d3) ? AX[1] : AX[0]; return len(sub(view.to(a), view.to([0, 0, 0]))) < STEP / 2; };

  for (const s of [...all].sort((a, b) => a.z - b.z)) if (!s.hidden) symbol(s);
  for (const {w, t} of over) { // pipe passing in front of a symbol
    const d = unit(sub(w.b, w.a)), c = mix(w.a, w.b, t), q: Pt = [-d[1], d[0]], a = add(c, d, -Math.min(12, t * w.L)), b = add(c, d, Math.min(12, (1 - t) * w.L));
    sym.push({t: 'poly', pts: [add(a, q, 5), add(b, q, 5), add(b, q, -5), add(a, q, -5)], close: true, fill: 'paper', id: w.run.id}); line(sym, a, b, PIPE, 'pipe', w.run.id);
  }

  function symbol(s: Spot) {
    const {n, k, legs, p: c} = s, id = n.id, part = n.part;
    const fr = (u: Pt, v: Pt) => (a: number, b: number): Pt => [c[0] + (u[0] * a + v[0] * b) * k, c[1] + (u[1] * a + v[1] * b) * k];
    const ln = (a: Pt, b: Pt, w = SYM) => line(sym, a, b, w * Math.max(0.6, k), 'pipe', id);
    const poly = (pts: Pt[], fill?: Ink | 'paper', close = true) => { sym.push({t: 'poly', pts, close, ...(fill ? {fill} : {}), ink: 'pipe', w: SYM * Math.max(0.6, k), id}); };
    const ring = (p: Pt, r: number, fill: Ink | 'paper') => { sym.push({t: 'circle', c: p, r: r * k, fill, ink: 'pipe', w: SYM * Math.max(0.6, k), id}); };
    /** how the pipe is joined, `at` units out along the leg */
    const mark = (l: Leg, at: number, joint: Joint = l.run.joint) => {
      if (direct(l.run)) return; // fitting to fitting: its one weld is drawn half way
      const f = fr(l.u, crossAxis(l));
      if (joint === 'thd') ln(f(at, -6.5), f(at, 6.5), 2);
      else if (joint === 'sw') { poly([f(at + 5, -5.5), f(at, -5.5), f(at, 5.5), f(at + 5, 5.5)], undefined, false); if (l.run.weld === 'field') { ln(f(at + 7, -4.5), f(at + 15, 4.5), 1.7); ln(f(at + 7, 4.5), f(at + 15, -4.5), 1.7); } }
      else if (l.run.weld === 'field') { ln(f(at - 4.6, -5.2), f(at + 4.6, 5.2), 2); ln(f(at - 4.6, 5.2), f(at + 4.6, -5.2), 2); }
      else sym.push({t: 'circle', c: f(at, 0), r: 4.3 * k, fill: 'pipe', id});
    };
    const bar = (l: Leg, at: number, h = 9.5, w = 2.6) => { const f = fr(l.u, crossAxis(l)); ln(f(at, -h), f(at, h), w); };
    const edge = s.stack ? RING + 7 : 0;

    if (part.kind === 'equipment') {
      const l = legs[0]; if (l && legs.length === 1 && !s.stack) { const f = fr([-l.u[0], -l.u[1]], crossAxis(l)); poly([f(0, -15), f(26, -15), f(26, 15), f(0, 15)], 'paper'); bar(l, 1.5); mark(l, 9); }
      else poly([[-15, -15], [15, -15], [15, 15], [-15, 15]].map(([a, b]) => add(c, [a, b], k)), undefined);
    } else if (part.kind === 'open') {
      for (const l of legs) if (legs.length === 1 && !s.stack) { const f = fr(l.u, crossAxis(l)); poly([-9, -6, -3, 0, 3, 6, 9].map(b => f(3.2 * Math.sin(b * Math.PI / 9), b)), undefined, false); }
    } else if (part.kind === 'cap') {
      for (const l of legs.slice(0, 1)) { const f = fr(l.u, crossAxis(l));
        if (l.run.joint === 'bw') poly([f(8, -7), ...[-60, -30, 0, 30, 60].map(g => f(8 - 8 * Math.cos(g * Math.PI / 180), 7 * Math.sin(g * Math.PI / 180))), f(8, 7)], 'pipe'); else poly([f(0, -7), f(9, -7), f(9, 7), f(0, 7)], 'pipe');
        mark(l, l.run.joint === 'bw' ? 12 : 9.5); }
    } else if (part.kind === 'outlet') {
      const main = header(s);
      for (const l of legs) { if (main.includes(l.run)) continue; // the header is one pipe, so nothing is marked on it
        const f = fr(l.u, crossAxis(l)), b = s.stack ? RING + 2 : 1.7;
        if (part.style === 'olet') { poly([f(b, -8.5), f(b, 8.5), f(b + 9, 5), f(b + 9, -5)], 'paper'); mark(l, b + (l.run.joint === 'bw' ? 12.5 : 10.5)); } else mark(l, b + 4); }
      if (!main.length) for (const l of legs) mark(l, 9);
    } else if (part.kind === 'joint') {
      if (legs.every(l => l.run.joint === 'bw')) { if (legs.length) mark({...legs[0], run: {...legs[0].run, weld: legs.some(l => l.run.weld === 'field') ? 'field' : 'shop'}}, edge); } else for (const l of legs) mark(l, Math.max(edge, 5));
    } else if (part.kind === 'union') {
      for (const l of legs) { bar(l, 4, 6.5, 2); mark(l, Math.max(edge, 10)); } if (legs[0]) bar(legs[0], 0, 10, 2.6);
    } else if (part.kind === 'flange') {
      legs.forEach((l, i) => { bar(l, Math.max(edge, part.pair ? 2.4 : 0)); if (part.pair && legs.length === 1 && !s.stack) bar(l, -2.4); if (part.pair || i === 0) mark(l, Math.max(edge + 4, 10)); });
    } else if (part.kind === 'reducer') {
      for (const l of legs) mark(l, Math.max(edge, 16));
      const big = [...legs].sort((a, b) => sizeOf(b.run.size) - sizeOf(a.run.size))[0];
      if (big && !s.stack) { const f = fr(big.u, crossAxis(big)), level = Math.abs(big.d3[2]) < 0.5 * Math.hypot(...big.d3), side = !level || len(sub(view.to(AX[0]), view.to([0, 0, 0]))) > STEP / 2, flat = part.shape === 'ecc' && side ? (part.flat === 'bottom' ? -1 : 1) : 0;
        poly(flat ? [f(12, -9), f(12, 9), f(-12, flat > 0 ? 9 : 3.5), f(-12, flat > 0 ? -3.5 : -9)] : [f(12, -9), f(12, 9), f(-12, 4.5), f(-12, -4.5)], 'paper');
        if (!flat && part.shape === 'ecc') ln(f(12, 0), f(-12, 0), 0.9);
        ln(f(0, flat ? (flat > 0 ? -6.2 : -9) : -6.7), f(0, flat ? (flat > 0 ? 9 : 6.2) : 6.7), 0.9); } // the middle, where lengths are measured to
    } else if (part.kind === 'valve') valve(s, part.valve, part.ends);
    else if (legs.length + s.through > 1 && !(legs.length === 2 && !s.through && straight(legs[0].d3, legs[1].d3))) { // elbow, 45 or tee, from the shape
      if (s.trim && !s.stack) { const [a, b] = legs, pa = add(c, a.u, s.trim), pb = add(c, b.u, s.trim), pts: Pt[] = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(mix(mix(pa, c, t), mix(c, pb, t), t)); } sym.push({t: 'poly', pts, ink: 'pipe', w: PIPE, id}); }
      if (!s.trim) sym.push({t: 'circle', c, r: PIPE / 2, fill: 'pipe', id}); // squares off the corner
      for (const l of legs) mark(l, Math.max(edge, l.run.joint === 'bw' ? 13 : 9));
    }
    if (!legs.length && !s.through) ring(c, 3, 'paper');

    // Pipe end on: a dot means it comes at you, an empty ring means it goes away behind the fitting you are looking at.
    if (s.stack && s.front) {
      if (s.stack.some(x => x.n.part.kind === 'valve' || x.n.part.kind === 'flange')) ring(c, RING + 4, 'paper');
      if (part.kind === 'outlet' && part.style === 'olet' || s.stack.some(x => x.n.part.kind === 'outlet' && x.n.part.style === 'olet' && x.arms.some(a => !header(x).includes(a.run) && !x.legs.some(l => l.run === a.run)))) ring(c, RING + 4, 'paper');
      ring(c, RING, 'paper'); if (behind(s)) { const [l, m] = legs.filter(l => header(s).includes(l.run)); line(sym, add(c, l.u, RING + 5), add(c, m.u, RING + 5), PIPE, 'pipe', id); } else if (!legs.length) sym.push({t: 'circle', c, r: 2.8 * k, fill: 'pipe', id});
    }

    function valve(s: Spot, v: ValveType, endsAs: 'bw' | 'sw' | 'thd' | 'flanged') {
      for (const l of legs) if (endsAs === 'flanged') { bar(l, Math.max(edge, H)); bar(l, Math.max(edge, H) + 4.6); mark(l, Math.max(edge, H) + 11); } else mark(l, Math.max(edge, H) + (endsAs === 'bw' ? 3.5 : 2.5), endsAs);
      const into = legs.find(l => l.arrives) ?? legs[0]; if (!into || (s.stack && legs.length < 2 && !fam(v))) return;
      const out = legs.find(l => l !== into), bent = !!out && dot(into.u, out.u) > -0.9, back: Pt = [-into.u[0], -into.u[1]];
      if (fam(v) && (bent || !out) || bent) { // two triangles meeting at the point, one to each pipe
        const o: {u: Pt; v: Pt} = out ? {u: out.u, v: crossAxis(out)} : {u: crossAxis(into), v: into.u}, vi = out ? out.u : o.u, fi = fr(into.u, unit(vi)), fo = fr(o.u, into.u);
        poly([fi(H, -HW), fi(H, HW), fi(0, 0)], 'paper'); poly([fo(H, -HW), fo(H, HW), fo(0, 0)], 'paper');
        if (!out) { const f = fr(o.u, into.u); ln(f(H, 0), f(H + 11, 0), 1.6); poly([f(H + 14, 0), f(H + 8, -3.5), f(H + 8, 3.5)], 'pipe'); }
        const upright = [into, out].find(l => l && Math.abs(l.d3[2]) > 0.9 * Math.hypot(...l.d3)), st = v === 'relief' ? back : upright ? [-upright.u[0], -upright.u[1]] as Pt : back, al = Math.abs(cross(st, o.u)) > 0.3 ? o.u : into.u;
        top(fr(al, st), v, false); return;
      }
      const vv = crossAxis(into), f = fr(back, vv), endOn = stemEndOn(into); // +a runs downstream, +b is up
      if (v === 'butterfly') { ln(f(-5, -9), f(-5, 9), 2.2); ln(f(5, -9), f(5, 9), 2.2); line(sym, f(-H, 0), f(-5, 0), PIPE, 'pipe', id); line(sym, f(5, 0), f(H, 0), PIPE, 'pipe', id); ln(f(-5, 8), f(5, -8), 2); ring(f(0, 0), 2, 'pipe'); }
      else if (v === 'check') { poly([f(-H, -HW), f(H, -HW), f(H, HW), f(-H, HW)], 'paper'); ln(f(-H, HW), f(H, -HW), 2.4); const y = HW + 7; ln(f(-11, y), f(6, y), 1.7); poly([f(13, y), f(5, y - 3.8), f(5, y + 3.8)], 'pipe'); return; }
      else if (v === 'strainer') { poly([f(-H, -HW), f(-H, HW)], undefined, false); poly([f(H, -HW), f(H, HW)], undefined, false); line(sym, f(-H, 0), f(H, 0), PIPE, 'pipe', id); ln(f(-3, 0), f(10, -15), PIPE); ln(f(5.5, -18), f(14.5, -12), 2.4); for (const t of [0.35, 0.6, 0.85]) ln(f(-3 + 13 * t + 1.5, -15 * t - 4.5), f(-3 + 13 * t + 6, -15 * t - 0.5), 1); return; }
      else if (v === 'other') poly([f(-H, -HW), f(H, -HW), f(H, HW), f(-H, HW)], 'paper');
      else poly([f(-H, -HW), f(-H, HW), f(H, -HW), f(H, HW)], 'paper');
      top(f, v, endOn);
    }
    /** what sits on the valve. f(along, up) */
    function top(f: (a: number, b: number) => Pt, v: ValveType, endOn: boolean) {
      const wheel = (y: number) => { if (endOn) { sym.push({t: 'circle', c: f(0, 0), r: 6.5 * k, ink: 'pipe', w: 1.5, id}); return; } ln(f(0, 0), f(0, y), 1.6); ln(f(-7, y), f(7, y), 2.2); };
      if (v === 'gate') wheel(16);
      if (v === 'globe' || v === 'angle') { wheel(16); ring(f(0, 0), 3.4, 'pipe'); }
      if (v === 'ball') { ring(f(0, 0), 5, 'paper'); if (!endOn) ln(f(0, 5), f(0, 12), 1.6); ln(f(0, endOn ? 0 : 12), f(15, endOn ? 0 : 12), 2.4); }
      if (v === 'butterfly') { if (!endOn) { ln(f(0, 0), f(0, 14), 1.6); ln(f(0, 14), f(14, 14), 2.4); } }
      if (v === 'solenoid') { ln(f(0, 0), f(0, 10), 1.6); poly([f(-7, 10), f(7, 10), f(7, 24), f(-7, 24)], 'paper'); sym.push({...label(f(0, 17), 'S', 10.5 * k, 0, {bold: true, halo: false}), id}); }
      if (v === 'regulator') { ln(f(0, 0), f(0, 13), 1.6); poly([f(-9, 13), ...[150, 120, 90, 60, 30].map(g => f(9 * Math.cos(g * Math.PI / 180), 13 + 9 * Math.sin(g * Math.PI / 180))), f(9, 13)], 'paper'); }
      if (v === 'expansion') { ln(f(-11, -13), f(8, 12), 1.7); poly([f(12, 17), f(4.5, 12.5), f(10.5, 8)], 'pipe'); }
      if (v === 'relief') { poly([[0, 0], [0, 7], [-5, 9], [5, 12], [-5, 15], [5, 18], [0, 20], [0, 23]].map(([a, b]) => f(a, b)), undefined, false); ln(f(-6, 23), f(6, 23), 2.2); }
    }
  }

  // ---- labels, most important first
  const place = new Placer(); place.addPrims(steel); place.addPrims(sym); place.addPrims(skew, true);
  const middle: Pt = (() => { const xs = all.map(s => s.p[0]), ys = all.map(s => s.p[1]); return all.length ? [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2] : [0, 0]; })();
  const lengthOf = (r: Run) => { const c = worked?.direct?.get(r.id); return c ? (c.centre === null ? '?' : Math.abs(c.centre) < 12 ? calc.fmtFrac(c.centre, 16) : calc.fmtFtIn(c.centre, 16)) : r.length.trim() ? inchMark(r.length) : '?'; };
  const covered = (w: Way) => w.dashed.some(h => h.t1 - h.t0 > 0.95);
  const sideOf = new Map<string, Pt>();
  if (!off('dims')) for (const d of dimensions(flatWays.filter(w => !covered(w) && (!view.flat || Math.abs(view.depth(w.A.n.at) - view.depth(w.B.n.at)) < 0.01)).map(w => ({id: w.run.id, a: w.a, b: w.b, text: lengthOf(w.run), from: [w.A, w.B].map(s => ['reducer', 'union'].includes(s.n.part.kind) && !s.stack ? 0 : 9) as [number, number]})), place, {size, iso: !view.flat, middle})) { labels.push(...d.prims); sideOf.set(d.d.id, d.off); }
  /** tries spots in growing circles round `at`; draws a pointer when the label ends up away from it */
  const near = (lines: string[], targets: Pt[], from: number, id: string, b: {own?: string[]; stop?: number; balloon?: boolean; bold?: boolean; always?: boolean; here?: boolean} = {}) => {
    const w = Math.max(...lines.map(s => textWidth(s, size, b.bold))), r = b.balloon ? Math.max(size * 0.8, w / 2 + 3.5) : 0, hw = b.balloon ? r : w / 2, hh = b.balloon ? r : lines.length * size * 1.25 / 2;
    let best: {c: Pt; at: Pt; tip: Pt; n: number} | null = null;
    for (const at of targets) for (const gap of b.here ? [0, 8, 16, 28, 44, 64, 90, 120, 160] : [from, from + 8, from + 18, from + 32, from + 50, from + 74, from + 104, from + 150]) for (let g = 0; g < 360; g += 22.5) {
      if (!gap && g) break;
      const q = (g + 292.5) * Math.PI / 180, cx = Math.cos(q), sy = Math.sin(q), c: Pt = gap ? [at[0] + cx * gap + (b.balloon ? cx * r : Math.abs(cx) > 0.3 ? Math.sign(cx) * hw : cx * hw), at[1] + sy * (gap + hh)] : at;
      const tip: Pt = b.balloon ? add(c, unit(sub(at, c)), r) : [Math.max(c[0] - hw, Math.min(c[0] + hw, at[0])), Math.max(c[1] - hh, Math.min(c[1] + hh, at[1]))];
      let n = gap * 1.2 + (targets.indexOf(at)) * 4 - 6 * dot(unit(sub(c, at)), unit(sub(at, middle)));
      if (best && n >= best.n) continue;
      n += place.cost({c, hw, hh, angle: 0}, 2.5, best ? best.n - n : Infinity);
      if (best && n >= best.n) continue;
      if (b.always || gap > from + 10) n += place.lineCost(at, tip, b.own ?? [id], best ? (best.n - n) / 1.5 : Infinity) * 1.5;
      if (!best || n < best.n) best = {c, at, tip, n};
    }
    if (!best) return; const {c, at, tip} = best, out: Prim[] = [];
    if ((b.always || len(sub(tip, at)) > from + 9) && len(sub(tip, at)) > 4) out.push({t: 'line', a: tip, b: add(at, unit(sub(tip, at)), b.stop ?? 0), ink: 'dim', w: FINE, id});
    place.addPrims(out, true); labels.push(...out);
    if (b.balloon) { labels.push({t: 'circle', c, r, ink: 'dim', w: 1.3, fill: 'paper', id}); place.boxes.push({c, hw: r, hh: r, angle: 0}); }
    lines.forEach((s, i) => { const p: TextPrim = {...label([c[0], c[1] + (i - (lines.length - 1) / 2) * size * 1.25], s, size, 0, {bold: b.bold, halo: !b.balloon}), id}; labels.push(p); if (!b.balloon) place.boxes.push(textBox(p)); });
  };
  /** places along a pipe where it can really be seen. Empty when it is hidden in this view */
  const seen = (w: Way, ts: number[]): Pt[] => {
    if (w.end) return w.A.stack?.find(s => s.front)?.hidden ? [] : [w.a];
    const open = (t: number) => t > w.A.trim / w.L && t < 1 - w.B.trim / w.L && !w.gaps.some(g => t > g[0] - 2 / w.L && t < g[1] + 2 / w.L), ok = ts.filter(open); if (!ok.length) ok.push(...Array.from({length: 19}, (_, i) => (i + 1) / 20).filter(open));
    return ok.length ? ok.map(t => mix(w.a, w.b, t)) : w.dashed.map(h => add(mix(w.a, w.b, (h.t0 + h.t1) / 2), h.side));
  };
  if (!off('marks') && worked) for (const p of worked.pieces) { const mine = new Set(p.runs ?? [p.run]), w = ways.filter(x => mine.has(x.run.id)).sort((a, b) => b.L - a.L).find(x => seen(x, [0.5]).length); if (w && p.mark) near([p.mark], seen(w, [0.5, 0.34, 0.66, 0.25, 0.75]), 13, w.run.id, {balloon: true, always: true, bold: true, stop: w.end ? radius(w.A) - 2 : 0}); }
  if (!off('tags')) for (const s of all) {
    if (s.hidden) continue; const t: string[] = [], p = s.n.part;
    if (p.kind === 'equipment' && p.name.trim()) t.push(...wrap(p.name.trim(), 18));
    if (s.n.tag?.trim()) t.push(...wrap(s.n.tag.trim(), 18));
    if (p.kind === 'reducer') { const z = [...new Set(s.legs.map(l => l.run.size))].sort((a, b) => sizeOf(b) - sizeOf(a)); t.push(`${z.map(inchMark).join(' × ')}${z.length > 1 ? ' ' : ''}${p.shape === 'conc' ? 'CONC' : p.flat ? `ECC ${p.flat === 'top' ? 'FOT' : 'FOB'}` : 'ECC'}`); }
    if (p.kind === 'outlet' && p.style === 'olet') { const m = header(s), b = s.arms.find(a => !m.includes(a.run)); if (m.length && b) t.push(`${inchMark(m[0].size)} × ${inchMark(b.run.size)} OUTLET`); }
    if (p.kind === 'flange') t.push('CL' + p.cls); if (p.kind === 'valve' && p.ends === 'flanged' && p.cls) t.push('CL' + p.cls);
    if (t.length) near(t, [s.p], radius(s) + 6, s.n.id, {bold: true, stop: radius(s), own: s.stack?.map(x => x.n.id)});
  }
  if (!off('sizes')) for (const w of sizeRuns(ways, w => !w.end && !direct(w.run) && seen(w, [0.5]).length > 0)) {
    const mixed = new Set(iso.runs.filter(r => r.size === w.run.size).map(r => r.sch)).size > 1, t = inchMark(w.run.size) + (mixed ? ` SCH ${w.run.sch}` : ''), d = sub(w.b, w.a), g = readAngle(d), n: Pt = [-d[1] / w.L, d[0] / w.L], hw = textWidth(t, size, true) / 2;
    let best: {c: Pt; n: number} | null = null;
    const spotsOn = seen(w, [0.5, 0.35, 0.65, 0.22, 0.78]);
    for (const m of spotsOn) for (const q of [1, -1]) { const f = len(sub(m, w.a)) / w.L, c = add(m, n, q * (size * 0.5 + 6)), b = {c, hw, hh: size * 0.48, angle: g}, dim = sideOf.get(w.run.id), k = place.cost(b) + Math.abs(f - 0.5) * 10 + (dim && dot(dim, n) * q > 0 ? 40 : 0) + (place.boxes.some(x => boxesTouch({...b, hw: hw + size * 0.9, hh: b.hh + size * 0.4}, x)) ? 90 : 0); /* a size beside a length reads as one number */ if (!best || k < best.n) best = {c, n: k}; }
    if (best && best.n < 200) { const p = {...label(best.c, t, size, g, {bold: true}), id: w.run.id}; labels.push(p); place.boxes.push(textBox(p)); }
    else near([t], spotsOn.slice(0, 3), 8, w.run.id, {bold: true});
  }
  if (!off('notes')) for (const n of iso.notes) if (n.text.trim()) { const p = view.to(view.note?.(n.at) ?? n.at), on = flatWays.some(w => toSegment(p, w.a, w.b).far < 12); near(wrap(n.text.trim(), 26), [p], 10, n.id, {here: !on, always: on}); }

  // ---- highlights, handles, north, grid
  const glow = (id: string, ink: 'select' | 'problem') => {
    const w = flatWays.find(x => x.run.id === id), s = spots.get(id), big = ink === 'select';
    if (w) line(under, w.a, w.b, big ? 14 : 9, ink, id); else if (s) under.push({t: 'circle', c: s.p, r: big ? 17 : 21, ink, w: big ? 4 : 2.5, id});
    else for (const p of labels) if (p.t === 'text' && p.id === id) { const q = textBox(p); under.push({t: 'poly', pts: corners({...q, hw: q.hw + 4, hh: q.hh + 4}), close: true, ink, w: 3, id}); }
  };
  if (o.problems) for (const p of worked?.problems ?? []) { const id = p.node ?? p.run; if (id && !under.some(u => u.id === id)) glow(id, 'problem'); }
  for (const id of chosen) glow(id, 'select');
  const handles: Prim[] = o.handles ? all.map(s => ({t: 'circle', c: s.p, r: 4.5, fill: 'paper', ink: 'select', w: 2, id: s.n.id})) : [];
  const fine = (p: Prim) => p.t === 'line' || p.t === 'poly', body = [...skew, ...labels.filter(fine), ...steel, ...sym, ...labels.filter(p => !fine(p))]; // pointers and extension lines run under the pipe, never over it
  let box = bounds(body);
  if (!off('north') && view.north) { const a = northArrow(view.north, size), room = bounds(a), spot = freeCorner(box, room, place); body.push(...a.map(p => shift(p, spot))); box = bounds(body); }
  const grid = o.grid ? isoGrid(o.grid === true ? {x: box.x - STEP, y: box.y - STEP, w: box.w + 2 * STEP, h: box.h + 2 * STEP} : o.grid) : [];
  return {prims: [...grid, ...under, ...body, ...handles], box: {x: box.x - 16, y: box.y - 16, w: box.w + 32, h: box.h + 32}};
}

/** One size label for each stretch of the same pipe, on its longest legs, and another for every six pieces. */
function sizeRuns<T extends {run: Run; L: number}>(ways: T[], ok: (w: T) => boolean): T[] {
  const left = new Set(ways), out: T[] = [];
  for (const w of ways) { if (!left.delete(w)) continue;
    const g = [w]; for (let i = 0; i < g.length; i++) for (const x of left) if (x.run.size === g[i].run.size && x.run.sch === g[i].run.sch && [x.run.a, x.run.b].some(n => n === g[i].run.a || n === g[i].run.b)) { left.delete(x); g.push(x); }
    out.push(...g.filter(ok).sort((a, b) => b.L - a.L).slice(0, Math.ceil(g.length / 6)));
  }
  return out;
}
export function wrap(s: string, max: number): string[] {
  const out: string[] = [];
  for (const para of s.split(/\r?\n/)) { let cur = ''; for (let w of para.split(/\s+/)) { while (w.length > max) { if (cur) { out.push(cur); cur = ''; } out.push(w.slice(0, max)); w = w.slice(max); } if (cur && (cur + ' ' + w).length > max) { out.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w; } if (cur) out.push(cur); }
  return out.length ? out : [''];
}

/** Dimension lines beside the pipe, extension lines along a sheet axis. Picks the side and distance with the least in the way. */
function dimensions(dims: Dim[], place: Placer, o: {size: number; iso: boolean; middle: Pt}): Put[] {
  const size = o.size, axes: Pt[] = [[Math.sqrt(3) / 2, 0.5], [Math.sqrt(3) / 2, -0.5], [0, -1]], done: (Put | null)[] = dims.map(() => null);
  // Twice round: the second time each one can move to a better place now that it knows where the others went.
  for (let pass = 0; pass < 2; pass++) dims.forEach((d, i) => {
    const old = done[i]; if (old) { place.soft = place.soft.filter(x => !old.soft.includes(x)); place.boxes = place.boxes.filter(x => x !== old.box); done[i] = null; }
    const v = sub(d.b, d.a), u = unit(v), L = len(v); if (!L) return;
    const sides: Pt[] = (o.iso ? axes.filter(x => Math.abs(cross(u, x)) > 0.55) : [[-u[1], u[0]] as Pt]).flatMap(x => [x, [-x[0], -x[1]] as Pt]), g = d.text === '?' ? 0 : readAngle(v), tw = textWidth(d.text, size) / 2, mid = mix(d.a, d.b, 0.5), base = Math.max(24, size * 1.7);
    const chain = done.find(x => x && [x.d.a, x.d.b].some(p => [d.a, d.b].some(q => len(sub(p, q)) < 1)) && Math.abs(cross(unit(sub(x.d.b, x.d.a)), u)) < 0.01);
    let best: {n: number; off: Pt; c: Pt} | null = null;
    for (const s of sides) for (const far of [1, 1.45, 1.9, 2.5, 3.2, 4.2, 5.5]) {
      const q = far * base, off: Pt = [s[0] * q, s[1] * q], a = add(d.a, off), b = add(d.b, off);
      let fix = q * 0.5 - 8 * dot(s, unit(sub(mid, o.middle))) - (chain && len(sub(chain.off, off)) < 1 ? 14 : 0);
      if (best && fix - 14 >= best.n) continue;
      fix += place.lineCost(a, b, undefined, best ? best.n - fix : Infinity); if (best && fix >= best.n) continue;
      fix += place.lineCost(add(d.a, s, 9), add(a, s, 3)) * 0.7 + place.lineCost(add(d.b, s, 9), add(b, s, 3)) * 0.7;
      if (best && fix >= best.n) continue;
      const nr: Pt = [-u[1], u[0]], tries: [Pt, number][] = [];
      for (const k of [0.5, 0.3, 0.7]) for (const e of [1, -1]) tries.push([add(mix(a, b, k), nr, e * size * 0.72), Math.abs(k - 0.5) * 12 + (dot([nr[0] * e, nr[1] * e], s) > 0 ? 0 : 12)]);
      for (const e of [-1, 1]) tries.push([add(e < 0 ? a : b, u, e * (tw + 8)), 10]);
      for (const [c, x] of tries) { const n: number = fix + x + place.cost({c, hw: tw, hh: size * 0.48, angle: g}, 1.5, best ? best.n - fix - x : Infinity); if (!best || n < best.n) best = {n, off, c}; }
    }
    if (!best) return;
    const {off, c} = best, a = add(d.a, off), b = add(d.b, off), s = unit(off), mine: Prim[] = [], ln = (p: Pt, q: Pt) => mine.push({t: 'line', a: p, b: q, ink: 'dim', w: FINE, id: d.id});
    ln(add(d.a, s, d.from?.[0] ?? 9), add(a, s, 3)); ln(add(d.b, s, d.from?.[1] ?? 9), add(b, s, 3));
    const small = L < 22, tip = (p: Pt, e: number) => { const t: Pt = [u[0] * e, u[1] * e], n: Pt = [-u[1], u[0]], k = add(p, t, -8); mine.push({t: 'poly', pts: [p, add(k, n, 2.6), add(k, n, -2.6)], close: true, fill: 'dim', id: d.id}); };
    if (small) { ln(add(a, u, -14), add(b, u, 14)); tip(a, 1); tip(b, -1); } else { ln(a, b); tip(a, -1); tip(b, 1); }
    const t: TextPrim = {...label(c, d.text, size, g), id: d.id};
    const n0 = place.soft.length, tb = textBox(t); place.addPrims(mine, true); place.boxes.push(tb); done[i] = {d, off, prims: [...mine, t], soft: place.soft.slice(n0), box: tb};
  });
  return done.filter(x => x !== null);
}

function northArrow(dir: Pt, size: number): Prim[] {
  const d = unit(dir), n: Pt = [-d[1], d[0]], tip = add([0, 0], d, 20), tail = add([0, 0], d, -18);
  return [{t: 'line', a: tail, b: add(tip, d, -8), ink: 'ink', w: 2.2, id: 'north'}, {t: 'poly', pts: [tip, add(add(tip, d, -14), n, 6), add(add(tip, d, -14), n, -6)], close: true, fill: 'ink', id: 'north'}, {...label(add(tip, d, size * 0.85), 'N', size * 1.15, 0, {bold: true}), id: 'north'}];
}
function freeCorner(box: Area, a: Area, place: Placer): Pt {
  const spots: Pt[] = [[box.x, box.y], [box.x + box.w - a.w, box.y], [box.x + box.w - a.w, box.y + box.h - a.h], [box.x, box.y + box.h - a.h]];
  const p = spots.find(([x, y]) => !place.cost({c: [x + a.w / 2, y + a.h / 2], hw: a.w / 2, hh: a.h / 2, angle: 0}, 8)) ?? [box.x - a.w - 14, box.y];
  return [p[0] - a.x, p[1] - a.y];
}
function isoGrid(a: Area): Prim[] {
  const out: Prim[] = [], dx = STEP * Math.sqrt(3) / 2, x1 = a.x + a.w, y1 = a.y + a.h, T = Math.tan(Math.PI / 6);
  for (let i = Math.ceil(a.x / dx); i * dx <= x1; i++) out.push({t: 'line', a: [i * dx, a.y], b: [i * dx, y1], ink: 'grid', w: 0.6});
  for (const s of [T, -T]) { const c = [[a.x, a.y], [x1, a.y], [a.x, y1], [x1, y1]].map(([x, y]) => y - s * x); for (let j = Math.ceil(Math.min(...c) / STEP); j * STEP <= Math.max(...c); j++) {
    const k = j * STEP, xs = [a.x, x1, ...[a.y, y1].map(y => (y - k) / s)].filter(x => x >= a.x - 1e-6 && x <= x1 + 1e-6 && s * x + k >= a.y - 1e-6 && s * x + k <= y1 + 1e-6).sort((p, q) => p - q);
    if (xs.length > 1 && xs.at(-1)! - xs[0] > 0.5) out.push({t: 'line', a: [xs[0], s * xs[0] + k], b: [xs.at(-1)!, s * xs.at(-1)! + k], ink: 'grid', w: 0.6});
  } }
  return out;
}
export function bounds(ps: Prim[]): Area {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const inc = (p: Pt, r = 0) => { x0 = Math.min(x0, p[0] - r); y0 = Math.min(y0, p[1] - r); x1 = Math.max(x1, p[0] + r); y1 = Math.max(y1, p[1] + r); };
  for (const p of ps) if (p.t === 'line') { inc(p.a); inc(p.b); } else if (p.t === 'circle') inc(p.c, p.r); else if (p.t === 'poly') p.pts.forEach(q => inc(q)); else corners(textBox(p)).forEach(q => inc(q));
  return x0 === Infinity ? {x: 0, y: 0, w: STEP, h: STEP} : {x: x0, y: y0, w: x1 - x0, h: y1 - y0};
}
/** Moves and scales a primitive, line weights and text included. */
export function shift(p: Prim, by: Pt, k = 1): Prim {
  const m = (q: Pt): Pt => [q[0] * k + by[0], q[1] * k + by[1]];
  if (p.t === 'line') return {...p, a: m(p.a), b: m(p.b), w: p.w * k, ...(p.dash ? {dash: p.dash.map(x => x * k)} : {})};
  if (p.t === 'circle') return {...p, c: m(p.c), r: p.r * k, ...(p.w ? {w: p.w * k} : {})};
  if (p.t === 'poly') return {...p, pts: p.pts.map(m), ...(p.w ? {w: p.w * k} : {})};
  return {...p, at: m(p.at), size: p.size * k};
}

const NORTH: V3[] = [[0, 1, 0], [1, 0, 0], [0, -1, 0], [-1, 0, 0]];
export const northAxis = (n: Iso['north']): V3 => NORTH[n];
/** The isometric. Coordinates are those of `toScreen`. */
export function renderIso(iso: Iso, worked: Worked | null = null, o: RenderOpts = {}): Scene {
  return draft(iso, worked, {flat: false, pos: n => n.at, to: toScreen, depth: isoDepth, north: toScreen(NORTH[iso.north])}, o);
}

/** A plan, elevation or detail the person drew line by line. Sketch coordinates are grid squares, x right, y DOWN; one square is STEP units. */
export function renderSketch(sk: Sketch, o: Pick<RenderOpts, 'selected' | 'grid' | 'text'> = {}): Scene {
  const size = o.text ?? TEXT, S = (p: [number, number]): Pt => [p[0] * STEP, p[1] * STEP], chosen = new Set(typeof o.selected === 'string' ? [o.selected] : o.selected ?? []), body: Prim[] = [], under: Prim[] = [];
  const style = {pipe: {ink: 'pipe', w: PIPE}, thin: {ink: 'pipe', w: 1.4}, hidden: {ink: 'pipe', w: 1.7, dash: [7, 4]}, centre: {ink: 'pipe', w: 1.1, dash: [16, 4, 4, 4]}} as const;
  for (const l of sk.lines) for (let i = 1; i < l.pts.length; i++) { const s = style[l.style], a = S(l.pts[i - 1]), b = S(l.pts[i]); body.push({t: 'line', a, b, ink: s.ink, w: s.w, id: l.id, ...('dash' in s ? {dash: [...s.dash]} : {})}); if (chosen.has(l.id)) under.push({t: 'line', a, b, ink: 'select', w: 14, id: l.id}); }
  for (const l of sk.lines) if (l.style === 'pipe') for (const p of l.pts) body.push({t: 'circle', c: S(p), r: PIPE / 2, fill: 'pipe', id: l.id}); // round corners, no notches
  for (const c of sk.circles) { body.push({t: 'circle', c: S(c.at), r: c.r * STEP, ink: 'pipe', w: SYM, id: c.id}); if (chosen.has(c.id)) under.push({t: 'circle', c: S(c.at), r: c.r * STEP, ink: 'select', w: 12, id: c.id}); }
  const place = new Placer(); for (const p of body) if (p.t === 'circle' && p.ink) { const n = 24, q = Array.from({length: n}, (_, i): Pt => [p.c[0] + p.r * Math.cos(i * 2 * Math.PI / n), p.c[1] + p.r * Math.sin(i * 2 * Math.PI / n)]); place.addPrims([{t: 'poly', pts: q, close: true, ink: 'pipe', w: 2}]); } else place.addPrims([p]);
  for (const t of sk.texts) wrap(t.text, 40).forEach((s, i) => { if (!s) return; const p: TextPrim = {t: 'text', at: [S(t.at)[0], S(t.at)[1] + i * size * 1.25], s, size, ink: 'text', halo: true, id: t.id}; body.push(p); place.boxes.push(textBox(p)); });
  const m = bounds(body), dims = dimensions(sk.dims.map(d => ({id: d.id, a: S(d.a), b: S(d.b), text: d.text.trim() ? inchMark(d.text) : '?'})), place, {size, iso: false, middle: [m.x + m.w / 2, m.y + m.h / 2]});
  body.push(...dims.flatMap(x => x.prims)); for (const id of chosen) for (const p of body) if (p.t === 'text' && p.id === id) { const q = textBox(p); under.push({t: 'poly', pts: corners({...q, hw: q.hw + 4, hh: q.hh + 4}), close: true, ink: 'select', w: 3, id}); }
  const box = bounds(body), a = o.grid === true ? {x: box.x - STEP, y: box.y - STEP, w: box.w + 2 * STEP, h: box.h + 2 * STEP} : o.grid, grid: Prim[] = [];
  if (a) { for (let i = Math.ceil(a.x / STEP); i * STEP <= a.x + a.w; i++) grid.push({t: 'line', a: [i * STEP, a.y], b: [i * STEP, a.y + a.h], ink: 'grid', w: 0.6}); for (let i = Math.ceil(a.y / STEP); i * STEP <= a.y + a.h; i++) grid.push({t: 'line', a: [a.x, i * STEP], b: [a.x + a.w, i * STEP], ink: 'grid', w: 0.6}); }
  return {prims: [...grid, ...under, ...body], box: {x: box.x - 16, y: box.y - 16, w: box.w + 32, h: box.h + 32}};
}
