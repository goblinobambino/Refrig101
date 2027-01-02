/** The isometric editor. What a change does lives in domain/iso/edit.ts; what a finger means lives in gesture.ts. This joins them to the screen. */
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Row, Seg, useUi} from '../../ui/kit';
import {getSettings} from '../../ui/settings';
import {addRun, moveNode, setSplit, tidy, type Edit, type Split} from '../../domain/iso/edit';
import {pieceOf, work} from '../../domain/iso/engine';
import {hit, snap, toScreen, type Plane} from '../../domain/iso/project';
import {inchMark, renderIso, type Drawn} from '../../domain/iso/render';
import type {Iso, V3} from '../../domain/iso/types';
import {go, useRoute} from '../../ui/router';
import {Frame, Glyph, Tool, UndoRedo} from './Frame';
import type {Act} from './gesture';
import {firstPen, ISO_GRID, lastPoint, less, middle, nodeAt, onLevel, onRun, penText, same, type Pen} from './iso';
import {HerePanel, NodePanel, NotePanel, RunPanel, usePad, type Picked} from './panels';
import type {Open} from './session';
import {GapsSheet, PenSheet, PlaneSheet, ProblemSheet, planeName} from './sheets';
import {Stage} from './Stage';
import {fit, fromView, reveal, type Pt, type View, toView} from './view';
import {direction, runName, splitQuestion, trouble} from './words';

type Mode = 'draw' | 'select' | 'move';
type Going = {kind: 'line'; from: V3; to: V3; finger: Pt} | {kind: 'move'; id: string; from: V3; to: V3; finger: Pt} | {kind: 'pan'; view: View};
const REACH = 30;
/** Kept while the app runs, so going to the lists and back does not change what you draw with. */
const pens = new Map<string, Pen>();

export function IsoEditor({o}: {o: Open}) {
  const iso = o.hist!.now as Iso, ui = useUi(), pad = usePad(), {q} = useRoute(), asked = q.get('run') ? {kind: 'run' as const, id: q.get('run')!, whole: true} : q.get('node') ? {kind: 'node' as const, id: q.get('node')!} : null;
  const [mode, setMode] = useState<Mode>(iso.runs.length ? 'select' : 'draw'), [pen, setPen_] = useState<Pen>(() => pens.get(o.id) ?? firstPen(iso, getSettings().size, getSettings().sch)), [plane, setPlane] = useState<Plane | undefined>(), [at, setAt] = useState<V3>(() => lastPoint(iso));
  const [sel, setSel] = useState<Picked | null>(asked), [last, setLast] = useState<string | null>(null), [going, setGoing_] = useState<Going | null>(null), live = useRef<Going | null>(null), [view, setView] = useState<View>({k: 1, x: 0, y: 0}), size = useRef<Pt>([0, 0]);
  const setGoing = (g: Going | null) => { live.current = g; setGoing_(g); }; // fingers can be quicker than the screen
  const setPen = (p: Pen) => { pens.set(o.id, p); setPen_(p); };
  const worked = useMemo(() => work(iso), [iso]), t = useMemo(() => trouble(iso, worked), [iso, worked]);

  // While a point is being moved the whole drawing follows the finger. Nothing is changed until it is let go.
  const mid = going?.kind === 'move' && !same(going.from, going.to) ? going.to.join() : '', shown = useMemo(() => mid && going?.kind === 'move' ? moveNode(iso, going.id, going.to).iso : iso, [iso, mid]);
  const picked = sel?.kind === 'run' && sel.whole ? pieceOf(worked, sel.id)?.runs ?? sel.id : sel && sel.kind !== 'here' ? sel.id : going?.kind === 'move' ? going.id : undefined, before = useRef<Drawn | undefined>(undefined), scene = useMemo(() => before.current = renderIso(shown, shown === iso ? worked : work(shown), {selected: picked, problems: true, handles: mode !== 'select', hide: shown.runs.length ? [] : ['north'], hold: shown === iso ? undefined : before.current /* quick frames while a point moves; the labels settle when it is let go */}), [shown, worked, picked, mode === 'select']);

  // ---- where the drawing sits
  const whole = useCallback(() => { const [w, h] = size.current, r = iso.runs.length ? renderIso(iso, work(iso)).box : null; setView(r ? fit(r, w, h, 30) : {k: 1.2, x: w / 2, y: h * .6}); }, [iso]);
  const sized = (w: number, h: number) => { const first = !size.current[0], dw = w - size.current[0], dh = h - size.current[1]; size.current = [w, h]; if (!first) return setView(v => ({...v, x: v.x + dw / 2, y: v.y + dh / 2})); whole(); };
  const look = (p: V3, under = 0) => setView(v => reveal(v, toScreen(p), size.current[0], size.current[1] - under)), show = (p: Picked) => { setSel(p); setLast(null); };
  // what is picked must not end up behind its own panel
  useEffect(() => { const p = sel?.kind === 'node' ? iso.nodes.find(x => x.id === sel.id)?.at : sel?.kind === 'run' ? iso.runs.filter(r => r.id === sel.id).map(r => middle(iso, r))[0] : sel?.kind === 'here' ? sel.at : null; if (p && size.current[0]) look(p, document.querySelector<HTMLElement>('.edpanel')?.offsetHeight ?? 0); }, [sel?.kind, sel?.id]);

  // ---- changes
  /** Everything the change has to say is shown. A refused change comes back as the same drawing and is not a step. */
  const did = (e: Edit): boolean => { if (e.iso === iso) { if (e.said.length) ui.toast(e.said.join(' ')); return false; } o.set(e.iso); if (e.split) ask(e.iso, [e.split, ...(e.alsoSplit ? [e.alsoSplit] : [])], e.said); else if (e.said.length) ui.toast(e.said.join(' ')); return true; };
  /** A measured run is now two. One distance gives both parts. Leaving it, in any way, keeps both blank and says so. */
  const ask = (now: Iso, [s, ...more]: Split[], said: string[], got = '') => {
    const w = work(now), next = (d: Iso, told: string, left: string[]) => more.length ? void setTimeout(() => ask(d, more, left, told)) : void setTimeout(() => ui.toast([told, ...left].filter(Boolean).join(' '))), other = said.filter(t => !/typed length was cleared/i.test(t));
    pad(splitQuestion(now, w, s), '', v => { if (!v.trim()) return next(now, got, said); const e = setSplit(now, s, v); if (e.iso === now) { setTimeout(() => { ask(now, [s, ...more], said, got); ui.toast(e.said.join(' ')); }); return; } o.set(e.iso);
      next(e.iso, [got, ...s.runs.map(id => `${runName(w, id) ?? 'The run'} is ${inchMark(e.iso.runs.find(r => r.id === id)!.length)}.`)].filter(Boolean).join(' '), other); }, `The other side is worked out from the old ${inchMark(s.total)}.`, 'Skip', () => next(now, got, said)); };
  const stepped = () => { setSel(null); setLast(null); setGoing(null); };
  // after undo or redo the pen may be standing where there is no longer any pipe
  const here = nodeAt(iso, at) || !iso.runs.length || onPipe(iso, at) ? at : lastPoint(iso), spot = onPipe(iso, at) || sel?.kind === 'start' ? at : here;

  const start = (f: Pt, now: Pt) => {
    ui.toast(''); // a message must not cover what is being drawn
    const h = mode === 'move' ? hit(iso, fromView(view, f), REACH / view.k, 'node') : null;
    // always from the ring, wherever the finger lands: a start that depended on what was under the thumb would put pipe where nobody meant it
    if (mode === 'draw') { const [x, y] = toView(view, toScreen(spot)), [w, t] = size.current; setLast(null); if (x < 0 || y < 0 || x > w || y > t) { look(spot, 70); return ui.toast('The ring was off the screen. Here it is. Nothing was drawn.'); }
      setSel(s => s?.kind === 'start' ? s : null); return drag({kind: 'line', from: spot, to: spot, finger: now}, f, now); }
    if (h) { const n = iso.nodes.find(x => x.id === h.id)!; setSel(null); return drag({kind: 'move', id: n.id, from: n.at, to: n.at, finger: now}, f, now); }
    drag({kind: 'pan', view}, f, now);
  };
  const drag = (g: Going, f: Pt, now: Pt) => { const dx = now[0] - f[0], dy = now[1] - f[1]; if (g.kind === 'pan') { setGoing(g); setView({...g.view, x: g.view.x + dx, y: g.view.y + dy}); } else setGoing({...g, to: snap(g.from, dx / view.k, dy / view.k, plane), finger: now}); };
  const act = (a: Act) => {
    if (a.do === 'start') return start(a.from, a.at); if (a.do === 'drag') return live.current ? drag(live.current, a.from, a.at) : undefined; if (a.do === 'cancel') return setGoing(null);
    if (a.do === 'drop') { const g = live.current; setGoing(null); if (!g || g.kind === 'pan' || same(g.from, g.to)) return;
      if (g.kind === 'move') { did(moveNode(iso, g.id, g.to)); return; }
      const e = addRun(iso, nodeAt(iso, g.from)?.id ?? g.from, nodeAt(iso, g.to)?.id ?? g.to, pen); if (did(e)) { setSel(null); setAt(g.to); setLast(e.run ?? null); look(g.to, 70); } return; }
    if (a.do === 'tap') { const p = fromView(view, a.at), h = hit(iso, p, REACH / view.k); setLast(null);
      if (mode === 'draw') { if (h?.kind === 'node') { setSel(null); return setAt(iso.nodes.find(n => n.id === h.id)!.at); }
        if (h?.kind === 'run') { const to = onRun(iso, iso.runs.find(r => r.id === h.id)!, h.t ?? .5); setSel(null); return to ? setAt(to) : ui.toast('This line is one square long. Use Move to stretch it, then branch from it.'); } }
      if (h) return show(h); setSel(sel ? null : {kind: 'here', id: '', at: onLevel(p, here[2])}); } };

  // ---- what is drawn over it: the ring the next line starts from, and the line under the finger
  const line = going?.kind === 'line' ? going : null, ring = toScreen(line ? line.to : spot), from = line && toScreen(line.from), r = 11 / view.k;
  const over = mode === 'draw' ? <g fill="none" stroke="var(--act)" strokeWidth={4 / view.k}>{from && <><line x1={from[0]} y1={from[1]} x2={ring[0]} y2={ring[1]} strokeWidth={7 / view.k} strokeLinecap="round" /><circle cx={from[0]} cy={from[1]} r={r} /></>}<circle cx={ring[0]} cy={ring[1]} r={line ? r * 2.4 : r * 1.3} />{!line && <circle cx={ring[0]} cy={ring[1]} r={3.500 / view.k} fill="var(--act)" stroke="none" />}</g> : sel?.kind === 'here' ? <circle cx={toScreen(sel.at)[0]} cy={toScreen(sel.at)[1]} r={r} fill="none" stroke="var(--act)" strokeWidth={4 / view.k} /> : null;
  const moving = going && going.kind !== 'pan' ? going : null, length = last && iso.runs.find(x => x.id === last);

  const gaps = () => ui.open(<GapsSheet iso={iso} set={o.set} />);
  const panel = going ? null : sel?.kind === 'run' && iso.runs.some(x => x.id === sel.id) ? <RunPanel iso={iso} id={sel.id} t={sel.t} whole={sel.whole} worked={worked} set={o.set} did={did} pick={p => p ? show(p) : setSel(null)} gaps={gaps} />
    : sel?.kind === 'node' && iso.nodes.some(x => x.id === sel.id) ? <NodePanel iso={iso} id={sel.id} worked={worked} set={o.set} did={did} pick={p => p ? show(p) : setSel(null)} draw={p => { setAt(p); setMode('draw'); setSel(null); }} />
    : sel?.kind === 'note' && iso.notes.some(x => x.id === sel.id) ? <NotePanel iso={iso} id={sel.id} set={o.set} close={() => setSel(null)} /> : sel?.kind === 'here' ? <HerePanel iso={iso} at={sel.at} set={o.set} close={() => setSel(null)} start={() => { setAt(sel.at); setMode('draw'); setSel({kind: 'start', id: ''}); }} />
    : length && !length.length.trim() && mode === 'draw' ? <RunPanel iso={iso} id={length.id} worked={worked} set={o.set} did={did} pick={p => { setLast(null); if (p) show(p); }} gaps={gaps} brief /> : null;
  const problems = () => ui.open(<ProblemSheet iso={iso} t={t} worked={worked} pick={show} gaps={gaps} />);
  const menu = <><Row onClick={() => { ui.close(); go(`#/draw/${o.id}/views`); }} title="Plan, front and side views" /><Row onClick={() => { ui.close(); go(`#/draw/${o.id}/materials`); }} title="Cut list and materials" /><Row onClick={gaps} title="Weld gaps and gaskets" sub={iso.gaps.bw.trim() ? `Root gap ${inchMark(iso.gaps.bw)}` : 'Not entered yet'} />
    <Row onClick={() => { ui.close(); o.set({...iso, north: (iso.north + 1) % 4 as Iso['north']}); ui.toast('North arrow turned a quarter.'); }} title="Turn the north arrow" sub="A quarter turn. The pipe stays where it is" /><Row onClick={() => { const n = tidy(iso); ui.close(); if (n === iso || JSON.stringify(n) === JSON.stringify(iso)) return ui.toast('Nothing to tidy.'); o.set(n); stepped(); ui.toast('Tidied. Undo puts it back.'); }} title="Tidy up" sub="Takes out points that no pipe is joined to" /></>;

  return <Frame o={o} menu={menu}
    top={<div className="ed-row"><Tool grow label={`New pipe: ${penText(pen)}. Change`} onClick={() => ui.open(<PenSheet title="New pipe is drawn as" pen={pen} done={setPen} />)}>{penText(pen)}</Tool><Tool on={!!plane} label={`45 degree lines: ${plane ? planeName(plane, iso.north) : 'off'}. Change`} onClick={() => ui.open(<PlaneSheet plane={plane} north={iso.north} done={p => { setPlane(p); if (p && mode === 'select') setMode('draw'); }} />)}>45°</Tool></div>}
    bottom={<><div className="ed-row"><UndoRedo o={o} moved={stepped} /><Tool grow bad={t.problems.some(p => p.level === 'stop')} onClick={problems}><span role="status">{t.short}</span></Tool></div>
      <Seg<Mode> label="What a finger does" value={mode} options={[['draw', 'Draw'], ['select', 'Select'], ['move', 'Move']]} onPick={m => { setMode(m); setSel(null); setLast(null); setGoing(null); }} /></>}>
    <Stage scene={scene} grid={ISO_GRID} view={view} setView={setView} onSize={sized} onAct={act} label={`Isometric, ${iso.runs.length} ${iso.runs.length === 1 ? 'run' : 'runs'} of pipe. ${t.short}. The problem list and the materials page say what is on it.`} over={over}>
      <div className="fit"><Tool label="Show the whole drawing" onClick={whole}><Glyph n="fit" /></Tool></div>
      {mode === 'draw' && !iso.runs.length && !going && <p className="hint">Drag one finger anywhere. The pipe starts at the ring. Two fingers move the page.</p>}
      {mode === 'draw' && iso.runs.length === 1 && !going && !plane && <p className="hint">The next pipe starts at the ring. Tap a point or a pipe to move the ring.</p>}
      {plane && mode !== 'select' && !going && iso.runs.length > 0 && !panel && <p className="hint">45°: {planeName(plane, iso.north)}</p>}
      {moving && <Bubble at={moving.finger} size={size.current} from={toScreen(moving.from)} to={toScreen(moving.to)} title={same(moving.from, moving.to) ? moving.kind === 'move' ? 'Not moved' : 'Keep going' : direction(less(moving.to, moving.from), iso.north)} sub={steps(less(moving.to, moving.from))} />}{panel}</Stage></Frame>;
}
const onPipe = (iso: Iso, p: V3) => iso.runs.some(r => { const a = iso.nodes.find(n => n.id === r.a)!.at, b = iso.nodes.find(n => n.id === r.b)!.at, d = less(b, a), e = less(p, a), q = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, k = (d[0] * e[0] + d[1] * e[1] + d[2] * e[2]) / q; return k >= 0 && k <= 1 && d.every((v, i) => Math.abs(v * k - e[i]) < 1e-9); });
const steps = (d: V3) => { const n = Math.max(...d.map(Math.abs)); return n ? `${n} ${n === 1 ? 'square' : 'squares'}` : ''; };
/** Sits above the finger, or below it near the top, so the hand never covers it. */
export function Bubble({at, size, from, to, title, sub}: {at: Pt; size: Pt; from: Pt; to: Pt; title: string; sub: string}) {
  const up = at[1] > 150, x = Math.min(size[0] - 110, Math.max(110, at[0])), a = Math.atan2(to[1] - from[1], to[0] - from[0]) * 180 / Math.PI, moved = from[0] !== to[0] || from[1] !== to[1];
  return <div className="bubble" role="status" style={{left: x, top: up ? at[1] - 64 : at[1] + 140}}>{moved && <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path transform={`rotate(${a} 12 12)`} d="M3 12h17M14 6l6 6-6 6" /></svg>}<span>{title}{sub && <small>{sub}</small>}</span></div>;
}
