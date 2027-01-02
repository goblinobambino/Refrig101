/** The drawing surface: shows a scene, pans and zooms it, and turns fingers into acts. It knows nothing about pipe. */
import {memo, useEffect, useMemo, useRef, useState, type ReactNode} from 'react';
import type {Ink, Prim, Scene} from '../../domain/iso/types';
import {idle, touch, type Act, type Touch} from './gesture';
import {pinch, zoomAt, type Pt, type View} from './view';

const COLOUR: Record<Ink | 'paper', string> = {ink: 'var(--ink)', pipe: 'var(--ink)', thin: 'var(--muted)', dim: 'var(--muted)', text: 'var(--ink)', select: 'var(--act)', problem: 'var(--out)', grid: 'var(--line)', paper: 'var(--paper)'};
const Shape = ({p}: {p: Prim}) => {
  switch (p.t) {
    case 'line': return <line x1={p.a[0]} y1={p.a[1]} x2={p.b[0]} y2={p.b[1]} stroke={COLOUR[p.ink]} strokeWidth={p.w} strokeDasharray={p.dash?.join(' ')} strokeLinecap={p.dash ? 'butt' : 'round'} />;
    case 'poly': { const d = p.pts.map(x => x.join()).join(' '), look = {fill: p.fill ? COLOUR[p.fill] : 'none', stroke: p.ink ? COLOUR[p.ink] : 'none', strokeWidth: p.w ?? 1, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const}; return p.close ? <polygon points={d} {...look} /> : <polyline points={d} {...look} />; }
    case 'circle': return <circle cx={p.c[0]} cy={p.c[1]} r={p.r} fill={p.fill ? COLOUR[p.fill] : 'none'} stroke={p.ink ? COLOUR[p.ink] : 'none'} strokeWidth={p.w ?? 1} />;
    case 'text': return <text x={p.at[0]} y={p.at[1]} fontSize={p.size} textAnchor={p.anchor ?? 'start'} fill={COLOUR[p.ink]} fontWeight={p.bold ? 800 : 600} transform={p.angle ? `rotate(${p.angle} ${p.at[0]} ${p.at[1]})` : undefined} {...(p.halo ? {stroke: 'var(--paper)', strokeWidth: p.size * .3, paintOrder: 'stroke', strokeLinejoin: 'round' as const} : {})}>{p.s}</text>;
  }
};
const Shapes = memo(({prims}: {prims: Prim[]}) => <>{prims.map((p, i) => <Shape key={i} p={p} />)}</>);

/** Grid lines through the corners of the squares: each set runs along `a`, one line every `b`. */
export type Grid = {at: Pt; a: Pt; b: Pt}[];
function lines(grid: Grid, v: View, w: number, h: number): string {
  let d = ''; for (const g of grid) { let gap = Math.abs(g.a[0] * g.b[1] - g.a[1] * g.b[0]) / Math.hypot(...g.a) * v.k, step = 1; while (gap < 13) { gap *= 2; step *= 2; } // never closer together than can be told apart
    const ax = g.a[0], ay = g.a[1], L = Math.hypot(ax, ay), nx = -ay / L, ny = ax / L, along = (x: number, y: number) => ((x - v.x) / v.k - g.at[0]) * nx + ((y - v.y) / v.k - g.at[1]) * ny, per = (g.b[0] * nx + g.b[1] * ny) * step, all = [along(0, 0), along(w, 0), along(0, h), along(w, h)].map(n => n / per), R = (w + h);
    for (let i = Math.ceil(Math.min(...all)); i <= Math.max(...all); i++) { const px = (g.at[0] + nx * per * i) * v.k + v.x, py = (g.at[1] + ny * per * i) * v.k + v.y, t = (w / 2 - px) * ax / L + (h / 2 - py) * ay / L, cx = px + ax / L * t, cy = py + ay / L * t; d += `M${(cx - ax / L * R).toFixed(1)} ${(cy - ay / L * R).toFixed(1)}L${(cx + ax / L * R).toFixed(1)} ${(cy + ay / L * R).toFixed(1)}`; } }
  return d;
}
type Props = {scene: Scene; grid: Grid; view: View; setView: (f: (v: View) => View) => void; onSize: (w: number, h: number) => void; /** a finger did something; points are on the screen, measured from the corner of the drawing */ onAct: (a: Act) => void; label: string; /** drawn over the scene, in drawing units */ over?: ReactNode; children?: ReactNode};
export function Stage({scene, grid, view, setView, onSize, onAct, label, over, children}: Props) {
  const box = useRef<HTMLDivElement>(null), svg = useRef<SVGSVGElement>(null), f = useRef(idle()), act = useRef(onAct), [size, setSize] = useState<Pt>([0, 0]); act.current = onAct;
  /** The page turned or changed size under a finger, so where the finger points is no longer what the person meant. Nothing counts until every finger is up. */
  const last = useRef<Pt | null>(null), letGo = () => { const s = f.current; if (!s.down.size) return; if (s.state === 'drag') act.current({do: 'cancel'}); f.current = {...s, from: null, state: 'spent'}; };
  const sized = useRef(onSize); sized.current = onSize;
  useEffect(() => { const el = box.current!, see = () => { const w = el.clientWidth, h = el.clientHeight; if (w && h) { if (last.current && (last.current[0] !== w || last.current[1] !== h)) letGo(); last.current = [w, h]; setSize([w, h]); sized.current(w, h); } }, o = new ResizeObserver(see); see(); o.observe(el); return () => o.disconnect(); }, []);
  useEffect(() => { const el = svg.current!, stop = (e: Event) => e.preventDefault(), names = ['touchstart', 'touchmove', 'gesturestart', 'gesturechange', 'contextmenu']; names.forEach(n => el.addEventListener(n, stop, {passive: false})); // the page must not scroll, zoom, select or go back while drawing
    const wheel = (e: WheelEvent) => { e.preventDefault(); const r = el.getBoundingClientRect(); setView(v => zoomAt(v, [e.clientX - r.left, e.clientY - r.top], Math.exp(-e.deltaY * .002))); }; el.addEventListener('wheel', wheel, {passive: false});
    return () => { names.forEach(n => el.removeEventListener(n, stop)); el.removeEventListener('wheel', wheel); }; }, [setView]);
  const on = (type: Touch['type']) => (e: React.PointerEvent) => {
    if (type === 'down') { if (e.pointerType === 'mouse' && e.button !== 0) return; if (e.isPrimary) { if (f.current.state === 'drag') act.current({do: 'cancel'}); f.current = idle(); } /* an earlier finger whose lift was never reported */ try { svg.current!.setPointerCapture(e.pointerId); } catch { /* already up */ } }
    const r = svg.current!.getBoundingClientRect(), [next, a] = touch(f.current, {type, id: e.pointerId, at: [e.clientX - r.left, e.clientY - r.top]}); f.current = next;
    if (a.do === 'pinch') setView(v => pinch(v, a.from, a.to)); else if (a.do !== 'none') act.current(a);
  };
  const d = useMemo(() => size[0] ? lines(grid, view, ...size) : '', [grid, view, size]);
  return <div className="stage" ref={box}><svg ref={svg} role="img" aria-label={label} width={size[0]} height={size[1]} onPointerDown={on('down')} onPointerMove={on('move')} onPointerUp={on('up')} onPointerCancel={on('lost')}>
    <rect width="100%" height="100%" fill="transparent" /><path className="gridlines" d={d} /><g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}><Shapes prims={scene.prims} />{over}</g></svg>{children}</div>;
}
