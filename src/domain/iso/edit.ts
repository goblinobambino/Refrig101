/**
 * The changes a person can make to a pipe drawing. Pure: the drawing passed in is never altered, a new one comes back.
 * A change that cannot be made returns the very same drawing with the reason in `said`, so it is never an undo step.
 */
import {calc} from '../engine';
import {PIPE, SIZES} from '../../data/tables';
import {armsAt, between, branchAt, partName} from './engine';
import type {Drawing, Iso, Node, Part, Run, Sketch, TitleBlock, V3} from './types';

/** `said` is for the person: what else happened, or why nothing did. */
export type Edit = {iso: Iso; said: string[]; /** the run or point made, or the one left after joining */ run?: string; node?: string; /** a measured run became two. Both are blank until `setSplit` is called */ split?: Split; /** the second one, when new pipe joins two measured runs */ alsoSplit?: Split};
/** What was typed for the whole run, its two parts in order, and the point between them. */
export type Split = {total: string; runs: [string, string]; node: string};
export type RunSpec = Pick<Run, 'size' | 'sch' | 'joint'> & Partial<Pick<Run, 'length' | 'weld' | 'broken' | 'direct'>>;
const no = (iso: Iso, why: string): Edit => ({iso, said: [why]});
const same = (a: V3, b: V3) => a.every((v, i) => v === b[i]);
const grid = (p: V3): V3 => p.map(v => Math.round(v) + 0) as V3;
/** Next free name. Counts up from the highest, so the same steps always give the same drawing. */
const fresh = (list: {id: string}[], letter: string) => letter + (Math.max(0, ...list.map(x => +(new RegExp(`^${letter}(\\d{1,9})$`).exec(x.id)?.[1] ?? 0))) + 1);
const pos = (iso: Iso, id: string) => iso.nodes.find(n => n.id === id)?.at;
const onRun = (iso: Iso, p: V3) => iso.runs.find(r => { const a = pos(iso, r.a), b = pos(iso, r.b); return !!a && !!b && between(p, a, b); });
const nodeAt = (iso: Iso, p: V3) => iso.nodes.find(n => same(n.at, p));
const known = (r: Partial<RunSpec>) => { if (r.size !== undefined && !SIZES.includes(r.size)) throw new Error(`Unknown pipe size ${r.size}`); };
const CLEARED = 'That run is now two, so its typed length was cleared. Enter a length for each part.';

const BLANK: TitleBlock = {job: '', drawing: '', line: '', service: '', by: '', date: '', rev: '', notes: ''};
export const newIso = (title: Partial<TitleBlock> = {}): Iso => ({v: 1, kind: 'iso', nodes: [], runs: [], notes: [], north: 0, gaps: {bw: '', sw: ''}, title: {...BLANK, ...title}});

/** A figure measured at a flange belongs to one run. When that run gets another name at this point, or goes, the figure goes with it. */
function rename(iso: Iso, nodeId: string, from: string, to: string | null): Iso {
  const n = iso.nodes.find(x => x.id === nodeId), p = n?.part; if (!p || !('takes' in p) || !p.takes || !(from in p.takes)) return iso; const {[from]: fig, ...rest} = p.takes, takes = to ? {...rest, [to]: fig} : rest;
  const {takes: _, ...bare} = p; return {...iso, nodes: iso.nodes.map(x => x === n ? {...x, part: (Object.keys(takes).length ? {...bare, takes} : bare) as Part} : x)};
}
/** Puts a point in a run. The first part keeps the name and place of the run, so cut marks before it do not change. */
function split(iso: Iso, run: Run, at: V3, part: Part): {iso: Iso; node: string; said: string[]; split?: Split} {
  const node: Node = {id: fresh(iso.nodes, 'n'), at, part}, second: Run = {...run, id: fresh(iso.runs, 'r'), a: node.id, length: ''};
  const now = rename(iso, run.b, run.id, second.id); // the far end of the run is now the second part
  return {node: node.id, ...(run.length.trim() && !run.direct ? {split: {total: run.length, runs: [run.id, second.id], node: node.id}} : {}), said: [...(run.length.trim() ? [CLEARED] : []), ...(run.direct ? ['Both parts are still marked fitting to fitting, no pipe.'] : [])], iso: {...now, nodes: [...now.nodes, node], runs: [...iso.runs.map(r => r.id === run.id ? {...r, b: node.id, length: ''} : r), second]}};
}
/** Draws pipe between two places. Joins a point already there, and splits a run when an end lands on the middle of it. */
export function addRun(iso: Iso, from: string | V3, to: string | V3, spec: RunSpec): Edit {
  known(spec); const place = (x: string | V3) => typeof x === 'string' ? pos(iso, x) : grid(x), a = place(from), b = place(to);
  if (!a || !b) return no(iso, 'That point is no longer on the drawing.'); if (same(a, b)) return no(iso, 'Start and end are the same point.');
  const dir = b.map((v, i) => v - a[i]) as V3, twin = iso.runs.some(r => { const p = pos(iso, r.a), q = pos(iso, r.b); if (!p || !q) return false; if ((same(p, a) && same(q, b)) || (same(p, b) && same(q, a))) return true;
    const d = q.map((v, i) => v - p[i]), flat = [[0, 1], [1, 2], [0, 2]].every(([i, j]) => d[i] * dir[j] === d[j] * dir[i]); return flat && (between(p, a, b) || between(q, a, b) || between(a, p, q) || between(b, p, q)); });
  if (twin) return no(iso, 'There is already pipe along there.');
  let now = iso; const said: string[] = [], cut: Split[] = [];
  const end = (x: string | V3, p: V3): string => { const n = typeof x === 'string' ? now.nodes.find(k => k.id === x)! : nodeAt(now, p);
    if (n) { if (n.part.kind === 'open' && armsAt(now, n.id).length) { now = {...now, nodes: now.nodes.map(k => k.id === n.id ? {...k, part: {kind: 'auto'}} : k)}; said.push('The open end there is now joined, so the fitting is worked out from the pipe.'); } return n.id; }
    const r = onRun(now, p); if (r) { const s = split(now, r, p, {kind: 'auto'}); now = s.iso; if (s.split) cut.push(s.split); for (const w of s.said) if (!said.includes(w)) said.push(w); return s.node; }
    const made: Node = {id: fresh(now.nodes, 'n'), at: p, part: {kind: 'auto'}}; now = {...now, nodes: [...now.nodes, made]}; return made.id; };
  const A = end(from, a), B = end(to, b), run: Run = {length: '', ...spec, id: fresh(now.runs, 'r'), a: A, b: B};
  return {iso: {...now, runs: [...now.runs, run]}, said, run: run.id, node: B, ...(cut[0] ? {split: cut[0]} : {}), ...(cut[1] ? {alsoSplit: cut[1]} : {})};
}
/** Typed lengths stay: they are what was measured, whatever the drawing looks like. */
export function moveNode(iso: Iso, id: string, to: V3): Edit {
  const at = grid(to), was = pos(iso, id); if (!was) return no(iso, 'That point is no longer on the drawing.'); if (same(was, at)) return {iso, said: [], node: id};
  if (nodeAt(iso, at)) return no(iso, 'There is already a point there.'); if (iso.runs.some(r => { if (r.a === id || r.b === id) return false; const a = pos(iso, r.a), b = pos(iso, r.b); return !!a && !!b && between(at, a, b); })) return no(iso, 'That spot is on another pipe. To join it, draw a run to it.');
  return {iso: {...iso, nodes: iso.nodes.map(n => n.id === id ? {...n, at} : n)}, said: iso.runs.some(r => (r.a === id || r.b === id) && r.length.trim()) ? ['Typed lengths were kept. Change them if the pipe itself is different.'] : [], node: id};
}
export function removeRun(iso: Iso, id: string): Edit {
  const run = iso.runs.find(r => r.id === id); if (!run) return no(iso, 'That run is no longer on the drawing.');
  const runs = iso.runs.filter(r => r.id !== id), uses = (n: string) => runs.filter(r => r.a === n || r.b === n).length, at = [run.a, run.b], off = at.reduce((d, n) => rename(d, n, id, null), iso);
  const now: Iso = {...off, runs, nodes: off.nodes.filter(n => !at.includes(n.id) || uses(n.id)).map(n => at.includes(n.id) && n.part.kind === 'outlet' && uses(n.id) < 3 ? {...n, part: {kind: 'auto'}} : n)};
  const left = [run.a, run.b].some(n => { const arms = armsAt(now, n); return arms.length === 2 && now.nodes.find(x => x.id === n)!.part.kind === 'auto' && mergeable(now, n) === null; });
  return {iso: now, said: left ? ['The point where it joined is still there and counts as a joint. Remove that point to make it one pipe.'] : []};
}
/** Why the two runs at a point cannot become one, or null. */
function mergeable(iso: Iso, id: string): string | null { const [a, b, ...rest] = armsAt(iso, id); if (!a || !b || rest.length) return 'not two runs'; const at = pos(iso, id)!;
  if (!between(at, a.dir.map((v, i) => v + at[i]) as V3, b.dir.map((v, i) => v + at[i]) as V3)) return 'The pipe turns here, so this point has to stay. Remove one of the runs instead.';
  return a.size !== b.size || a.run.sch !== b.run.sch || a.joint !== b.joint ? 'The pipe is different on each side, so this point has to stay. Make both sides the same first.' : null; }
/** Takes a point out. Two runs in line become one again; an end goes together with its pipe. */
export function removeNode(iso: Iso, id: string): Edit {
  if (!pos(iso, id)) return no(iso, 'That point is no longer on the drawing.'); const at = iso.runs.filter(r => r.a === id || r.b === id);
  if (!at.length) return {iso: {...iso, nodes: iso.nodes.filter(n => n.id !== id)}, said: []}; if (at.length === 1) { const e = removeRun(iso, at[0].id); return {...e, said: ['The pipe to this end was removed with it.', ...e.said]}; }
  if (at.length > 2) return no(iso, `${at.length} runs meet here. Remove the branch first.`); const why = mergeable(iso, id); if (why) return no(iso, why);
  const [p, q] = at, far = q.a === id ? q.b : q.a, one: Run = {...p, a: p.a === id ? far : p.a, b: p.b === id ? far : p.b, length: ''}; if (p.weld !== q.weld) delete one.weld; if (p.broken || q.broken) one.broken = true; if (!q.direct) delete one.direct;
  const now = rename(iso, far, q.id, p.id); return {iso: {...now, nodes: now.nodes.filter(n => n.id !== id), runs: iso.runs.filter(r => r !== q).map(r => r === p ? one : r)}, run: one.id, said: p.length.trim() || q.length.trim() ? ['Two runs are now one, so their typed lengths were cleared. Enter the length of the whole run.'] : []};
}
/** Puts a valve, flange, reducer, union or joint in a run: at `at`, or as near the middle as the grid allows. */
export function insertPart(iso: Iso, runId: string, part: Part, at?: V3): Edit {
  const run = iso.runs.find(r => r.id === runId), a = run && pos(iso, run.a), b = run && pos(iso, run.b); if (!run || !a || !b) return no(iso, 'That run is no longer on the drawing.');
  if (part.kind === 'cap' || part.kind === 'open' || part.kind === 'equipment' || part.kind === 'outlet' || (part.kind === 'flange' && !part.pair) || (part.kind === 'valve' && part.valve === 'angle')) return no(iso, `${partName(part)} does not go in the middle of a straight run. Put it on a point.`);
  const d = b.map((v, i) => v - a[i]), steps = d.reduce((g, v) => { let x = g, y = Math.abs(v); while (y) [x, y] = [y, x % y]; return x; }, 0), k = Math.floor(steps / 2), spot = at ? grid(at) : a.map((v, i) => v + d[i] / (steps || 1) * k) as V3;
  if (!at && steps < 2) return no(iso, 'This run is drawn too short to put anything in it. Move one end to make it longer, then add it.'); if (!between(spot, a, b)) return no(iso, 'That spot is not on the run.'); if (nodeAt(iso, spot)) return no(iso, 'There is already a point there.');
  const s = split(iso, run, spot, part); return {iso: s.iso, node: s.node, run: run.id, ...(s.split ? {split: s.split} : {}), said: [...s.said, ...(part.kind === 'reducer' ? ['Now set the pipe size on one side of the reducer.'] : [])]};
}
/** Sets both parts of a run that was split, from its old total and the one distance typed. `of` is the part that was measured, the first if not given. The other part is what is left. */
export function setSplit(iso: Iso, s: Split, distance: string, of: string = s.runs[0]): Edit {
  const [p, q] = s.runs.map(id => iso.runs.find(r => r.id === id)); if (!p || !q || !s.runs.includes(of) || ![p, q].every(r => r.a === s.node || r.b === s.node)) return no(iso, 'Those two runs have changed since. Enter a length for each.');
  const typed = distance.trim(), all = calc.parseLen(s.total), d = calc.parseLen(typed); if (all == null || all <= 0) return no(iso, `Could not read "${s.total.trim()}" as the whole length. Enter a length for each part.`); if (d == null) return no(iso, `Could not read "${typed}" as a length. Type it again.`);
  if (d <= 0 || all - d < 1e-6) return no(iso, `The distance has to be more than zero and less than the whole length, ${s.total.trim()}.`);
  const left = all - d, parts = left * 64, rest = /m$/i.test(s.total.trim()) ? `${+(left * 25.4).toFixed(4)} mm` : Math.abs(parts - Math.round(parts)) > 1e-6 ? `${+left.toFixed(4)}` : left < 12 ? calc.fmtFrac(left, 64) : calc.fmtFtIn(left, 64);
  return {iso: {...iso, runs: iso.runs.map(r => r !== p && r !== q ? r : {...r, length: r.id === of ? typed : rest})}, said: [], run: p.id, node: s.node};
}
/** Undefined takes an optional value away. Nothing changed gives back the same drawing. */
function patched<T extends {id: string}>(list: T[], id: string, patch: Partial<T>): T[] { const o = list.find(x => x.id === id); if (!o) return list; const n = {...o, ...patch}; for (const k of Object.keys(n) as (keyof T)[]) if (n[k] === undefined) delete n[k]; return JSON.stringify(n) === JSON.stringify(o) ? list : list.map(x => x === o ? n : x); }

// A figure the person measured belongs to the thing it was measured on. When that thing becomes another one, the figure goes, and that is said.
const MEASURED = {length: {valve: 'The measured valve length was cleared, because it is not the same valve now. Measure it again.', union: 'The measured union length was cleared, because it is not the same union now. Measure it again.'}, take: 'The measured flange takeoff was cleared, because the flange or the pipe is not the same now. Measure it again.', outlet: 'The typed outlet takeoff was cleared, because the outlet or the pipe is not the same now. Measure it again.'};
type Wipe = {length?: boolean; /** every flange figure, or the one for a run */ takes?: true | string};
function wipe(part: Part, w: Wipe): {part: Part; said: string[]} {
  const said: string[] = []; let p = part;
  if (w.length) { if (p.kind === 'valve' && p.length.trim()) { p = {...p, length: ''}; said.push(MEASURED.length.valve); } else if (p.kind === 'union' && p.length?.trim()) { const {length: _, ...rest} = p; p = rest; said.push(MEASURED.length.union); } else if (p.kind === 'outlet' && p.take.trim()) { p = {...p, take: ''}; said.push(MEASURED.outlet); } }
  if (w.takes && (p.kind === 'flange' || p.kind === 'valve')) { const {take, takes, ...rest} = p, left = Object.fromEntries(Object.entries(takes ?? {}).filter(([k]) => w.takes !== true && k !== w.takes)), gone = !!take?.trim() || Object.keys(takes ?? {}).some(k => !(k in left) && takes![k].trim()); // the old single figure cannot say which side it is for, so it goes too
    if (take !== undefined || takes) p = (Object.keys(left).length ? {...rest, takes: left} : rest) as Part; if (gone) said.push(MEASURED.take); }
  return {part: p, said};
}
/** Changes a run. Figures measured on what is at its ends are cleared when the size, the joint or, at an outlet, the schedule no longer matches. */
export function setRunSaid(iso: Iso, id: string, patch: Partial<Omit<Run, 'id' | 'a' | 'b'>>): Edit {
  known(patch); const was = iso.runs.find(r => r.id === id), runs = patched<Run>(iso.runs, id, patch); if (!was || runs === iso.runs) return {iso, said: [], run: id};
  const now = runs.find(r => r.id === id)!, size = now.size !== was.size, joint = now.joint !== was.joint, sch = now.sch !== was.sch, said: string[] = []; if (!size && !joint && !sch) return {iso: {...iso, runs}, said, run: id};
  const nodes = iso.nodes.map(n => { if (n.id !== was.a && n.id !== was.b) return n; const k = n.part.kind, branch = k === 'outlet' && branchAt(armsAt(iso, n.id))?.branch.run.id === id;
    const w = wipe(n.part, {length: size || (k === 'outlet' ? sch || (joint && branch) : joint && !(n.part.kind === 'valve' && n.part.ends === 'flanged')), takes: size ? true : joint ? id : undefined}); for (const t of w.said) if (!said.includes(t)) said.push(t); return w.part === n.part ? n : {...n, part: w.part}; });
  return {iso: {...iso, runs, nodes}, said, run: id};
}
/** Changes what is at a point. Measured figures carried over from the old part are cleared when it is a different part. A figure that is new in `patch` stays. */
export function setNodeSaid(iso: Iso, id: string, patch: Partial<Omit<Node, 'id' | 'at'>>): Edit {
  const was = iso.nodes.find(n => n.id === id); if (!was) return {iso, said: [], node: id}; let said: string[] = [], use = patch; const p = was.part, q = patch.part;
  if (q) { const o = p as Record<string, unknown>, n = q as Record<string, unknown>, differs = p.kind !== q.kind || (['valve', 'ends', 'cls', 'table', 'style'] as const).some(k => o[k] !== n[k]), onlyTable = p.kind === 'valve' && q.kind === 'valve' && p.valve === q.valve && p.ends === q.ends && p.cls === q.cls;
    if (differs) { const text = (v: unknown) => typeof v === 'string' ? v.trim() : '', kept = (k: string) => !!text(n[k]) && text(n[k]) === text(o[k]), takes = (n.takes ?? {}) as Record<string, string>, before = (o.takes ?? {}) as Record<string, string>; let part = q;
      const first = wipe(part, {length: !onlyTable && (kept('length') || (q.kind === 'outlet' && kept('take')))}); part = first.part; said = first.said; const stale = Object.keys(takes).filter(k => takes[k].trim() && takes[k] === before[k]);
      if (q.kind !== 'outlet' && kept('take')) { const {take: _, ...rest} = part as Part & {take?: string}; part = rest as Part; said.push(MEASURED.take); } for (const k of stale) { const w = wipe(part, {takes: k}); part = w.part; for (const t of w.said) if (!said.includes(t)) said.push(t); } use = {...patch, part}; } }
  const nodes = patched<Node>(iso.nodes, id, use); return {iso: nodes === iso.nodes ? iso : {...iso, nodes}, said, node: id};
}
/** The same changes where there is nobody to tell. */
export const setRun = (iso: Iso, id: string, patch: Partial<Omit<Run, 'id' | 'a' | 'b'>>): Iso => setRunSaid(iso, id, patch).iso;
export const setNode = (iso: Iso, id: string, patch: Partial<Omit<Node, 'id' | 'at'>>): Iso => setNodeSaid(iso, id, patch).iso;
export const addNote = (iso: Iso, at: V3, text: string): Iso => text.trim() ? {...iso, notes: [...iso.notes, {id: fresh(iso.notes, 't'), at: grid(at), text: text.trim()}]} : iso;
/** A note emptied is a note removed. */
export const setNote = (iso: Iso, id: string, text: string): Iso => !iso.notes.some(n => n.id === id) ? iso : {...iso, notes: text.trim() ? iso.notes.map(n => n.id === id ? {...n, text: text.trim()} : n) : iso.notes.filter(n => n.id !== id)};
/** Clears out runs that go nowhere and points nothing is joined to. */
export function tidy(iso: Iso): Iso {
  const runs = iso.runs.filter(r => { const a = pos(iso, r.a), b = pos(iso, r.b); return !!a && !!b && !same(a, b); }), on = new Set(runs.flatMap(r => [r.a, r.b])), nodes = iso.nodes.filter(n => on.has(n.id));
  if (runs.length === iso.runs.length && nodes.length === iso.nodes.length) return iso;
  const clean = iso.runs.filter(r => !runs.includes(r)).reduce((d, r) => [r.a, r.b].reduce((e, n) => rename(e, n, r.id, null), d), {...iso, nodes}); return {...clean, runs};
}

// ---- reading a stored drawing. Backups come from outside the app, so nothing in one is trusted.
type Obj = Record<string, unknown>;
class Bad extends Error {}
const bad = (what: string): never => { throw new Bad(`This drawing cannot be read: ${what}.`); };
const obj = (x: unknown, w: string): Obj => x && typeof x === 'object' && !Array.isArray(x) ? x as Obj : bad(w);
const str = (x: unknown, w: string, max = 200) => { if (typeof x !== 'string' || x.length > max) bad(w); }, maybe = (x: unknown, w: string) => { if (x !== undefined) str(x, w); };
const pick = (x: unknown, of: readonly unknown[], w: string) => { if (!of.includes(x)) bad(w); }, flag = (x: unknown, w: string) => { if (x !== undefined && typeof x !== 'boolean') bad(w); };
const nums = (x: unknown, n: number, w: string, whole = false) => { if (!Array.isArray(x) || x.length !== n || !x.every(v => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 100000 && (!whole || Number.isInteger(v)))) bad(w); };
const list = (x: unknown, w: string, each: (o: Obj) => void): void => { if (!Array.isArray(x) || x.length > 5000) return bad(w); const ids = new Set<unknown>(); for (const v of x) { const o = obj(v, w); str(o.id, `${w} without a name`, 80); if (!o.id || ids.has(o.id)) bad(`${w} named twice`); ids.add(o.id); each(o); } };
const VALVES = ['globe', 'angle', 'ball', 'check', 'gate', 'butterfly', 'solenoid', 'regulator', 'expansion', 'relief', 'strainer', 'other'], CLS = ['150', '300'], JOINTS = ['bw', 'sw', 'thd'];
function part(x: unknown) { const p = obj(x, 'a point'); maybe(p.table, 'a fitting'); maybe(p.length, 'a length'); maybe(p.take, 'a takeoff'); if (p.takes !== undefined) for (const v of Object.values(obj(p.takes, 'a takeoff'))) str(v, 'a takeoff');
  switch (p.kind) { case 'auto': case 'open': case 'cap': case 'joint': case 'union': return; case 'reducer': pick(p.shape, ['conc', 'ecc'], 'a reducer'); return pick(p.flat, [undefined, 'top', 'bottom'], 'a reducer'); case 'flange': pick(p.cls, CLS, 'a flange'); return pick(p.pair, [true, false], 'a flange');
    case 'valve': pick(p.valve, VALVES, 'a valve'); pick(p.ends, [...JOINTS, 'flanged'], 'a valve'); pick(p.cls, [undefined, ...CLS], 'a valve'); return str(p.length, 'a valve'); case 'equipment': return str(p.name, 'equipment'); case 'outlet': pick(p.style, ['olet', 'stub'], 'a branch outlet'); return str(p.take, 'a branch outlet'); default: bad('a point of an unknown kind'); } }
function title(x: unknown) { const t = obj(x, 'the title block'); for (const k of Object.keys(BLANK)) str(t[k], 'the title block', 5000); }

/** Anything at all in, a pipe drawing out, or an error that says what is wrong. The value itself is returned, so what is stored stays letter for letter the same. */
export function checkIso(x: unknown): Iso {
  const d = obj(x, 'it is not a drawing'); if (d.v !== 1 || d.kind !== 'iso') bad('it is not a pipe drawing this version knows');
  const ids = new Set<unknown>(); list(d.nodes, 'a point', n => { nums(n.at, 3, 'the place of a point', true); part(n.part); maybe(n.tag, 'a tag'); ids.add(n.id); });
  list(d.runs, 'a run', r => { if (!ids.has(r.a) || !ids.has(r.b) || r.a === r.b) bad('a run with a missing end'); pick(r.size, PIPE.sizes.map(s => s.nps), 'a pipe size'); str(r.sch, 'a schedule', 20); pick(r.joint, JOINTS, 'a joint'); str(r.length, 'a length'); flag(r.broken, 'a run'); pick(r.direct, [undefined, true], 'a run'); pick(r.weld, [undefined, 'shop', 'field'], 'a weld'); });
  list(d.notes, 'a note', n => { nums(n.at, 3, 'the place of a note'); str(n.text, 'a note', 5000); }); pick(d.north, [0, 1, 2, 3], 'the north arrow'); const g = obj(d.gaps, 'the gaps'); str(g.bw, 'the gaps'); str(g.sw, 'the gaps'); maybe(g.gasket, 'the gaps'); title(d.title); return x as Iso;
}
export function checkSketch(x: unknown): Sketch {
  const d = obj(x, 'it is not a drawing'); if (d.v !== 1 || d.kind !== 'sketch') bad('it is not a sketch this version knows'); pick(d.view, ['plan', 'front', 'side', 'detail'], 'the view');
  list(d.lines, 'a line', l => { if (!Array.isArray(l.pts) || l.pts.length < 2 || l.pts.length > 5000) bad('a line'); for (const p of l.pts as unknown[]) nums(p, 2, 'a line'); pick(l.style, ['pipe', 'thin', 'hidden', 'centre'], 'a line'); }); list(d.circles, 'a circle', c => { nums(c.at, 2, 'a circle'); nums([c.r], 1, 'a circle'); if ((c.r as number) <= 0) bad('a circle'); });
  list(d.dims, 'a dimension', m => { nums(m.a, 2, 'a dimension'); nums(m.b, 2, 'a dimension'); str(m.text, 'a dimension', 5000); }); list(d.texts, 'some text', t => { nums(t.at, 2, 'some text'); str(t.text, 'some text', 5000); }); title(d.title); return x as Sketch;
}
/** For a stored drawing, as text or already read: the drawing, or null when it cannot be read. */
export function check(x: unknown): Drawing | null {
  try { const d = typeof x === 'string' ? JSON.parse(x) as unknown : x; return (d as Obj | null)?.kind === 'sketch' ? checkSketch(d) : checkIso(d); } catch (e) { if (e instanceof Bad || e instanceof SyntaxError) return null; throw e; }
}
