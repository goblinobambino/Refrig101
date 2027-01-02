/** Choices made in a sheet over the isometric: what pipe is drawn with, what is at a point, the 45° plane, gaps, and the list of problems. */
import {useState} from 'react';
import {Btn, Chips, Empty, NumField, Pick, Row, Section, Seg, Text, useUi} from '../../ui/kit';
import {DN, SIZES, pipeOf} from '../../data/tables';
import {setNode} from '../../domain/iso/edit';
import {armsAt, branchAt, fittingName, tablesFor} from '../../domain/iso/engine';
import {inchMark} from '../../domain/iso/render';
import type {Plane} from '../../domain/iso/project';
import type {Iso, Joint, Node, Part, Run, ValveType, Worked} from '../../domain/iso/types';
import {fitSch, JOINT, PLANES, schedule, type Pen, type Shape} from './iso';
import type {Picked} from './panels';
import {direction, runName, type Trouble} from './words';

type Weld = NonNullable<Run['weld']> | 'none';
const JOINTS = Object.entries(JOINT) as [Joint, string][];
/** For new pipe, and for a run already drawn, which also has its weld and its break mark. */
export function PenSheet({title, pen, run, done}: {title: string; pen: Pen; run?: Run; done: (p: Pen & Partial<Pick<Run, 'weld' | 'broken' | 'direct'>>) => void}) {
  const ui = useUi(), [p, setP] = useState<Pen>({size: pen.size, sch: pen.sch, joint: pen.joint}), [weld, setWeld] = useState<Weld>(run?.weld ?? 'none'), [broken, setBroken] = useState(!!run?.broken), [direct, setDirect] = useState(!!run?.direct);
  return <><h2>{title}</h2><h3>Joint</h3><Seg label="Joint" value={p.joint} options={JOINTS} onPick={joint => setP({...p, joint})} />
    <h3>Schedule at {p.size}"</h3><Chips label="Schedule" value={p.sch} options={pipeOf(p.size).walls.flatMap(w => w.sch).map((s): [string, string] => [s, schedule(s)])} onPick={sch => setP({...p, sch})} />
    {run && <><h3>Weld</h3><Seg<Weld> label="Weld" value={weld} options={[['none', 'Not picked'], ['shop', 'Shop'], ['field', 'Field']]} onPick={setWeld} /><label className="tick2"><input type="checkbox" checked={direct} onChange={e => setDirect(e.target.checked)} />Fitting to fitting, no pipe</label><label className="tick2"><input type="checkbox" checked={broken} onChange={e => setBroken(e.target.checked)} />Break mark: not drawn to the same scale</label></>}
    <h3>Pipe size</h3><div className="sizes">{SIZES.map(s => <button type="button" key={s} aria-pressed={s === p.size} onClick={() => setP({...p, size: s, sch: fitSch(s, p.sch)})}>{s}"<small>DN {DN[s]}</small></button>)}</div>
    <div className="stickbar"><Btn onClick={ui.close}>Cancel</Btn><Btn main onClick={() => { ui.close(); done(run ? {...p, weld: weld === 'none' ? undefined : weld, broken: broken || undefined, direct: direct || undefined} : p); }}>Use {p.size}" {schedule(p.sch)}</Btn></div></>;
}

/** Named by where the lines can go, so nobody has to picture a plane. */
export function planeName(p: Plane, north: Iso['north']): string { const w = (x: 0 | 1, y: 0 | 1) => `${direction([x, y, 0], north).toLowerCase()} or ${direction([-x, -y, 0], north).toLowerCase()}`; return p === 'flat' ? 'on the level, between the compass points' : `up or down while going ${p === 'north-up' ? w(0, 1) : w(1, 0)}`; }
export function PlaneSheet({plane, north, done}: {plane?: Plane; north: Iso['north']; done: (p: Plane | undefined) => void}) {
  const ui = useUi(), pick = (p?: Plane) => { ui.close(); done(p); };
  return <><h2>45° lines</h2><p className="small">On an isometric a 45° line can look like a straight one, so pick which way it leans. It stays on until you turn it off.</p>
    <div className="wrapseg one"><button type="button" aria-pressed={!plane} onClick={() => pick()}>Off: straight lines only</button>{PLANES.map(p => <button type="button" key={p} aria-pressed={p === plane} onClick={() => pick(p)}>45° {planeName(p, north)}</button>)}</div><Btn onClick={ui.close}>Cancel</Btn></>;
}

const VALVES: [ValveType, string][] = [['globe', 'Globe'], ['angle', 'Angle'], ['ball', 'Ball'], ['check', 'Check'], ['gate', 'Gate'], ['butterfly', 'Butterfly'], ['solenoid', 'Solenoid'], ['regulator', 'Regulator'], ['expansion', 'Expansion'], ['relief', 'Relief'], ['strainer', 'Strainer'], ['other', 'Other']];
const WHAT: Record<Part['kind'], string> = {auto: 'Work it out from the pipe', open: 'Open end', cap: 'Cap', joint: 'Straight joint', union: 'Union', reducer: 'Reducer', flange: 'Flange', valve: 'Valve', equipment: 'Equipment', outlet: 'Branch outlet'};
const OUTLETS: ['olet' | 'stub', string][] = [['olet', 'Branch outlet (weld-on)'], ['stub', 'Stub-in']];
const FITS: Record<Shape | 'insert', Part['kind'][]> = {end: ['open', 'cap', 'flange', 'valve', 'equipment', 'auto'], straight: ['auto', 'joint', 'reducer', 'union', 'flange', 'valve', 'equipment'], bend: ['auto', 'valve', 'equipment'], branch: ['auto', 'outlet', 'equipment'], loose: ['auto', 'equipment'], insert: ['valve', 'flange', 'reducer', 'union', 'joint']};
/** A pipe that runs straight through in one piece, with a branch on it. */
const oneHeader = (iso: Iso, id: string) => { const h = branchAt(armsAt(iso, id))?.header; return !!h && h[0].size === h[1].size && h[0].run.sch === h[1].run.sch; };
type Draft = {style: 'olet' | 'stub' | null; kind: Part['kind'] | null; table?: string; shape: 'conc' | 'ecc'; flat: 'top' | 'bottom' | null; cls: '150' | '300' | null; valve: ValveType | null; ends: 'bw' | 'sw' | 'thd' | 'flanged'; name: string};
/** Only what fits the shape of the pipe is offered. */
export function PartSheet({title, iso, node, joint: given, shape, done}: {/** of the pipe, when there is no point yet */ joint?: Joint; title: string; iso: Iso; node?: Node; shape: Shape | 'insert'; done: (p: Part) => void}) {
  const ui = useUi(), was = node?.part as (Part & Partial<Draft>) | undefined, joint = (node ? armsAt(iso, node.id)[0]?.joint : given) ?? 'bw', kinds = FITS[shape].filter(k => k !== 'union' || joint !== 'bw' || node?.part.kind === 'union').filter(k => k !== 'outlet' || node?.part.kind === 'outlet' || !!node && oneHeader(iso, node.id));
  const [d, setD] = useState<Draft>({style: was?.style ?? null, kind: was?.kind ?? null, table: was?.table, shape: was?.shape ?? 'conc', flat: was?.flat ?? null, cls: was?.cls ?? null, valve: was?.valve ?? (shape === 'bend' ? 'angle' : null), ends: was?.ends ?? joint, name: was?.name ?? ''}), up = (p: Partial<Draft>) => setD(o => ({...o, table: undefined, ...p}));
  const part = ((): Part | null => { const table = d.table ? {table: d.table} : {}, keep = was && was.kind === d.kind ? was as Record<string, unknown> : {}, /** Carried over so setNodeSaid can clear it, and say so, when it is not the same part now. */ own = (k: 'length' | 'take' | 'takes') => keep[k] != null ? {[k]: keep[k]} : {};
    switch (d.kind) { case null: return null; case 'auto': return {kind: 'auto', ...table}; case 'open': return {kind: 'open'}; case 'joint': return {kind: 'joint', ...table}; case 'cap': return {kind: 'cap', ...table}; case 'union': return {kind: 'union', ...table, ...own('length')};
      case 'reducer': return {kind: 'reducer', shape: d.shape, ...table, ...(d.shape === 'ecc' && d.flat ? {flat: d.flat} : {})}; case 'flange': return d.cls ? {kind: 'flange', cls: d.cls, pair: shape !== 'end', ...table, ...own('take'), ...own('takes')} : null; case 'outlet': return d.style ? {kind: 'outlet', style: d.style, take: '', ...own('take')} : null;
      case 'valve': return d.valve && (d.ends !== 'flanged' || d.cls) ? {kind: 'valve', valve: d.valve, ends: d.ends, length: '', ...own('length'), ...(d.ends === 'flanged' ? {cls: d.cls!, ...table, ...own('take'), ...own('takes')} : {})} : null; case 'equipment': return d.name.trim() ? {kind: 'equipment', name: d.name.trim().slice(0, 200)} : null; } })();
  const tables = node && part ? tablesFor(setNode(iso, node.id, {part: {...part, ...('table' in part ? {table: undefined} : {})} as Part}), node.id) : [], why = d.kind === 'flange' ? 'Pick the class.' : d.kind === 'valve' ? d.valve ? 'Pick the flange class.' : 'Pick the kind of valve.' : d.kind === 'equipment' ? 'Give it a name.' : 'Pick what is here.';
  const cls = <Chips<'150' | '300'> label="Flange class" value={d.cls} options={[['150', 'Class 150'], ['300', 'Class 300']]} onPick={cls => up({cls})} />;
  return <><h2>{title}</h2><div className="wrapseg" role="group" aria-label="What it is">{kinds.flatMap(k => k === 'outlet' ? OUTLETS.map(([style, name]) => <button type="button" key={style} aria-pressed={d.kind === 'outlet' && d.style === style} onClick={() => up({kind: 'outlet', style})}>{name}</button>) : <button type="button" key={k} aria-pressed={k === d.kind} onClick={() => up({kind: k})}>{k === 'flange' ? shape === 'end' ? 'One flange' : 'Bolted flanges' : WHAT[k]}</button>)}</div>{d.kind === 'outlet' && <p className="small">The pipe runs straight through in one piece and the branch is welded onto its side.</p>}
    {d.kind === 'flange' && cls}{d.kind === 'reducer' && <><Seg label="Shape" value={d.shape} options={[['conc', 'Concentric'], ['ecc', 'Eccentric']]} onPick={shape => up({shape})} />{d.shape === 'ecc' && <Chips<'top' | 'bottom'> label="Flat side" value={d.flat} options={[['top', 'Flat side up'], ['bottom', 'Flat side down']]} onPick={flat => up({flat})} />}</>}
    {d.kind === 'valve' && <><h3>Kind of valve</h3><Chips label="Kind of valve" value={d.valve} options={shape === 'insert' || shape === 'straight' ? VALVES.filter(v => v[0] !== 'angle') : VALVES} onPick={valve => up({valve})} /><h3>Ends</h3><Chips<Draft['ends']> label="Ends" value={d.ends} options={[...JOINTS, ['flanged', 'Flanged']]} onPick={ends => up({ends})} />{d.ends === 'flanged' && cls}</>}
    {d.kind === 'equipment' && <Text label="What it is" required value={d.name} onChange={name => setD(o => ({...o, name}))} placeholder="Such as Evaporator 3, liquid in" />}
    {tables.length > 0 && <Pick label="Which one" value={d.table ?? ''} none="The usual one" options={tables.map(t => [t.id, fittingName(t)])} onChange={t => setD(o => ({...o, table: t || undefined}))} />}
    {part === null && d.kind && <p className="small muted">{why}</p>}<div className="stickbar"><Btn onClick={ui.close}>Cancel</Btn><Btn main disabled={!part} onClick={() => { ui.close(); done(part!); }}>Use this</Btn></div></>;
}

/** Typed from the weld procedure and the job. There is no figure here to start from. */
export function GapsSheet({iso, set}: {iso: Iso; set: (d: Iso) => void}) {
  const ui = useUi(), put = (k: keyof Iso['gaps']) => (v: string) => { const next = {...iso, gaps: {...iso.gaps, [k]: v.trim()}}; if (v.trim() !== (iso.gaps[k] ?? '')) set(next); ui.open(<GapsSheet iso={next} set={set} />); };
  return <><h2>Weld gaps and gaskets</h2><p className="small">For this drawing only. Take them from the weld procedure and the job.</p><NumField label="Root gap at butt welds" kind="len" value={iso.gaps.bw} show={inchMark(iso.gaps.bw)} onChange={put('bw')} /><NumField label="Gap in the socket at socket welds" kind="len" value={iso.gaps.sw} show={inchMark(iso.gaps.sw)} onChange={put('sw')} /><NumField label="Gasket thickness at bolted flanges" kind="len" value={iso.gaps.gasket ?? ''} show={inchMark(iso.gaps.gasket ?? '')} onChange={put('gasket')} /><Btn main onClick={ui.close}>Done</Btn></>;
}

export function ProblemSheet({iso, t, worked, pick, gaps}: {iso: Iso; t: Trouble; worked: Worked; pick: (p: Picked) => void; gaps: () => void}) {
  const ui = useUi(), line = (p: Trouble['problems'][number], i: number) => { const r = p.run && iso.runs.find(x => x.id === p.run), name = r && runName(worked, r.id), n = p.node && iso.nodes.find(x => x.id === p.node), sub = r ? /^Run [^.]* has no length/.test(p.text) ? `${r.size}" ${schedule(r.sch)}` : `${name ?? 'Fitting to fitting'}, ${r.size}" ${schedule(r.sch)}` : n ? [worked.fitted.get(n.id)?.name, n.tag].filter(Boolean).join(' · ') : '';
    return r || n ? <Row key={i} title={p.text} sub={`${sub}. Tap to go to it`} onClick={() => { ui.close(); pick(r ? {kind: 'run', id: r.id} : {kind: 'node', id: (n as Node).id}); }} /> : /\bgaps?\b|gasket/i.test(p.text) ? <Row key={i} title={p.text} sub="Tap to enter it" onClick={gaps} /> : <div key={i} className="row still"><span className="row-t">{p.text}</span></div>; };
  const stop = t.problems.filter(p => p.level === 'stop'), look = t.problems.filter(p => p.level === 'check');
  return <><h2>{t.short}</h2>{!t.problems.length && <Empty>{iso.runs.length ? 'Every piece has a cut length. Measure before you cut.' : 'Draw some pipe first.'}</Empty>}{stop.length > 0 && <Section title="Missing or wrong">{stop.map(line)}</Section>}{look.length > 0 && <Section title="To check">{look.map(line)}</Section>}<Btn onClick={ui.close}>Close</Btn></>;
}
