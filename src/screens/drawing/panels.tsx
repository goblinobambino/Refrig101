/** What shows along the bottom when something is picked: the run, the point, a note, or an empty place. */
import type {ReactNode} from 'react';
import {holdTaps, Text, Btn, Pair, useLengthPad, useUi} from '../../ui/kit';
import {len} from '../../ui/format';
import {getSettings} from '../../ui/settings';
import {calc} from '../../domain/engine';
import {addNote, insertPart, removeNode, removeRun, setNodeSaid, setNote, setRunSaid, type Edit} from '../../domain/iso/edit';
import {armsAt, branchAt, nameOf, outletTakeLabel, pieceOf, valveLengthLabel} from '../../domain/iso/engine';
import {inchMark} from '../../domain/iso/render';
import {FITTINGS} from '../../data/tables';
import type {Iso, Node, Run, V3, Worked} from '../../domain/iso/types';
import {useState} from 'react';
import {Tool} from './Frame';
import {JOINT, onRun, reverseFlow, schedule, shapeAt} from './iso';
import {PartSheet, PenSheet} from './sheets';
import {measureTo, runName, unmeasured} from './words';

export type Picked = {kind: 'node' | 'note' | 'start'; id: string} | {kind: 'run'; id: string; /** how far along it the finger came down */ t?: number; /** every part of the one pipe it belongs to */ whole?: boolean} | {kind: 'here'; id: ''; at: V3};
/** The keypad says where to measure to, so a message that is still up must not lie over it. */
export const usePad = (): ReturnType<typeof useLengthPad> => { const ui = useUi(), pad = useLengthPad(); return (...a) => { ui.toast(''); pad(...a); }; };
const BARE = /^[\d.]+$/;
type Common = {iso: Iso; worked: Worked; set: (d: Iso) => void; /** makes a change and says what it has to say; false when it was refused */ did: (e: Edit) => boolean; pick: (p: Picked | null) => void};
const Panel = ({name, title, sub, close, children}: {name: string; title: ReactNode; sub?: ReactNode; close: () => void; children: ReactNode}) => <div className="edpanel" role="region" aria-label={name}><div className="head"><p>{title}{sub && <small>{sub}</small>}</p><Tool label="Close this" onClick={() => { holdTaps(); close(); }}>Done</Tool></div>{children}</div>;

export function RunPanel({iso, id, worked, did, pick, t, whole, gaps, brief}: Common & {/** the whole pipe, in all its parts */ whole?: boolean; gaps: () => void; id: string; /** how far along it was tapped */ t?: number; /** only the length, straight after drawing */ brief?: boolean}) {
  const ui = useUi(), pad = usePad(), r = iso.runs.find(x => x.id === id)!, at = iso.runs.indexOf(r), p = pieceOf(worked, id), parts = whole && p?.runs && p.runs.length > 1 ? p.runs.map(x => iso.runs.find(r => r.id === x)!) : null, close_ = worked.direct.get(id), name = parts ? `Run ${p!.mark}` : runName(worked, id) ?? 'This run', left = unmeasured(iso).filter(x => x.id !== id), typed = r.length.trim();
  const enter = (id: string) => (v: string) => { const n = v.trim() ? calc.parseLen(v) : null; if (v.trim() && !(n! > 0)) return ui.toast('A length has to be more than zero.'); did(setRunSaid(iso, id, {length: v.trim()})); };
  const box = (r: Run, name: string, typed = r.length.trim(), nice = typed ? calc.parseLen(typed) : null) => <Tool key={r.id} grow main={!typed} label={`Length, ${name.toLowerCase()}: ${inchMark(typed) || 'not entered'}. Change`} onClick={() => pad(`${name}, centre to centre`, r.length, enter(r.id), measureTo(iso, worked, r.id).join(' '))}><span>{inchMark(typed) || `Enter length${brief && p ? ` of ${name.toLowerCase()}` : ''}`}{typed && nice != null && (/mm$/.test(typed) !== (getSettings().units === 'mm') || BARE.test(typed) && nice >= 12) && <small>{len(nice)}</small>}{parts && <small>{name.replace(/^.*, p/, 'P')}</small>}</span></Tool>, field = box(r, name);
  const change = (x: Partial<Run>) => { let now = iso; const said: string[] = []; for (const q of parts ?? [r]) { const e = setRunSaid(now, q.id, x); now = e.iso; for (const s of e.said) if (!said.includes(s)) said.push(s); } did({iso: now, said}); };
  const next = left.length > 0 && (typed || r.direct) && <Tool onClick={() => pick({kind: 'run', id: (left.find(x => iso.runs.indexOf(x) > at) ?? left[0]).id})}><span>Next<small>{left.length} to measure</small></span></Tool>;
  if (brief) return <div className="edpanel" role="region" aria-label="The run just drawn"><div className="ed-row">{field}<Tool label="Leave it for later" onClick={() => { holdTaps(); pick(null); }}>Later</Tool></div></div>;
  return <Panel name={name} close={() => pick(null)} title={`${close_ ? 'Fitting to fitting' : name}: ${r.size}" ${schedule(r.sch)}, ${JOINT[r.joint].toLowerCase()}`} sub={close_ ? close_.centre != null ? <><b>{len(close_.centre)} centre to centre</b>, worked out. No pipe to cut.</> : close_.why : p?.cut != null ? <b>Cut {len(p.cut)}</b> : p?.why}>
    {parts ? <div className="acts">{parts.map(x => box(x, runName(worked, x.id)!))}</div> : (!r.direct || next) && <div className="ed-row">{!r.direct && field}{next}</div>}
    <div className="acts">{/\bgaps?\b|gasket/i.test(p?.why ?? close_?.why ?? '') && <Tool main={!!typed} onClick={gaps}>Enter gap</Tool>}<Tool onClick={() => ui.open(<PenSheet title={name} pen={r} run={r} done={change} />)}>Size, weld</Tool>{!parts && <><Tool onClick={() => ui.open(<PartSheet title="Put in this run" iso={iso} joint={r.joint} shape="insert" done={part => { const e = insertPart(iso, id, part, onRun(iso, r, t ?? .5) ?? undefined); if (did(e) && e.node) pick({kind: 'node', id: e.node}); }} />)}>Add a part</Tool><Tool danger onClick={() => { if (did(removeRun(iso, id))) { holdTaps(); pick(null); } }}>Delete</Tool></>}</div></Panel>;
}
/** The sizes the tables do not have, which the person measures. Asked for only where they are used, and never filled in for them. */
function Measures({iso, n, worked, did}: {iso: Iso; n: Node; worked: Worked; did: (e: Edit) => boolean}) {
  const pad = usePad(), p = n.part, arms = armsAt(iso, n.id), put = (part: object) => did(setNodeSaid(iso, n.id, {part: part as Node['part']}));
  const box = (key: string, label: string, value: string, save: (v: string) => void) => <div className="ed-row" key={key}><Tool grow main={!value} label={`${label}: ${inchMark(value) || 'not entered'}. Change`} onClick={() => pad(label, value, v => save(v.trim()))}><span>{inchMark(value) || 'Measure and enter'}<small>{label}</small></span></Tool></div>;
  // a flange figure belongs to the pipe it was measured on, so there is one box for each side that has no table figure
  const f = p.kind === 'flange' || p.kind === 'valve' && p.ends === 'flanged' ? p : null, neck = (a: typeof arms[number]) => f?.table ? FITTINGS.find(t => t.id === f.table)?.drawing === 'fl-wn' : a.joint === 'bw', need = arms.filter(a => !neck(a)), /** the single figure of an older drawing, where it can only mean this */ old = (a: typeof arms[number]) => f?.take && !neck(a) && need.every(x => x.joint === a.joint) ? f.take : '', now = (a: typeof arms[number]) => f?.takes?.[a.run.id] || old(a);
  const keep = (id: string, v: string) => { const {take: _, takes: __, ...rest} = f!, all = Object.fromEntries(arms.map(a => [a.run.id, a.run.id === id ? v : now(a)]).filter(x => x[1])); put(Object.keys(all).length ? {...rest, takes: all} : rest); };
  return <>{p.kind === 'valve' && box('length', `Valve length, ${valveLengthLabel(p)}`, p.length, v => put({...p, length: v}))}{p.kind === 'union' && (p.length || !arms.some(a => a.joint === 'thd')) && box('length', 'Union, tightened, as measured', p.length ?? '', v => { const {length: _, ...rest} = p; put(v ? {...p, length: v} : rest); })}
    {p.kind === 'outlet' && box('take', `Takeoff, ${outletTakeLabel(p.style, branchAt(arms)?.branch.joint ?? 'bw')}`, p.take, v => put({...p, take: v}))}
    {f && arms.filter(a => !neck(a) || now(a)).map(a => box(a.run.id, `${runName(worked, a.run.id) ?? 'Fitting to fitting'} side, ${a.size}": gasket face to end of pipe, as measured`, now(a), v => keep(a.run.id, v)))}</>;
}
function TagSheet({n, save}: {n: Node; save: (tag: string) => void}) { const ui = useUi(), [t, setT] = useState(n.tag ?? ''); return <form onSubmit={e => { e.preventDefault(); ui.close(); save(t.trim().slice(0, 200)); }}><h2>Tag at this point</h2><Text label="Tag" value={t} onChange={setT} hint="Such as a valve number or what it connects to" /><Pair><Btn onClick={ui.close}>Cancel</Btn><Btn main type="submit">Save</Btn></Pair></form>; }
export function NodePanel({iso, id, worked, set, did, pick, draw}: Common & {id: string; draw: (at: V3) => void}) {
  const ui = useUi(), n = iso.nodes.find(x => x.id === id)!, f = worked.fitted.get(id), shape = shapeAt(iso, id);
  return <Panel name="This point" close={() => pick(null)} title={<>{f?.name || nameOf(iso, id)}{n.tag && ` · ${n.tag}`}</>} sub={f?.problem && !/^Enter the length/.test(f.problem) ? f.problem : undefined}>
    <Measures iso={iso} n={n} worked={worked} did={did} />
    <div className="acts"><Tool onClick={() => ui.open(<PartSheet title="What is here" iso={iso} node={n} shape={shape} done={part => did(setNodeSaid(iso, id, {part}))} />)}>Change</Tool><Tool onClick={() => draw(n.at)}>Draw here</Tool><Tool onClick={() => ui.open(<TagSheet n={n} save={tag => did(setNodeSaid(iso, id, {tag: tag || undefined}))} />)}>{n.tag ? 'Edit tag' : 'Tag'}</Tool>
      {n.part.kind === 'valve' && <Tool onClick={() => set(reverseFlow(iso, id))}>Turn flow</Tool>}<Tool danger onClick={() => { if (did(removeNode(iso, id))) { holdTaps(); pick(null); } }}>Delete</Tool></div></Panel>;
}

export function TextSheet({title, start = '', save, remove}: {title: string; start?: string; save: (t: string) => void; remove?: () => void}) {
  const ui = useUi(), [t, setT] = useState(start);
  return <form onSubmit={e => { e.preventDefault(); ui.close(); save(t.trim().slice(0, 2000)); }}><h2>{title}</h2><Text label="Text" area value={t} onChange={setT} /><Pair><Btn onClick={ui.close}>Cancel</Btn><Btn main type="submit" disabled={!t.trim()}>Save</Btn></Pair>{remove && <Btn danger onClick={() => { ui.close(); remove(); }}>Delete</Btn>}</form>;
}
export function NotePanel({iso, id, set, close}: {iso: Iso; id: string; set: (d: Iso) => void; close: () => void}) {
  const ui = useUi(), n = iso.notes.find(x => x.id === id)!;
  return <Panel name="Note" title={n.text} sub="Note" close={close}><div className="acts"><Tool onClick={() => ui.open(<TextSheet title="Edit note" start={n.text} save={t => set(setNote(iso, id, t))} />)}>Edit</Tool><Tool danger onClick={() => { holdTaps(); close(); set(setNote(iso, id, '')); }}>Delete</Tool></div></Panel>;
}
/** An empty place was tapped. Nothing is made until one of these is pressed. */
export function HerePanel({iso, at, set, close, start}: {iso: Iso; at: V3; set: (d: Iso) => void; close: () => void; start: () => void}) {
  const ui = useUi();
  return <Panel name="Empty place" title="Nothing here yet" close={close}><div className="acts"><Tool onClick={start}>Start a line here</Tool><Tool onClick={() => ui.open(<TextSheet title="New note" save={t => { close(); set(addNote(iso, at, t)); }} />)}>Add a note here</Tool></div></Panel>;
}
