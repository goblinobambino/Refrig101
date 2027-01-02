/** A blank square grid for a plan, an elevation or a detail. Same fingers, same undo and same saving as the isometric. */
import {useMemo, useRef, useState} from 'react';
import {holdTaps, Row, Seg, useUi} from '../../ui/kit';
import {STEP} from '../../domain/iso/project';
import {inchMark, renderSketch} from '../../domain/iso/render';
import type {Sketch} from '../../domain/iso/types';
import {Frame, Glyph, Tool, UndoRedo} from './Frame';
import type {Act} from './gesture';
import {SQUARE_GRID} from './iso';
import {Bubble} from './IsoEditor';
import {TextSheet, usePad} from './panels';
import type {Open} from './session';
import {addCircle, addDim, addLine, addText, end, half, move, near, pick, remove, setStyle, setText, type LineStyle, type Picked} from './sketch';
import {Stage} from './Stage';
import {fit, fromView, type Pt, type View} from './view';
import {squares} from './words';

type Mode = 'draw' | 'select' | 'move';
type What = LineStyle | 'circle' | 'dim' | 'text';
const WHATS: [What, string, string][] = [['pipe', 'Pipe', 'Thick line'], ['thin', 'Thin line', 'Outlines and steel'], ['hidden', 'Hidden line', 'Dashed, behind something'], ['centre', 'Centreline', 'Long and short dashes'], ['circle', 'Circle', 'From the centre outwards'], ['dim', 'Dimension', 'Between two points'], ['text', 'Text', 'Tap where it goes']], STYLES = WHATS.slice(0, 4) as [LineStyle, string, string][];
const VIEWS: Record<Sketch['view'], string> = {plan: 'Plan', front: 'Front view', side: 'Side view', detail: 'Detail'};
type Going = {kind: 'new'; from: Pt; to: Pt; finger: Pt} | {kind: 'move'; p: Picked; by: Pt; finger: Pt} | {kind: 'pan'; view: View};

export function SketchEditor({o}: {o: Open}) {
  const s = o.hist!.now as Sketch, empty = !(s.lines.length + s.circles.length + s.dims.length + s.texts.length), ui = useUi(), pad = usePad(), [mode, setMode] = useState<Mode>(empty ? 'draw' : 'select'), [what, setWhat] = useState<What>('pipe'), [sel, setSel] = useState<Picked | null>(null);
  const [going, setGoing_] = useState<Going | null>(null), live = useRef<Going | null>(null), setGoing = (g: Going | null) => { live.current = g; setGoing_(g); }, [view, setView] = useState<View>({k: 1, x: 0, y: 0}), size = useRef<Pt>([0, 0]);
  const shown = going?.kind === 'move' ? move(s, going.p, going.by) : s, chosen = going?.kind === 'move' ? going.p.id : sel?.id, scene = useMemo(() => renderSketch(shown, {selected: chosen}), [s, chosen, going?.kind === 'move' ? going.by.join() : '']);
  const grid = (p: Pt): Pt => { const [x, y] = fromView(view, p); return [x / STEP, y / STEP]; }, whole = () => { const [w, h] = size.current; setView(empty ? {k: 1, x: Math.round(w / 2), y: Math.round(h / 2)} : fit(renderSketch(s).box, w, h, 30)); };
  const sized = (w: number, h: number) => { const first = !size.current[0]; size.current = [w, h]; if (first) whole(); };
  const wordsAt = (at: Pt) => ui.open(<TextSheet title="New text" save={t => o.set(addText(s, at, t))} />);
  const drag = (g: Going, f: Pt, now: Pt) => { if (g.kind === 'pan') { setGoing(g); return setView({...g.view, x: g.view.x + now[0] - f[0], y: g.view.y + now[1] - f[1]}); } if (g.kind === 'move') return setGoing({...g, by: near([(now[0] - f[0]) / view.k / STEP, (now[1] - f[1]) / view.k / STEP]), finger: now}); setGoing({...g, to: what === 'circle' ? grid(now) : end(g.from, grid(now)), finger: now}); };
  const act = (a: Act) => {
    if (a.do === 'start') { const at = grid(a.from), h = mode === 'move' ? pick(s, at, 30 / view.k / STEP) : null; setSel(null); return drag(mode === 'draw' && what !== 'text' ? {kind: 'new', from: near(at), to: near(at), finger: a.at} : h ? {kind: 'move', p: h, by: [0, 0], finger: a.at} : {kind: 'pan', view}, a.from, a.at); }
    if (a.do === 'drag') return live.current ? drag(live.current, a.from, a.at) : undefined; if (a.do === 'cancel') return setGoing(null);
    if (a.do === 'drop') { const g = live.current; setGoing(null); if (!g || g.kind === 'pan') return; if (g.kind === 'move') return o.set(move(s, g.p, g.by));
      if (what === 'circle') return o.set(addCircle(s, g.from, half(Math.hypot(g.to[0] - g.from[0], g.to[1] - g.from[1])))); if (what === 'dim') { if (g.from.join() !== g.to.join()) pad('Dimension', '', v => o.set(addDim(s, g.from, g.to, v))); return; } return o.set(addLine(s, g.from, g.to, what as LineStyle)); }
    if (a.do === 'tap') { const at = grid(a.at); if (mode === 'draw') return what === 'text' ? wordsAt(near(at)) : undefined; setSel(pick(s, at, 30 / view.k / STEP)); } };

  const line = going?.kind === 'new' ? going : null, S = (p: Pt): Pt => [p[0] * STEP, p[1] * STEP], a = line && S(line.from), b = line && S(line.to), rad = line ? half(Math.hypot(line.to[0] - line.from[0], line.to[1] - line.from[1])) : 0;
  const over = a && b && <g fill="none" stroke="var(--act)" strokeWidth={5 / view.k} strokeLinecap="round">{what === 'circle' ? <circle cx={a[0]} cy={a[1]} r={rad * STEP} /> : <><line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} /><circle cx={b[0]} cy={b[1]} r={26 / view.k} strokeWidth={4 / view.k} /></>}<circle cx={a[0]} cy={a[1]} r={8 / view.k} /></g>;
  const find = sel && {line: s.lines, circle: s.circles, dim: s.dims, text: s.texts}[sel.kind].find(x => x.id === sel.id) as {text?: string; style?: LineStyle} | undefined, name = WHATS.find(w => w[0] === what)![1];
  const choose = <T extends What>(list: [T, string, string][], now: T, title: string, done: (w: T) => void) => ui.open(<><h2>{title}</h2><div className="wrapseg">{list.map(([w, n, h]) => <button type="button" key={w} aria-pressed={w === now} onClick={() => { ui.close(); done(w); }}>{n}<small>{h}</small></button>)}</div><button type="button" className="btn" onClick={ui.close}>Cancel</button></>);
  const moved = () => { setSel(null); setGoing(null); };
  return <Frame o={o} menu={<Row onClick={() => { const order: Sketch['view'][] = ['plan', 'front', 'side', 'detail']; ui.close(); const view = order[(order.indexOf(s.view) + 1) % 4]; o.set({...s, view}); ui.toast(`Now called: ${VIEWS[view]}.`); }} title={`This is a: ${VIEWS[s.view]}`} sub="Tap to change what it is called" />}
    top={<div className="ed-row"><Tool grow label={`Drawing: ${name}. Change`} onClick={() => choose(WHATS, what, 'What to draw', w => { setWhat(w); setMode('draw'); setSel(null); })}>{name}<small>Change</small></Tool></div>}
    bottom={<><div className="ed-row"><UndoRedo o={o} moved={moved} /><span className="ed-name"><small>{VIEWS[s.view]}, not to scale</small></span></div><Seg<Mode> label="What a finger does" value={mode} options={[['draw', 'Draw'], ['select', 'Select'], ['move', 'Move']]} onPick={m => { setMode(m); setSel(null); setGoing(null); }} /></>}>
    <Stage scene={scene} grid={SQUARE_GRID} view={view} setView={setView} onSize={sized} onAct={act} over={over} label={`${VIEWS[s.view]} sketch with ${s.lines.length} lines, ${s.circles.length} circles, ${s.dims.length} dimensions and ${s.texts.length} pieces of text. ${s.texts.map(t => t.text).join('. ')}`}>
      <div className="fit"><Tool label="Show the whole sketch" onClick={whole}><Glyph n="fit" /></Tool></div>{mode === 'draw' && !going && (empty || what === 'text') && <p className="hint">{what === 'text' ? 'Tap where the text goes.' : 'Drag one finger to draw. Two fingers move the page.'}</p>}
      {line && <Bubble at={line.finger} size={size.current} from={line.from} to={line.to} title={what === 'circle' ? `${rad * 2} across` : squares(line.to[0] - line.from[0], line.to[1] - line.from[1])} sub={what === 'circle' ? 'squares' : ''} />}{going?.kind === 'move' && <Bubble at={going.finger} size={size.current} from={[0, 0]} to={going.by} title={squares(...going.by)} sub="" />}
      {sel && find && !going && <div className="edpanel" role="region" aria-label="Picked"><div className="head"><p>{sel.kind === 'line' ? WHATS.find(w => w[0] === find.style)![1] : sel.kind === 'circle' ? 'Circle' : sel.kind === 'dim' ? inchMark(find.text!) : find.text}</p><Tool label="Close this" onClick={() => { holdTaps(); setSel(null); }}>Done</Tool></div><div className="acts">
        {sel.kind === 'line' && <Tool onClick={() => choose(STYLES, find.style!, 'Kind of line', st => { if (st !== find.style) o.set(setStyle(s, sel.id, st)); })}>Change line</Tool>}{sel.kind === 'dim' && <Tool main onClick={() => pad('Dimension', find.text!, v => { if (v !== find.text) o.set(setText(s, sel, v)); })}>Change figure</Tool>}{(sel.kind === 'text' || sel.kind === 'dim') && <Tool onClick={() => ui.open(<TextSheet title="Edit text" start={find.text} save={t => { if (t !== find.text) o.set(setText(s, sel, t)); }} />)}>Edit text</Tool>}
        <Tool danger onClick={() => { holdTaps(); o.set(remove(s, sel)); setSel(null); }}>Delete</Tool></div></div>}</Stage></Frame>;
}
