/** What shows along the bottom when something is picked: the run, the point, a note, or an empty place. */
import type {ReactNode} from 'react';
import {NumField, Text, Btn, Pair, useLengthPad, useUi} from '../../ui/kit';
import {len} from '../../ui/format';
import {calc} from '../../domain/engine';
import {addNote, insertPart, removeNode, removeRun, setNode, setNote, setRun, type Edit} from '../../domain/iso/edit';
import {nameOf, valveLengthLabel} from '../../domain/iso/engine';
import type {Iso, Node, V3, Worked} from '../../domain/iso/types';
import {useState} from 'react';
import {Tool} from './Frame';
import {JOINT, onRun, reverseFlow, schedule, shapeAt} from './iso';
import {PartSheet, PenSheet} from './sheets';
import {unmeasured} from './words';

export type Picked = {kind: 'node' | 'note' | 'start'; id: string} | {kind: 'run'; id: string; /** how far along it the finger came down */ t?: number} | {kind: 'here'; id: ''; at: V3};
type Common = {iso: Iso; worked: Worked; set: (d: Iso) => void; /** makes a change and says what it has to say; false when it was refused */ did: (e: Edit) => boolean; pick: (p: Picked | null) => void};
const Panel = ({name, title, sub, close, children}: {name: string; title: ReactNode; sub?: ReactNode; close: () => void; children: ReactNode}) => <div className="edpanel" role="region" aria-label={name}><div className="head"><p>{title}{sub && <small>{sub}</small>}</p><Tool label="Close this" onClick={close}>Done</Tool></div>{children}</div>;

export function RunPanel({iso, id, worked, set, did, pick, t, brief}: Common & {id: string; /** how far along it was tapped */ t?: number; /** only the length, straight after drawing */ brief?: boolean}) {
  const ui = useUi(), pad = useLengthPad(), r = iso.runs.find(x => x.id === id)!, at = iso.runs.indexOf(r), p = worked.pieces.find(x => x.run === id), mark = p?.mark ?? String(at + 1), left = unmeasured(iso).filter(x => x.id !== id), typed = r.length.trim(), nice = typed ? calc.parseLen(typed) : null;
  const enter = (v: string) => { const n = v.trim() ? calc.parseLen(v) : null; if (v.trim() && !(n! > 0)) return ui.toast('A length has to be more than zero.'); set(setRun(iso, id, {length: v.trim()})); };
  const field = <Tool grow main={!typed} label={`Length of run ${mark}: ${typed || 'not entered'}. Change`} onClick={() => pad(`Length of run ${mark}, centre to centre`, r.length, enter)}><span>{typed || 'Enter length'}{typed && nice != null && len(nice) !== typed && <small>{len(nice)}</small>}</span></Tool>;
  const next = left.length > 0 && typed && <Tool onClick={() => pick({kind: 'run', id: (left.find(x => iso.runs.indexOf(x) > at) ?? left[0]).id})}><span>Next<small>{left.length} to measure</small></span></Tool>;
  if (brief) return <Panel name="The run just drawn" title={`Run ${mark} drawn`} close={() => pick(null)}><div className="ed-row">{field}</div></Panel>;
  return <Panel name={`Run ${mark}`} close={() => pick(null)} title={`Run ${mark}: ${r.size}" ${schedule(r.sch)}, ${JOINT[r.joint].toLowerCase()}`} sub={p?.cut != null ? <b>Cut {len(p.cut)}</b> : p?.why}>
    <div className="ed-row">{field}{next}</div>
    <div className="acts"><Tool onClick={() => ui.open(<PenSheet title={`Run ${mark}`} pen={r} run={r} done={x => set(setRun(iso, id, x))} />)}>Size, weld</Tool><Tool onClick={() => ui.open(<PartSheet title="Put in this run" iso={iso} shape="insert" done={part => { const e = insertPart(iso, id, part, onRun(iso, r, t ?? .5) ?? undefined); if (did(e) && e.node) pick({kind: 'node', id: e.node}); }} />)}>Add a part</Tool><Tool danger onClick={() => { if (did(removeRun(iso, id))) pick(null); }}>Delete</Tool></div></Panel>;
}
/** The sizes the tables do not have, which the person measures. Asked for only where they are used, and never filled in for them. */
function Measures({iso, n, set}: {iso: Iso; n: Node; set: (d: Iso) => void}) {
  const p = n.part, joints = new Set(iso.runs.filter(r => r.a === n.id || r.b === n.id).map(r => r.joint)), put = (x: object) => set(setNode(iso, n.id, {part: {...p, ...x} as Node['part']})), box = (label: string, value: string, k: 'length' | 'take', gone: string | undefined) => <NumField key={k} label={label} kind="len" value={value} placeholder="Measure and enter" onChange={v => put({[k]: v.trim() || gone})} />;
  const flanged = p.kind === 'flange' || p.kind === 'valve' && p.ends === 'flanged', neck = flanged && ((p as {table?: string}).table ? /^fl-wn/.test((p as {table?: string}).table!) : ![...joints].some(j => j !== 'bw'));
  return <>{p.kind === 'valve' && box(`Valve length, ${valveLengthLabel(p)}`, p.length, 'length', '')}{p.kind === 'union' && (p.length || !joints.has('thd')) ? box('Union, tightened, as measured', p.length ?? '', 'length', undefined) : null}{flanged && (!neck || (p as {take?: string}).take) ? box('Gasket face to end of pipe, as measured', (p as {take?: string}).take ?? '', 'take', undefined) : null}</>;
}
function TagSheet({n, save}: {n: Node; save: (tag: string) => void}) { const ui = useUi(), [t, setT] = useState(n.tag ?? ''); return <form onSubmit={e => { e.preventDefault(); ui.close(); save(t.trim().slice(0, 200)); }}><h2>Tag at this point</h2><Text label="Tag" value={t} onChange={setT} hint="Such as a valve number or what it connects to" /><Pair><Btn onClick={ui.close}>Cancel</Btn><Btn main type="submit">Save</Btn></Pair></form>; }
export function NodePanel({iso, id, worked, set, did, pick, draw}: Common & {id: string; draw: (at: V3) => void}) {
  const ui = useUi(), n = iso.nodes.find(x => x.id === id)!, f = worked.fitted.get(id), shape = shapeAt(iso, id);
  return <Panel name="This point" close={() => pick(null)} title={<>{f?.name || nameOf(iso, id)}{n.tag && ` · ${n.tag}`}</>} sub={f?.problem}>
    <Measures iso={iso} n={n} set={set} />
    <div className="acts"><Tool onClick={() => ui.open(<PartSheet title="What is here" iso={iso} node={n} shape={shape} done={part => set(setNode(iso, id, {part}))} />)}>Change</Tool><Tool onClick={() => draw(n.at)}>Draw from here</Tool><Tool onClick={() => ui.open(<TagSheet n={n} save={tag => set(setNode(iso, id, {tag: tag || undefined}))} />)}>{n.tag ? 'Edit tag' : 'Tag'}</Tool>
      {n.part.kind === 'valve' && <Tool onClick={() => set(reverseFlow(iso, id))}>Reverse flow</Tool>}<Tool danger onClick={() => { if (did(removeNode(iso, id))) pick(null); }}>Delete</Tool></div></Panel>;
}

export function TextSheet({title, start = '', save, remove}: {title: string; start?: string; save: (t: string) => void; remove?: () => void}) {
  const ui = useUi(), [t, setT] = useState(start);
  return <form onSubmit={e => { e.preventDefault(); ui.close(); save(t.trim().slice(0, 2000)); }}><h2>{title}</h2><Text label="Text" area value={t} onChange={setT} /><Pair><Btn onClick={ui.close}>Cancel</Btn><Btn main type="submit" disabled={!t.trim()}>Save</Btn></Pair>{remove && <Btn danger onClick={() => { ui.close(); remove(); }}>Delete</Btn>}</form>;
}
export function NotePanel({iso, id, set, close}: {iso: Iso; id: string; set: (d: Iso) => void; close: () => void}) {
  const ui = useUi(), n = iso.notes.find(x => x.id === id)!;
  return <Panel name="Note" title={n.text} sub="Note" close={close}><div className="acts"><Tool onClick={() => ui.open(<TextSheet title="Edit note" start={n.text} save={t => set(setNote(iso, id, t))} />)}>Edit</Tool><Tool danger onClick={() => { close(); set(setNote(iso, id, '')); }}>Delete</Tool></div></Panel>;
}
/** An empty place was tapped. Nothing is made until one of these is pressed. */
export function HerePanel({iso, at, set, close, start}: {iso: Iso; at: V3; set: (d: Iso) => void; close: () => void; start: () => void}) {
  const ui = useUi();
  return <Panel name="Empty place" title="Nothing here yet" close={close}><div className="acts"><Tool onClick={start}>Start a line here</Tool><Tool onClick={() => ui.open(<TextSheet title="New note" save={t => { close(); set(addNote(iso, at, t)); }} />)}>Add a note here</Tool></div></Panel>;
}
