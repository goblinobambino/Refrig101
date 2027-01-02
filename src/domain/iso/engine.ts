/**
 * Works out a pipe drawing: what fitting is at every point, how long to cut every piece, what to order, and where things really are.
 * Pure. Every figure and every rule for taking off comes from `calculators.ts`, so a drawing and the cut length calculator cannot disagree.
 *
 * WHERE A TYPED LENGTH IS MEASURED TO
 *   elbow, tee, valve     the centre, where the centrelines cross
 *   reducer               the middle of the reducer: half its length comes off each side
 *   coupling, union       the middle: half comes off each side
 *   butt weld joint       the middle of the root gap: half the gap comes off each side
 *   bolted pair           the middle of the gasket: half its thickness comes off each side
 *   single flange         the gasket face, raised face included
 *   branch outlet         the header centreline. The header runs through it in one piece
 *   cap                   the outside end of the cap
 *   open end, equipment   the end of the pipe, nothing comes off
 *   fitting to fitting    worked out, not typed: both takeoffs and one root gap
 *
 * Nothing is ever guessed. A missing length, a blank table cell or a shape no fitting makes gives no cut length, and a reason.
 */
import {calc, isRefusal} from '../engine';
import {FITTINGS, SETS, SIZES, fittingTitle, pipeOf, tableEntryId, type Fitting} from '../../data/tables';
import {GAP_PRESET, JOINT_OF, MAKEUP, TEE_WARNING, askMm, cautions, cutFor, isTee, lineTakeoff, takeoffs, threadedTake, type Takeoff} from '../calculators';
import type {Direct, Fitted, Iso, Item, Joint, Node, Part, Piece, Problem, Run, V3, ValveType, Worked} from './types';

type ValvePart = Extract<Part, {kind: 'valve'}>;
/** One run as seen from the point it leaves. `dir` is in whole grid steps, pointing away from the point. */
type Arm = {run: Run; dir: V3; size: string; joint: Joint};
/** What comes off a run at one end, gaps and make-up included. */
type End = {take: number | null; why?: string; warnings?: string[]; /** the same without the root gap, where a butt weld fitting has one */ bare?: number; /** why no fitting can be welded straight on here */ pipeOnly?: string; /** how far the pipe goes inside, null when not known */ into?: number | null};
type Found = {fitted: Fitted; ends: Map<string, End>; items: Item[]; problems: Problem[]; /** the drawn angle is not the real one, so positions past here are unknown */ bent?: boolean; /** two runs that are one pipe here */ through?: [string, string]; /** how far the centreline of a run is from this point, or that nobody can say */ step?: {run: string; by: V3 | null}; /** what is here is not known, so neither are its welds */ undecided?: boolean};

// ---- names
const JOINT_NAME: Record<Joint, string> = {bw: 'butt weld', sw: 'socket weld', thd: 'threaded'};
const VALVE_NAME: Record<ValveType, string> = {globe: 'Globe valve', angle: 'Angle valve', ball: 'Ball valve', check: 'Check valve', gate: 'Gate valve', butterfly: 'Butterfly valve', solenoid: 'Solenoid valve', regulator: 'Regulator', expansion: 'Expansion valve', relief: 'Relief valve', strainer: 'Strainer', other: 'Valve or specialty'};
const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1), cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const inch = (s: string) => s.split('x').map(n => n + '"').join(' × ');
const deg = (a: number) => `${+a.toFixed(1)}°`;
const count = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
/** The words for a fitting, with the joint said out loud where the table name leaves it out. */
export function fittingName(t: Fitting): string { const j = JOINT_OF(t), n = fittingTitle(t); return j === 'bw' || !j ? n : cap(`${JOINT_NAME[j]} ${low(n)}`); }
/** What a picked part is called, before anyone knows which pipe it joins. */
export function partName(p: Part): string {
  switch (p.kind) {
    case 'auto': return 'Worked out from the pipe'; case 'open': return 'Open end'; case 'cap': return 'Cap'; case 'joint': return 'Straight joint'; case 'union': return 'Union';
    case 'reducer': return p.shape === 'ecc' ? `Eccentric reducer${p.flat ? `, flat side ${p.flat === 'top' ? 'up' : 'down'}` : ''}` : 'Concentric reducer';
    case 'flange': return p.pair ? `Bolted flanges, Class ${p.cls}` : `Flange, Class ${p.cls}`;
    case 'valve': return `${VALVE_NAME[p.valve]}, ${p.ends === 'flanged' ? `flanged${p.cls ? `, Class ${p.cls}` : ''}` : JOINT_NAME[p.ends]}`;
    case 'equipment': return p.name.trim() || 'Equipment'; case 'outlet': return p.style === 'stub' ? 'Stub-in branch' : 'Branch outlet';
  }
}
/** Exactly what the typed valve length has to be. Show this beside the box, because it is what the cut length relies on. */
export function valveLengthLabel(p: {valve: ValveType; ends: ValvePart['ends']}): string {
  const to = {bw: ['weld end to weld end', 'centre to weld end'], sw: ['socket bottom to socket bottom', 'centre to socket bottom'], thd: ['end to end', 'centre to end'], flanged: ['flange face to flange face', 'centre to flange face']}[p.ends];
  return p.valve === 'angle' ? to[1] : to[0];
}
/** Exactly what the typed takeoff of a branch outlet has to be. `joint` is the joint of the branch. */
export const outletTakeLabel = (style: 'olet' | 'stub', joint: Joint): string => `header centreline to ${style === 'stub' ? 'the end of the branch pipe' : {bw: 'the bevelled end of the outlet', sw: 'the socket bottom of the outlet', thd: 'the threaded face of the outlet'}[joint]}`;
/** What is at a point, in plain trade words, such as 4" 90° elbow, long radius. */
export const nameOf = (iso: Iso, nodeId: string): string => { const n = iso.nodes.find(x => x.id === nodeId); return n ? decide(iso, n, settings(iso)).fitted.name : ''; };

// ---- what was typed for the whole drawing
type Typed = {v: number} | {why: string};
const typed = (s: string | undefined, name: string, zero: 'zero ok' | 'more than zero', empty: string): Typed => {
  const t = (s ?? '').trim(); if (!t) return {why: empty}; const v = calc.parseLen(t);
  return v == null ? {why: `Could not read "${t}" as a length for ${name}. Type it again.`} : v < 0 || (v === 0 && zero === 'more than zero') ? {why: `${cap(name)} must be more than zero.`} : {v}; };
type Given = {bw: Typed; sw: Typed; gasket: Typed; /** what is still to be typed, and why */ asked: Map<string, string>; /** what was chosen for the person, and at which points */ assumed: Map<string, string[]>};
const settings = (iso: Iso): Given => ({asked: new Map(), assumed: new Map(),
  bw: typed(iso.gaps.bw, 'the root gap', 'zero ok', 'Enter the root gap for this drawing. Use 0 if there is none.'),
  sw: typed(iso.gaps.sw.trim() || GAP_PRESET, 'the socket gap', 'zero ok', 'Enter the gap at the bottom of the sockets for this drawing.'),
  gasket: typed(iso.gaps.gasket, 'the gasket thickness', 'zero ok', 'Enter the gasket thickness for this drawing. It is not in the tables.')});

// ---- taking off
const lack = (why: string): End => ({take: null, why});
/** A welded end: the dimension plus the gap for that weld. */
function welded(a: Arm, dim: number, s: Given): End {
  const g = a.joint === 'sw' ? s.sw : s.bw; if ('why' in g) { s.asked.set(a.joint, g.why); return lack(g.why); }
  const r = calc.takeoffSocket({centreToBottom: dim, gap: g.v}); return isRefusal(r) ? lack(r.error) : a.joint === 'bw' ? {take: r, bare: dim, into: 0} : {take: r, into: null}; }
const ended = (a: Arm, t: Takeoff | null | undefined, none: string, s: Given): End => !t ? lack(none) : t.from === 'thd' ? t.take == null ? lack(t.why ?? none) : {take: t.take, into: t.engagement} : welded(a, t.dim, s);
const warned = (e: End, w: (string | null | false | undefined)[]): End => ({...e, warnings: [...(e.warnings ?? []), ...w.filter((x): x is string => !!x)]});
const more = (e: End, extra: number): End => e.take == null ? e : {...e, take: e.take + extra, ...(e.bare == null ? {} : {bare: e.bare + extra})};

/** How far pipe goes into a socket: the depth in the table, less the gap. */
const inSocket = (e: End, depth: number | null | undefined, s: Given): End => ({...e, into: depth == null || 'why' in s.sw ? null : Math.max(0, depth - s.sw.v)});

// ---- shapes. Drawn positions are whole numbers, so in line and square are exact.
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const turn = (a: V3, b: V3) => { const c = -dot(a, b) / Math.sqrt(dot(a, a) * dot(b, b)); return Math.acos(Math.max(-1, Math.min(1, c))) * 180 / Math.PI; };
const along = (a: V3, b: V3) => a[0] * b[1] === a[1] * b[0] && a[1] * b[2] === a[2] * b[1] && a[0] * b[2] === a[2] * b[0];
const inLine = (a: Arm, b: Arm) => along(a.dir, b.dir) && dot(a.dir, b.dir) < 0, onTop = (a: Arm, b: Arm) => along(a.dir, b.dir) && dot(a.dir, b.dir) > 0;
const square = (a: Arm, b: Arm) => dot(a.dir, b.dir) === 0, is45 = (a: Arm, b: Arm) => Math.abs(turn(a.dir, b.dir) - 45) < 1e-6;
export const armsAt = (iso: Iso, id: string): Arm[] => iso.runs.flatMap(run => { if (run.a === run.b || (run.a !== id && run.b !== id)) return []; const here = iso.nodes.find(n => n.id === id), there = iso.nodes.find(n => n.id === (run.a === id ? run.b : run.a)); if (!here || !there) return [];
  const dir = there.at.map((v, i) => v - here.at[i]) as V3; return dot(dir, dir) ? [{run, dir, size: run.size, joint: run.joint}] : []; });

/** A branch off a pipe that carries straight on at the same size and schedule: the two header runs, and the branch. */
export function branchAt(arms: Arm[]): {header: [Arm, Arm]; branch: Arm} | null { if (arms.length !== 3) return null; for (const [i, j, k] of [[0, 1, 2], [0, 2, 1], [1, 2, 0]]) if (inLine(arms[i], arms[j])) return {header: [arms[i], arms[j]], branch: arms[k]}; return null; }
const oneHeader = (b: ReturnType<typeof branchAt>) => !!b && b.header[0].size === b.header[1].size && b.header[0].run.sch === b.header[1].run.sch && square(b.header[0], b.branch) && od(b.branch.size) <= od(b.header[0].size);

// ---- deciding
const OUTLET: Record<Joint, string> = {bw: 'Butt weld outlet', sw: 'Socket outlet', thd: 'Threaded outlet'};
const USUAL: Record<Joint, Record<'90' | '45' | 'tee' | 'coupling' | 'union' | 'reducer', string>> = {
  bw: {'90': 'bw-90lr', '45': 'bw-45', tee: 'bw-tee', coupling: '', union: '', reducer: ''},
  sw: {'90': 'sw-90-3000', '45': 'sw-45-3000', tee: 'sw-tee-3000', coupling: 'sw-coupling-3000', union: 'sw-union-3000', reducer: ''},
  thd: {'90': 'thd-90-f3000', '45': 'thd-45-f3000', tee: 'thd-tee-f3000', coupling: 'thd-coupling-f3000', union: '', reducer: 'thd-reducer-f3000'}};
const tableById = (id: string) => FITTINGS.find(t => t.id === id);
const od = (size: string) => pipeOf(size)?.od ?? 0;
const key = (r: Run) => r.id;

function decide(iso: Iso, node: Node, s: Given): Found {
  const arms = armsAt(iso, node.id), part = node.part, id = node.id, problems: Problem[] = [], items: Item[] = [], ends = new Map<string, End>();
  const stop = (text: string) => { problems.push({level: 'stop', text, node: id}); }, look = (text: string) => { problems.push({level: 'check', text, node: id}); };
  const found = (name: string, x: Partial<Fitted> = {}, y: Partial<Found> = {}): Found => ({fitted: {node: id, name, ...x}, ends, items, problems, ...y});
  /** Nothing can be taken off here. `name` is given when it is at least known what the thing is. */
  /** `to` says where a length is measured to. It is known before the figure is, and it is wanted before the length is typed. */
  const refuse = (why: string, name?: string, item?: Omit<Item, 'qty' | 'unit' | 'nodes'>, to?: string): Found => { stop(why); for (const a of arms) ends.set(a.run.id, warned(lack(why), [to])); if (item) { items.push({...item, qty: 1, unit: 'each', nodes: [id]}); weld(arms); }
    return found(name ?? 'Not decided', {problem: why}, {undecided: !item}); };
  const weld = (at: Arm[]) => { for (const a of at) if (a.joint !== 'thd') items.push(weldItem(a.joint === 'bw' ? 'Butt weld' : 'Socket weld', a.size, a.run.weld, [a.run.id], id)); };
  const use = (t: Fitting, row: string, name = fittingName(t)) => items.push({kind: t.fam === 'flanges' ? 'flange' : 'fitting', name, size: row, qty: 1, unit: 'each', nodes: [id], setId: t.fam, tableId: t.id});
  /** Chosen for the person. Each kind is said once for the drawing, with how many. */
  const assume = (what: string) => { const l = s.assumed.get(what) ?? []; if (!l.includes(id)) s.assumed.set(what, [...l, id]); };
  const assumed = (t: Fitting, picked?: string) => { if (!picked) assume(t.cls === '3000' ? t.fam : t.id); };
  const none = (t: Fitting, row: string) => `No figure is listed for ${inch(row)} in: ${fittingName(t)}. Measure the fitting, or pick another.`;
  const size = arms[0]?.size, joint = arms[0]?.joint;

  const strange = arms.find(a => !pipeOf(a.size)); if (strange) return refuse(`Pipe size "${strange.size}" is not in the pipe table.`);
  if (arms.some((a, i) => arms.some((b, j) => j > i && onTop(a, b)))) return refuse('Two runs leave this point in the same direction, one on top of the other. Remove one.');
  if (!arms.length) { look('Nothing is connected to this point.'); return found(part.kind === 'auto' ? 'Loose point' : partName(part)); }

  // Ends and equipment: nothing comes off.
  if (part.kind === 'equipment') { const name = partName(part); look(`${name}: lengths are taken to the end of the pipe here. Nothing is taken off for a weld gap, flange or gasket, and the connection is not in the materials.`); for (const a of arms) ends.set(key(a.run), {take: 0, pipeOnly: `${name} is not a fitting in the tables.`, warnings: [`Cut to the full length at ${name}. Nothing is taken off for how it connects.`]}); return found(name); }
  if (part.kind === 'open' || (part.kind === 'auto' && arms.length === 1)) {
    if (arms.length > 1) return refuse('This is marked as an open end, but pipe carries on from it. Change it to worked out from the pipe.');
    if (part.kind === 'auto') assume('end'); ends.set(key(arms[0].run), {take: 0, pipeOnly: 'One end is open pipe.'}); return found('Open end'); }

  const sameJoint = arms.every(a => a.joint === joint), mixed = 'One side is ' + [...new Set(arms.map(a => JOINT_NAME[a.joint]))].join(' and the other ') + '. No fitting in the tables joins the two.';
  const sized = (n: string) => `${[...new Set(arms.map(a => a.size))].sort((a, b) => od(b) - od(a)).map(x => x + '"').join(' × ')} ${low(n)}`;

  if (part.kind === 'cap') {
    if (arms.length > 1) return refuse('There is a cap here, but pipe carries on from it.', 'Cap');
    const a = arms[0], name = `${size}" ${joint === 'bw' ? 'cap' : `${JOINT_NAME[joint]} cap`}`, item = {kind: 'fitting' as const, name: joint === 'bw' ? 'Cap' : `${cap(JOINT_NAME[joint])} cap`, size};
    const t = tableById(part.table ?? (joint === 'bw' ? 'bw-cap' : '')); if (!t || t.drawing !== 'bw-cap' || joint !== 'bw') return refuse(`There is no table for a ${JOINT_NAME[joint]} cap, so nothing can be taken off for it. Mark an open end and measure.`, name, item);
    const walls = pipeOf(size).walls, w = walls.find(x => x.sch.includes(a.run.sch)), xs = walls.find(x => x.sch.includes('XS'));
    if (!w || !xs || w.t > xs.t) return refuse(`The cap table covers wall up to XS only. Measure the cap for ${schedule(a.run.sch)}.`, name, {...item, setId: t.fam, tableId: t.id});
    use(t, size); weld(arms); assume('cap'); ends.set(key(a.run), warned(ended(a, lineTakeoff(t, size, size), none(t, size), s), [`${name}: the length is measured to the outside end of the cap.`, ...cautions(t, size)])); return found(name, {setId: t.fam, tableId: t.id, row: size}); }

  if (part.kind === 'outlet') {
    const way = branchAt(arms), stub = part.style === 'stub', plain = partName(part); if (!way) return refuse(arms.length < 3 ? `A ${low(plain)} needs a branch here as well as the pipe running straight through.` : `A ${low(plain)} goes where one branch leaves a pipe that runs straight through.`, plain);
    const {header: [h1, h2], branch: br} = way, who = `${h1.size}" × ${br.size}" ${stub ? 'stub-in' : OUTLET[br.joint].toLowerCase()}`; if (h1.size !== h2.size || h1.run.sch !== h2.run.sch) return refuse('The pipe running straight through has to be the same size and schedule on both sides of the outlet, because it is one piece.', who);
    if (!square(h1, br)) return refuse('The branch does not leave at 90°. Only a 90° branch outlet can be worked out here.', who); if (od(br.size) > od(h1.size)) return refuse('The branch is bigger than the pipe it comes off.', who);
    for (const h of [h1, h2]) ends.set(key(h.run), {take: 0, pipeOnly: 'The pipe runs straight through the branch outlet here, so it is pipe.'}); assume(stub ? 'stub' : 'olet');
    const row = `${h1.size}x${br.size}`, label = outletTakeLabel(part.style, br.joint), v = typed(part.take, 'the outlet takeoff', 'more than zero', `Enter the takeoff of the ${low(plain)}: ${label}. It is not in the tables.`);
    items.push(weldItem('Branch weld', br.size, br.run.weld, [br.run.id], id)); if (!stub) { items.push({kind: 'fitting', name: OUTLET[br.joint], size: row, qty: 1, unit: 'each', nodes: [id]}); weld([br]); }
    const low_ = 'v' in v && !stub && v.v <= od(h1.size) / 2 ? `The outlet takeoff of ${calc.fmtFrac(v.v)} does not reach the outside of the ${h1.size}" pipe. Measure it from the centreline: ${label}.` : undefined, e: End = 'why' in v ? lack(v.why) : low_ ? lack(low_) : stub ? {take: v.v, into: 0} : br.joint === 'thd' ? ended(br, threadedTake(v.v, br.size), '', s) : welded(br, v.v, s);
    if (stub) e.pipeOnly = 'The branch pipe itself is welded to the header here, so it is pipe.'; ends.set(key(br.run), warned(e, e.take == null ? [] : [`At the ${low(plain)} the takeoff is the one you typed, ${label}.`, stub && 'The branch end has to be coped to fit the header.']));
    const why = e.take == null ? e.why : undefined, gapOnly = why && [...s.asked.values()].includes(why); if (why && !gapOnly) stop(why); return found(who, {problem: gapOnly ? undefined : why}, {through: [h1.run.id, h2.run.id]}); }

  // ---- flanges, and valves, which may have flanges of their own
  const flange = (a: Arm, cls: '150' | '300', picked: string | undefined, own: string | undefined): End & {bad?: string} => {
    const t = tableById(picked ?? `fl-${{bw: 'wn', sw: 'sw', thd: 'thd'}[a.joint]}-${cls}`), fits: Record<string, Joint[]> = {'fl-wn': ['bw'], 'fl-so': ['bw', 'sw'], 'fl-sw': ['sw'], 'fl-thd': ['thd']};
    if (!t || !fits[t.drawing]) return {...lack(''), bad: 'The flange picked here is not one that goes on a pipe end. Pick it again.'}; if (t.cls !== cls) return {...lack(''), bad: `The flange picked is Class ${t.cls}, but Class ${cls} is picked here. Pick it again.`};
    if (!fits[t.drawing].includes(a.joint)) return {...lack(''), bad: `A ${low(fittingTitle(t))} does not go on ${JOINT_NAME[a.joint]} pipe. Pick another flange.`};
    if (!t.rows[a.size]) return {...lack(''), bad: none(t, a.size)};
    use(t, a.size); if (!picked) assume(t.drawing); const on = (e: End): End => t.drawing === 'fl-so' ? {...e, pipeOnly: 'A slip-on flange slides over pipe, so it needs a piece of pipe.'} : e; if (t.drawing === 'fl-so') items.push(weldItem('Slip-on flange weld, hub and face', a.size, a.run.weld, [a.run.id], id)); else weld([a]);
    const said = cautions(t, a.size), goes = (off: number) => { const y = t.rows[a.size].Y; return t.drawing === 'fl-wn' ? 0 : y == null ? null : Math.max(0, y - off); }; if ((own ?? '').trim()) { const v = typed(own, 'the measured flange takeoff', 'zero ok', ''); return on('why' in v ? lack(v.why) : warned({take: v.v, into: goes(v.v), pipeOnly: 'The flange takeoff here was measured to the end of a pipe. Clear it to use the table figure.'}, [...said, 'The flange takeoff is the one you measured, gasket face to the end of the pipe.'])); }
    const take = takeoffs(t, a.size).find(x => x.from === 'flange'); if (take) return warned(ended(a, take, '', s), said);
    return on(lack(({'fl-so': 'On a slip-on flange the pipe end is set back inside the face by the weld procedure, so the tables have no takeoff.', 'fl-sw': 'The depth of the socket in a socket weld flange is not in the tables, so there is no takeoff.'}[t.drawing] ?? 'The tables give the length of a threaded flange, not how far the pipe goes into it.') + ' Measure from the gasket face to the end of the pipe and type it.')); };
  /** The figure measured for this run. The old single figure is used only where just one kind of flange can need it. */
  let oldUsed = false, oldWanted = false; const measured = (p: {table?: string; take?: string; takes?: Record<string, string>}, a: Arm): string | undefined => { const mine = p.takes?.[a.run.id]; if (mine?.trim()) return mine; if (!p.take?.trim()) return undefined;
    const neck = (x: Arm) => p.table ? tableById(p.table)?.drawing === 'fl-wn' : x.joint === 'bw', need = arms.filter(x => !neck(x)), yes = !neck(a) && need.every(x => x.joint === a.joint); oldWanted ||= need.length > 0; if (yes) oldUsed = true; return yes ? p.take : undefined; };
  const oldLeft = (p: {take?: string}) => { if (p.take?.trim() && !oldUsed) look(oldWanted ? 'A measured flange takeoff is stored here, but not for which side, so it is not used. Enter it again for the side you measured.' : `The old measured flange takeoff stored here, ${p.take.trim()}, is ignored. A weld neck flange uses the figure in the table.`); };
  const studs = (sz: string, cls: '150' | '300', joints: number, odd?: string) => { const t = SETS.flanges.tables.find(x => x.id === `fl-bolts-${cls}`), r = t?.rows[sz], g = s.gasket, thick = 'v' in g ? Math.abs(g.v * 32 - Math.round(g.v * 32)) < .01 ? calc.fmtFrac(g.v, 32) : `${+(g.v * 25.4).toFixed(2)} mm` : null; if ('why' in g) s.asked.set('gasket', g.why);
    const sl = odd ? null : r?.SL, n = r?.N, d = r?.BD, blank = odd ?? (!r || n == null || d == null ? `No bolting is listed for ${sz}" Class ${cls}.` : sl == null ? `The stud length for ${sz}" Class ${cls} is blank in the table. Measure the joint.` : undefined);
    items.push({kind: 'bolts', name: `${d == null ? 'Studs' : `Studs, ${calc.fmtFrac(d)}`}${sl == null ? ', length not listed' : ` × ${calc.fmtFrac(sl)}`}, two heavy hex nuts each, Class ${cls}`, size: sz, qty: (n ?? 0) * joints, unit: 'each', incomplete: blank, nodes: [id], setId: 'flanges', tableId: t?.id});
    items.push({kind: 'gasket', name: `Gasket, Class ${cls}${thick ? `, ${thick} thick` : ''}`, size: sz, qty: joints, unit: 'each', incomplete: thick ? undefined : 'Thickness not entered.', nodes: [id]}); };
  const straight = (what: string): string | null => arms.length > 2 ? `${what} has two sides, but ${arms.length} runs meet here.` : arms.length === 2 && !inLine(arms[0], arms[1]) ? `${what} sits in a straight line, but the pipe turns here. Put it on a straight run.` : null;

  if (part.kind === 'flange') {
    const name = sized(partName(part)), bad = part.pair ? arms.length === 1 ? 'A bolted pair needs pipe on both sides. At the end of a line, or against equipment, pick one flange.' : straight('A bolted pair') : arms.length > 1 ? 'One flange needs something to bolt to. Pick a bolted pair.' : null; if (bad) return refuse(bad, name);
    if (arms.some(a => a.size !== size)) return refuse('The two sides are different sizes. Put the reducer on one side of the flanges.', name);
    const got = arms.map(a => flange(a, part.cls, part.table, measured(part, a))), no = got.find(g => g.bad)?.bad; if (no) { items.length = 0; return refuse(no, name); } oldLeft(part);
    const g = s.gasket; if (part.pair) studs(size, part.cls, 1); else { assume('face'); look(`${name}: the studs and gasket for this flange are not in the materials, because what it bolts to is not known.`); }
    arms.forEach((a, i) => { const e = got[i]; ends.set(key(a.run), !part.pair ? warned(e, ['At the flange the length is measured to the gasket face, raised face included. Nothing is taken off for the gasket.']) : warned(e.take == null ? e : 'why' in g ? {...lack(g.why), pipeOnly: e.pipeOnly} : more(e, g.v / 2), ['At the bolted flanges the length is measured to the middle of the gasket.'])); });
    const why = got.find(e => e.take == null)?.why, t = tableById(items.find(i => i.kind === 'flange')?.tableId ?? ''), gapOnly = why && [...s.asked.values()].includes(why); if (why && !gapOnly) stop(why);
    return found(name, {setId: t?.fam, tableId: t?.id, row: size, problem: gapOnly ? undefined : why}); }

  if (part.kind === 'valve') {
    const name = sized(partName(part)), angle = part.valve === 'angle', bad = angle ? arms.length > 2 ? `An angle valve has two sides, but ${arms.length} runs meet here.` : arms.length === 2 && !square(arms[0], arms[1]) ? 'An angle valve turns the line 90°. The pipe here does not.' : null : straight('A valve'); if (bad) return refuse(bad, name);
    if (arms.some(a => a.size !== size)) return refuse('The two sides of the valve are different sizes. Put a reducer on one side.', name);
    const wrong = part.ends !== 'flanged' && arms.find(a => a.joint !== part.ends); if (wrong) return refuse(`The valve has ${JOINT_NAME[part.ends as Joint]} ends, but the pipe is ${JOINT_NAME[wrong.joint]}. Change one of them.`, name);
    if (part.ends === 'flanged' && !part.cls) return refuse('Pick the flange class of the valve, 150 or 300.', name);
    const label = valveLengthLabel(part), len = typed(part.length, 'the valve length', 'more than zero', `Enter the length of the ${low(VALVE_NAME[part.valve])}: ${label}. Valve lengths are not in the tables.`), half = 'v' in len ? angle ? len.v : len.v / 2 : null;
    const says = [`${VALVE_NAME[part.valve]}: the typed length is taken as ${label}${angle ? ', the same on both sides' : ''}.`];
    let got: (End & {bad?: string})[];
    if (part.ends === 'flanged') { got = arms.map(a => flange(a, part.cls!, part.table, measured(part, a))); const no = got.find(g => g.bad)?.bad; if (no) { items.length = 0; return refuse(no, name); } oldLeft(part);
      studs(size, part.cls!, arms.length, part.valve === 'butterfly' ? 'The count and length depend on whether the valve is wafer, lug or flanged. Work them out from the valve drawing.' : undefined); const g = s.gasket;
      got = got.map(e => e.take == null ? e : half == null ? {...lack((len as {why: string}).why), pipeOnly: e.pipeOnly} : 'why' in g ? {...lack(g.why), pipeOnly: e.pipeOnly} : more(e, half + g.v)); }
    else { weld(arms); got = arms.map(a => half == null ? lack((len as {why: string}).why) : a.joint === 'thd' ? ended(a, threadedTake(half, a.size), '', s) : welded(a, half, s)); }
    if (angle && half != null) assume('angle'); items.push({kind: 'valve', name: partName(part), size, qty: 1, unit: 'each', nodes: [id]}); arms.forEach((a, i) => ends.set(key(a.run), warned(got[i], got[i].take == null ? [] : says)));
    if (arms.length === 1) look(`${name}: one side has nothing connected to it.`);
    const why = 'why' in len ? len.why : got.find(e => e.take == null)?.why, gapOnly = why && [...s.asked.values()].includes(why); if (why && !gapOnly) stop(why); return found(name, {problem: gapOnly ? undefined : why}); }

  // ---- fittings in the line
  if (arms.length === 1) return refuse(`A ${low(partName(part))} needs pipe on both sides.`, sized(partName(part)));
  /** One table fitting on every arm. */
  const fit = (t: Fitting, row: string, picked: string | undefined, take: (a: Arm) => Takeoff | null | undefined, y: Partial<Found> & {middle?: string; hint?: string; port?: (a: Arm) => string} = {}): Found => {
    const name = `${inch(row)} ${low(fittingName(t))}`, {middle, hint, port, ...rest} = y, missing = arms.map(a => take(a)).some(x => !x); if (missing) return refuse(none(t, row) + (hint ?? ''), name, {kind: 'fitting', name: fittingName(t), size: row, setId: t.fam, tableId: t.id}, middle);
    for (const a of arms) { const at = ended(a, take(a), none(t, row), s), e = a.joint === 'sw' ? inSocket(at, t.rows[row].J, s) : at; ends.set(key(a.run), warned(e, [middle, ...cautions(t, row, port?.(a)).map(c => `${name}: ${c}`), isTee(t) && TEE_WARNING[a.joint]])); }
    const short = arms.map(a => take(a)!).find(x => x.from === 'thd' && x.take == null); if (short) stop(`${name}: ${short.why}`);
    use(t, row); weld(arms); assumed(t, picked); return found(name, {setId: t.fam, tableId: t.id, row, problem: short?.why}, rest); };
  const port = (t: Fitting, row: string, p: string) => takeoffs(t, row).find(x => x.port === p);

  if (part.kind === 'auto' && arms.length > 2) {
    const pairs = arms.flatMap((a, i) => arms.slice(i + 1).filter(b => inLine(a, b)).map(b => [a, b] as const));
    if (arms.length === 4 && pairs.length === 2 && square(pairs[0][0], pairs[1][0])) return refuse('Four runs meet here. That is a cross, and there is no table for a cross. Use two tees, or measure the fitting.', sized('Cross'), {kind: 'fitting', name: sameJoint && joint !== 'bw' ? `${cap(JOINT_NAME[joint])} cross` : 'Cross', size: [...new Set(arms.map(a => a.size))].join('x')});
    if (arms.length !== 3) return refuse(`${arms.length} runs meet here, and no single fitting does that. Spread them along the line.`);
    if (!pairs.length) return refuse('Three runs meet here and no two are in line. No fitting in the tables does that.');
    const [a, b] = pairs[0], branch = arms.find(x => x !== a && x !== b)!, hint = oneHeader(branchAt(arms)) ? ' If the branch is welded onto the side of a pipe that runs straight through, pick a branch outlet here.' : ''; if (!square(a, branch)) return refuse('The branch does not leave at 90°. There is no table for a lateral.');
    if (!sameJoint) return refuse(mixed + hint); if (a.size !== b.size) return refuse('The pipe changes size straight through the tee. Put a reducer beside the tee.');
    if (od(branch.size) > od(a.size)) return refuse('The branch is bigger than the run. There is no table for that tee.');
    const row = a.size === branch.size ? a.size : `${a.size}x${branch.size}`;
    if (a.size !== branch.size && joint !== 'bw') return refuse(`There is no table for a ${JOINT_NAME[joint]} reducing tee. Use a straight tee and a reducer, or measure the fitting.${hint}`, `${inch(row)} ${JOINT_NAME[joint]} reducing tee`, {kind: 'fitting', name: `${cap(JOINT_NAME[joint])} reducing tee`, size: row});
    const t = tableById(row !== a.size && (!part.table || part.table === 'bw-tee') ? 'bw-redtee' : part.table && !(part.table === 'bw-redtee' && row === a.size) ? part.table : USUAL[joint].tee);
    if (!t || t.drawing !== (row !== a.size ? 'bw-redtee' : `${joint}-tee`)) return refuse(wrongPick(part.table, `${JOINT_NAME[joint]} tee`));
    return fit(t, row, part.table, x => port(t, row, joint === 'bw' ? x === branch ? 'M' : 'C' : 'A'), {hint, port: x => x === branch ? 'M' : 'C'}); }

  if (arms.length > 2) return refuse(`${partName(part)} has two sides, but ${arms.length} runs meet here.`, partName(part));
  const [a, b] = arms, big = od(a.size) >= od(b.size) ? a : b, small = big === a ? b : a;

  if (part.kind === 'auto' && !inLine(a, b)) { // the line turns
    const bend = turn(a.dir, b.dir); if (!sameJoint) return refuse(mixed); if (a.size !== b.size) return refuse('The pipe changes size at this elbow. There is no table for a reducing elbow. Put a reducer on one side.');
    if (bend > 90 + 1e-9) return refuse(`The pipe turns back on itself by ${deg(bend)}. No elbow here turns more than 90°.`);
    const t90 = `${joint}-90`, picked = part.table ? tableById(part.table) : undefined, is90 = picked && (picked.drawing === t90 || (joint === 'bw' && /^bw-90/.test(picked.drawing))), is45t = picked?.drawing === `${joint}-45`, exact45 = is45(a, b);
    if (part.table && !is90 && !is45t) return refuse(picked?.drawing === 'thd-street90' ? 'A street elbow has one male end, and the drawing cannot tell which. Measure it.' : wrongPick(part.table, `${JOINT_NAME[joint]} elbow`));
    if (square(a, b)) { if (is45t) return refuse('The pipe turns 90° here, but a 45° elbow is picked. Pick again.'); const t = picked ?? tableById(USUAL[joint]['90'])!; return fit(t, size, part.table, () => port(t, size, 'A')); }
    if (is45t || (exact45 && !picked) || (exact45 && joint !== 'bw')) { if (exact45 && is90) return refuse('The pipe turns 45° here, but a 90° elbow is picked. Pick again.'); const t = picked ?? tableById(USUAL[joint]['45'])!;
      if (!exact45) look(`The drawing turns ${deg(bend)} here, but a 45° elbow is picked. Cut lengths use the 45. True positions are not worked out past this point.`);
      return fit(t, size, part.table, () => port(t, size, joint === 'bw' ? 'B' : joint === 'sw' ? 'A' : 'C'), {bent: !exact45}); }
    const odd = `${size}" ${deg(bend)} elbow`; if (joint !== 'bw') return refuse(`The pipe turns ${deg(bend)} here. ${cap(JOINT_NAME[joint])} elbows come in 90° and 45° only. If it is a rolling offset with 45s, pick the 45° elbow.`, odd);
    const t = picked ?? tableById('bw-90lr')!, from = port(t, size, 'A'); if (!from) return refuse(none(t, size), odd); const r = calc.oddElbow({angle: bend, radius: from.dim, od: od(size)}); if (isRefusal(r)) return refuse(r.error, odd);
    look(`${deg(bend)} is the angle as drawn. Check it on the job. If you are using 45s, pick the 45° elbow here.`); const name = `${fittingName(t)}, cut to ${deg(bend)}`, notes = cautions(t, size).map(c => `${size}" ${low(name)}: ${c}`);
    use(t, size, name); weld(arms); assumed(t, part.table); for (const x of arms) ends.set(key(x.run), warned(welded(x, r.takeoff, s), [...notes, `Takeoff worked out for an elbow cut to ${deg(bend)}. Nothing is allowed for the saw cut or grinding.`])); return found(`${size}" ${low(name)}`, {setId: t.fam, tableId: t.id, row: size}); }

  // the line goes straight through
  const what = part.kind === 'auto' ? a.size === b.size ? 'joint' : 'reducer' : part.kind, bad = straight(part.kind === 'auto' ? 'This' : `A ${low(partName(part))}`); if (bad) return refuse(bad, sized(partName(part))); if (!sameJoint) return refuse(mixed);
  if (what === 'reducer') {
    if (a.size === b.size) return refuse('Both sides of the reducer are the same size. Change the size of the pipe on one side.', partName(part));
    const row = `${big.size}x${small.size}`, shape = part.kind === 'reducer' ? part.shape : 'conc', given = part.kind === 'reducer' ? part.table : undefined, item = {kind: 'fitting' as const, name: `${cap(JOINT_NAME[joint])} reducer`, size: row};
    if (joint === 'sw') return refuse('There is no table for socket weld reducers: no source gave a clear length. Measure the fitting.', `${inch(row)} socket weld reducer`, item, TO_REDUCER);
    if (joint === 'thd' && shape === 'ecc') return refuse('There is no table for threaded eccentric reducers. Measure the fitting.', `${inch(row)} threaded eccentric reducer`, {...item, name: 'Threaded eccentric reducer'}, TO_REDUCER);
    const t = tableById(given ?? (joint === 'bw' ? `bw-${shape}` : USUAL.thd.reducer)); if (!t || t.drawing !== (joint === 'bw' ? `bw-${shape}` : 'thd-reducer')) return refuse(wrongPick(given, `${JOINT_NAME[joint]} reducer`), sized(partName(part)), undefined, TO_REDUCER);
    if (part.kind === 'auto') assume('conc');
    let step: Found['step']; if (shape === 'ecc') { const off = (od(big.size) - od(small.size)) / 2, flat = part.kind === 'reducer' ? part.flat : undefined, n = Math.sqrt(dot(a.dir, a.dir)), z = a.dir[2] / n, up = [-z * a.dir[0] / n, -z * a.dir[1] / n, 1 - z * z] as V3, h = Math.sqrt(dot(up, up)), sign = flat === 'top' ? 1 : -1;
      const by = flat && h > 1e-9 ? up.map(v => v / h * off * sign) as V3 : null; step = {run: small.run.id, by};
      look(`The pipe centre steps ${by ? `${flat === 'top' ? 'up' : 'down'} ` : 'over '}by ${calc.fmtFrac(off)} going to the small side of this eccentric reducer. ${by ? 'True positions include the step.' : `${flat ? 'The pipe runs up and down here, so flat side up or down does not say which way.' : 'Pick flat side up or down.'} Until then, true positions are not worked out past it and no loop through it is checked.`}`); }
    assume('middle');
    return fit(t, row, given, x => lineTakeoff(t, row, x.size), {step, middle: TO_REDUCER}); }
  if (a.size !== b.size) return refuse('The pipe is a different size on each side. Pick a reducer.', partName(part));
  if (what === 'union') {
    const p = part as Extract<Part, {kind: 'union'}>, name = `${size}" ${JOINT_NAME[joint]} union`; if (joint === 'bw') return refuse('There is no butt weld union in the tables. Use flanges, or change the pipe here to socket weld or threaded.', name);
    const t = tableById(p.table ?? USUAL[joint].union); if (p.table && (!t || t.drawing !== `${joint}-union`)) return refuse(wrongPick(p.table, `${JOINT_NAME[joint]} union`), name);
    const own = (p.length ?? '').trim(), item = {kind: 'fitting' as const, name: t ? fittingName(t) : `${cap(JOINT_NAME[joint])} union`, size, setId: t?.fam, tableId: t?.id};
    if (!own && t && joint === 'thd') return fit(t, size, p.table, x => lineTakeoff(t, size, x.size), {middle: TO_UNION}); // the one union table with a single length
    const r = t?.rows[size], v = typed(own, 'the union length', 'more than zero', `${joint === 'sw' && r?.E != null && r.Emin != null ? `This union can be anywhere from ${calc.fmtFrac(r.Emin)} to ${calc.fmtFrac(r.E)} between socket bottoms` : 'No reliable length is listed for this union'}. Tighten the one you are using, measure it ${joint === 'sw' ? 'socket bottom to socket bottom' : 'end to end'}, and type it.`);
    if ('why' in v) return refuse(v.why, name, item, TO_UNION);
    items.push({...item, qty: 1, unit: 'each', nodes: [id]}); weld(arms); for (const x of arms) { const e = joint === 'thd' ? ended(x, threadedTake(v.v / 2, size), '', s) : inSocket(welded(x, v.v / 2, s), r?.J, s); ends.set(key(x.run), warned(e, [TO_UNION, 'The union length is the one you measured.', ...(t ? cautions(t, size) : [])])); } const short = joint === 'thd' ? threadedTake(v.v / 2, size).why : undefined; if (short) stop(short); return found(name, {problem: short, setId: t?.fam, tableId: t?.id, row: t ? size : undefined}); }
  // a straight joint
  const picked = part.kind === 'auto' || part.kind === 'joint' ? part.table : undefined;
  if (joint === 'bw') { if (picked) return refuse(wrongPick(picked, 'straight joint')); const g = s.bw; if ('why' in g) s.asked.set('bw', g.why); for (const x of arms) ends.set(key(x.run), {...('why' in g ? lack(g.why) : {take: g.v / 2}), warnings: ['At the straight joint the length is measured to the middle of the root gap.'], pipeOnly: 'One end is a straight joint between two pipes.'});
    const w = [a.run.weld, b.run.weld]; items.push(weldItem('Butt weld', size, w.includes('field') ? 'field' : w[0] === 'shop' && w[1] === 'shop' ? 'shop' : undefined, [a.run.id, b.run.id], id)); return found(`${size}" butt weld joint`); }
  const t = tableById(picked ?? USUAL[joint].coupling); if (!t || t.drawing !== `${joint}-coupling`) return refuse(wrongPick(picked, `${JOINT_NAME[joint]} coupling`)); return fit(t, size, picked, x => lineTakeoff(t, size, x.size), {middle: 'At the coupling the length is measured to the middle of the coupling.'});
}
const TO_REDUCER = 'At the reducer the length is measured to the middle of the reducer, not to its end.';
const TO_UNION = 'At the union the length is measured to the middle of the union.';
const wrongPick = (picked: string | undefined, want: string) => { const t = picked ? tableById(picked) : undefined; return `The fitting picked here${t ? `, ${low(fittingName(t))},` : ''} does not suit: this has to be a ${want}. Pick it again.`; };
const weldItem = (name: string, size: string, where: Run['weld'], runs: string[], node: string): Item => ({kind: 'weld', name: `${name}, ${where ?? 'shop or field not picked'}`, size, qty: 1, unit: 'each', runs, nodes: [node]});
const schedule = (s: string) => /^\d/.test(s) ? `Sch ${s}` : s;

/** The tables that could be picked at this point: same joint, right shape. Empty where the shape leaves no choice. */
export function tablesFor(iso: Iso, nodeId: string): Fitting[] {
  const n = iso.nodes.find(x => x.id === nodeId), arms = armsAt(iso, nodeId); if (!n || !arms.length || new Set(arms.map(a => a.joint)).size > 1) return []; const j = arms[0].joint, p = n.part, [a, b] = arms;
  const of = (...d: string[]) => FITTINGS.filter(t => d.includes(t.drawing)), flanges = (cls?: string) => of(...{bw: ['fl-wn', 'fl-so'], sw: ['fl-sw', 'fl-so'], thd: ['fl-thd']}[j]).filter(t => t.cls === cls);
  if (p.kind === 'flange') return flanges(p.cls); if (p.kind === 'valve') return p.ends === 'flanged' ? flanges(p.cls) : []; if (p.kind === 'union') return of(`${j}-union`); if (p.kind === 'reducer') return j === 'bw' ? of(`bw-${p.shape}`) : p.shape === 'conc' ? of(`${j}-reducer`) : [];
  if (p.kind === 'joint') return of(`${j}-coupling`); if (p.kind !== 'auto') return []; if (arms.length === 3) return j === 'bw' || new Set(arms.map(x => x.size)).size > 1 ? [] : of(`${j}-tee`); if (arms.length !== 2) return [];
  if (inLine(a, b)) return a.size !== b.size || j === 'bw' ? [] : of(`${j}-coupling`); const nineties = j === 'bw' ? of('bw-90lr', 'bw-90sr') : of(`${j}-90`);
  return square(a, b) ? nineties : is45(a, b) ? j === 'bw' ? [...of('bw-45'), ...nineties] : of(`${j}-45`) : turn(a.dir, b.dir) < 90 ? [...of(`${j}-45`), ...(j === 'bw' ? nineties : [])] : [];
}

// ---- choices made for the person. Every one is said, once.
const is = (n: number) => n === 1 ? 'has' : 'have';
const ASSUMED: [what: string, say: (n: number) => string][] = [
  ['end', n => `${count(n, 'end')} ${is(n)} nothing picked, so plain pipe is assumed there and nothing is taken off.`],
  ['bw-90lr', n => `No elbow is picked at ${count(n, 'turn')}, so butt weld long radius is used. Pick short radius if that is what you have.`],
  ['socketweld', n => `No class is picked for ${count(n, 'socket weld fitting')}, so Class 3000 forged steel is used. Check the job spec and pick the class at each one.`],
  ['threaded', n => `No class is picked for ${count(n, 'threaded fitting')}, so Class 3000 forged steel is used. Check the job spec and pick the class at each one.`],
  ['conc', n => `The pipe changes size at ${count(n, 'place')} with no reducer picked, so a concentric reducer is used. Pick eccentric if the drawing calls for it.`],
  ['fl-wn', n => `No flange type is picked at ${count(n, 'place')} on butt weld pipe, so weld neck is used.`],
  ['fl-sw', n => `No flange type is picked at ${count(n, 'place')} on socket weld pipe, so a socket weld flange is used.`],
  ['face', n => `At ${count(n, 'single flange')} the length is taken to the gasket face, raised face included. Nothing is taken off for the gasket.`],
  ['middle', n => `At ${count(n, 'reducer')} the length is taken to the middle of the reducer. If your drawing gives it to the end of the reducer, work out the length to the middle and type that.`],
  ['olet', n => `${count(n, 'branch outlet')} ${is(n)} to be confirmed with the job spec and ASME B31.5: that an outlet is allowed there, and whether reinforcement is needed.`],
  ['stub', n => `${count(n, 'stub-in branch', 'stub-in branches')} ${is(n)} to be confirmed with the job spec and ASME B31.5: that a stub-in is allowed there, and whether reinforcement is needed.`],
  ['cap', n => `At ${count(n, 'cap')} the length is taken to the outside end of the cap.`],
  ['angle', n => `At ${count(n, 'angle valve')} the typed length is taken as centre to end, the same on both sides.`]];

// ---- the whole drawing
/** A loop may miss by this much, because typed lengths are rounded. */
export const LOOP_SLACK = 1 / 8;

export function work(iso: Iso): Worked {
  const s = settings(iso), at = new Map(iso.nodes.map(n => [n.id, n])), found = new Map<string, Found>(), problems: Problem[] = [], fitted = new Map<string, Fitted>();
  for (const n of iso.nodes) { const f = decide(iso, n, s); found.set(n.id, f); fitted.set(n.id, f.fitted); }

  // ---- cut lengths
  const lengths = new Map<string, number>(), noLength: string[] = [];
  const direct = new Map<string, Direct>(), pieces: Piece[] = [];
  /** The runs that are one pipe with this one, in order, and the points at its true ends. Almost always just the run. */
  const chain = (r: Run) => { const runs = [r], walk = (from: string, last: Run, put: (x: Run) => void): string => { for (let node = from, now = last; ;) { const pair = found.get(node)?.through, next = pair?.includes(now.id) ? iso.runs.find(x => x.id === pair[pair[0] === now.id ? 1 : 0]) : undefined; if (!next || runs.includes(next)) return node; put(next); node = next.a === node ? next.b : next.a; now = next; } };
    const a = walk(r.a, r, x => runs.unshift(x)), b = walk(r.b, r, x => runs.push(x)); return {runs, a, b}; };
  /** Whether every outlet on a pipe clears what is at its ends and the other outlets. The true outlet is at least as wide as its branch pipe. Says nothing unless every length is known. */
  const crowded = (c: {runs: Run[]; a: string; b: string}, [A, B]: [End, End], total: number): string[] => {
    const stops: string[] = [], big = od(c.runs[0].size) / 2, stop = (text: string, node: string) => { stops.push(text); problems.push({level: 'stop', text, node, run: c.runs[0].id}); }, name = (id: string) => found.get(id)!.fitted.name, far = (v: number) => calc.fmtFtIn(v, 32), look = (text: string, node: string) => { problems.push({level: 'check', text: `${text} Confirm the spacing with the job spec and the weld procedure.`, node}); };
    let id = c.a, x = 0; const on = c.runs.slice(0, -1).map(r => { id = r.a === id ? r.b : r.a; x += lengths.get(r.id)!; const {branch} = branchAt(armsAt(iso, id))!; return {id, x, r: od(branch.size) / 2, dir: branch.dir}; });
    for (const o of on) for (const [e, tip, d] of [[A, c.a, o.x], [B, c.b, total - o.x]] as const) { if (e.take == null) continue; const edge = e.take + (e.into ?? 0), clear = d - o.r - edge, what = edge ? name(tip) : 'end of the pipe', half = `Half the branch is ${calc.fmtFrac(o.r, 32)}, and an outlet can be wider.`;
      if (edge && d <= edge + 1e-6) stop(`The ${name(o.id)} lands on the ${what}. It is ${far(d)} from that point, and the fitting reaches ${far(edge)}.`, o.id); else if (clear <= 1e-6) stop(edge ? `The ${name(o.id)} runs into the ${what} or its weld. It is ${far(d)} from that point, and the fitting reaches ${far(edge)}. ${half}` : `The ${name(o.id)} hangs over the end of the pipe. It is ${far(d)} from the end. ${half}`, o.id);
      else if (clear < o.r * 2 - 1e-6) look(`The ${name(o.id)} is ${far(clear)} at most from the ${what}.`, o.id); }
    on.forEach((p, i) => { for (const q of on.slice(i + 1)) { const d = q.x - p.x, clear = d - p.r - q.r, turned = 180 - turn(p.dir, q.dir), both = `The ${name(p.id)} and the ${name(q.id)}`; if (d <= reach(p.r, q.r, big, turned) + 1e-6) stop(`${both} run into each other. They are ${far(d)} apart, centre to centre.`, q.id);
      else if (clear < 2 * Math.max(p.r, q.r) - 1e-6) look(turned < 1e-6 ? `${both} have ${far(clear)} at most between them.` : `${both} are on different sides of the pipe, ${far(d)} apart along it.`, q.id); } });
    return stops; };
  const piece = (r: Run, mark: string, c: {runs: Run[]; a: string; b: string}, ends: [End, End]): Piece | null => { const {runs} = c;
    const why: string[] = [], say = (w?: string) => { if (w && !why.includes(w)) why.push(w); }, many = runs.length > 1, base = {run: r.id, ...(many ? {runs: runs.map(x => x.id)} : {}), mark, size: r.size, sch: r.sch};
    if (!real(r)) { const text = 'This run starts and ends at the same point. Remove it or move one end.'; problems.push({level: 'stop', text, run: r.id}); return {...base, centre: null, takeA: null, takeB: null, cut: null, why: text, warnings: []}; }
    let sum = 0, got = 0; for (const x of runs) { const l = typed(x.length, 'this run', 'more than zero', 'Enter the centre to centre length of this run.'); if ('v' in l) { sum += l.v; got++; lengths.set(x.id, l.v); continue; } if (x.length.trim()) { say(l.why); problems.push({level: 'stop', text: l.why, run: x.id}); } else { if (!many) say(l.why); if (!x.direct) noLength.push(x.id); } }
    if (many && got < runs.length) say(`This pipe runs through ${count(runs.length - 1, 'branch outlet')}. ${runs.length - got} of its ${runs.length} centre to centre lengths ${runs.length - got === 1 ? 'is' : 'are'} missing.`); const centre = got === runs.length ? sum : null;
    if (!pipeOf(r.size)) say(`Pipe size "${r.size}" is not in the pipe table.`); else if (!pipeOf(r.size).walls.some(w => w.sch.includes(r.sch))) problems.push({level: 'check', text: `${schedule(r.sch)} is not listed for ${r.size}" pipe. Pick the schedule again.`, run: r.id});
    const [A, B] = ends; if (A.take == null) say(A.why); if (B.take == null) say(B.why);
    const warnings = [...new Set([...(A.warnings ?? []), ...(B.warnings ?? [])])], g = s.bw, both = A.bare != null && B.bare != null && !A.pipeOnly && !B.pipeOnly && 'v' in g ? A.bare + B.bare + g.v : null, odd = runs.find(x => x.direct);
    if (odd) { const cannot = many ? 'The pipe runs straight through the branch outlet here, so it is pipe.' : r.joint === 'sw' ? 'Two socket weld fittings cannot be joined straight to each other. They need a piece of pipe between them.' : r.joint === 'thd' ? 'Two threaded female fittings cannot be joined straight to each other. They need a nipple between them.' : A.pipeOnly ?? B.pipeOnly;
      if (!cannot) { const no = [A, B].filter(e => e.take == null).map(e => e.why ?? ''); direct.set(r.id, {run: r.id, size: r.size, centre: both, why: [...new Set(no)].join(' '), warnings});
        if (both != null) { if (centre != null && Math.abs(centre - both) > LOOP_SLACK + 1e-9) problems.push({level: 'stop', text: `The length typed here is ${calc.fmtFtIn(centre)}, but the two fittings welded straight together come to ${calc.fmtFtIn(both)}. Clear the typed length, or put pipe between them.`, run: r.id}); lengths.set(r.id, both); } return null; }
      const text = `This is marked fitting to fitting, no pipe. ${cannot}`; problems.push({level: 'stop', text, run: odd.id}); return {...base, centre, takeA: A.take, takeB: B.take, cut: null, why: text, warnings}; }
    let cut: number | null = null;
    if (!why.length && centre != null && A.take != null && B.take != null) { const c = cutFor(centre, A.take, B.take, [A.into, B.into], r.size, r.joint), fail = (text: string) => { say(text); problems.push({level: 'stop', text, run: r.id}); };
      if (isRefusal(c)) fail(c.error + (both != null && 'v' in g && centre - A.take - B.take >= -g.v - LOOP_SLACK - 1e-9 ? ` Two fittings welded straight to each other come to ${calc.fmtFtIn(both)} here. If that is what this is, mark the run fitting to fitting, no pipe.` : ''));
      else { cut = c.cut; if (c.warning) warnings.push(c.warning); } }
    if (many && centre != null) { const no = crowded(c, ends, centre); if (no.length) { cut = null; no.forEach(say); } }
    return {...base, centre, takeA: A.take, takeB: B.take, cut, why: why.join(' '), warnings};
  };
  const real = (r: Run) => { const a = at.get(r.a), b = at.get(r.b); return !!a && !!b && r.a !== r.b && a.at.some((v, k) => v !== b.at[k]); }, taken = new Set<string>(), endOf = (node: string, run: string) => found.get(node)?.ends.get(run) ?? lack('Nothing is known about one end of this run.');
  for (const r of iso.runs) { if (taken.has(r.id)) continue; const c = chain(r); for (const x of c.runs) taken.add(x.id); const p = piece(r, String(pieces.length + 1), c, [endOf(c.a, c.runs[0].id), endOf(c.b, c.runs.at(-1)!.id)]); if (p) pieces.push(p); }

  // ---- materials
  const all = [...found.values()], items: Item[] = [], undecided = all.filter(f => f.undecided);
  const add = (i: Item) => { const o = items.find(x => x.kind === i.kind && x.name === i.name && x.size === i.size && x.tableId === i.tableId && x.incomplete === i.incomplete); if (o) { o.qty += i.qty; o.runs = join(o.runs, i.runs); o.nodes = join(o.nodes, i.nodes); } else items.push({...i, runs: i.runs && [...i.runs], nodes: i.nodes && [...i.nodes]}); };
  const pipe = new Map<string, Piece[]>(); for (const p of pieces) { const k = `${p.size}|${p.sch}`; pipe.set(k, [...(pipe.get(k) ?? []), p]); }
  for (const g of pipe.values()) { const none = g.filter(p => p.cut == null).length; add({kind: 'pipe', name: `Pipe, ${schedule(g[0].sch)}`, size: g[0].size, qty: g.reduce((n, p) => n + (p.cut ?? 0), 0), unit: 'in', incomplete: none ? `${none} of ${count(g.length, 'piece')} ${none === 1 ? 'has' : 'have'} no cut length, so this total is short.` : undefined, runs: g.flatMap(p => p.runs ?? [p.run])}); }
  // Each fitting lists its own welds. Two fittings welded to each other share one, so it is counted at the first and only noted at the second.
  const shared = new Map<string, Item>();
  for (const f of all) for (const i of f.items) { const r = i.kind === 'weld' && !i.name.startsWith('Branch weld') && i.runs?.length === 1 && direct.has(i.runs[0]) ? i.runs[0] : null; if (r) { const o = shared.get(r); shared.set(r, o ? {...o, nodes: join(o.nodes, i.nodes)} : i); } else add(i); }
  for (const i of shared.values()) add(i);
  if (undecided.length) { const w = `What is at ${count(undecided.length, 'point')} is not decided, so its fittings and welds are not counted.`; for (const i of items) if (i.kind === 'weld') i.incomplete = w; items.push({kind: 'other', name: 'Fitting not decided', size: '', qty: undecided.length, unit: 'each', incomplete: w, nodes: undecided.map(f => f.fitted.node)}); }
  const order = ['pipe', 'fitting', 'flange', 'bolts', 'gasket', 'valve', 'weld', 'other'], rank = (i: Item) => { const n = SIZES.indexOf(i.size.split('x')[0]); return n < 0 ? 999 : n; };
  items.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || rank(b) - rank(a) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  // ---- things said once for the whole drawing
  for (const q of [askMm('root gap', iso.gaps.bw), askMm('socket gap', iso.gaps.sw), askMm('gasket thickness', iso.gaps.gasket)]) if (q) problems.push({level: 'check', text: q});
  for (const k of ['bw', 'sw', 'gasket']) { const w = s.asked.get(k); if (w) problems.push({level: 'stop', text: w}); }
  for (const f of all) problems.push(...f.problems);
  if (noLength.length) problems.push({level: 'check', text: `${count(noLength.length, 'run has', 'runs have')} no length yet.`, run: noLength[0]});
  for (const [what, say] of ASSUMED) { const l = s.assumed.get(what); if (l) problems.push({level: 'check', text: say(l.length), node: l[0]}); }
  const usedTables = new Set(items.map(i => i.tableId)); for (const t of FITTINGS) if (usedTables.has(t.id) && t.note?.startsWith('SAFETY')) problems.push({level: 'check', text: `${fittingName(t)}: ${t.note}`, node: items.find(i => i.tableId === t.id)?.nodes?.[0]});
  if (iso.runs.some(r => r.joint === 'thd')) problems.push({level: 'check', text: `Threaded cut lengths: ${MAKEUP.charAt(0).toLowerCase()}${MAKEUP.slice(1)}`});
  if (iso.runs.some(r => r.joint === 'sw') && !iso.gaps.sw.trim() && GAP_PRESET) problems.push({level: 'check', text: `No socket gap is typed, so ${GAP_PRESET}" is used. Follow the weld procedure if it differs.`});
  const spot = new Map<string, string>(); for (const n of iso.nodes) { const k = n.at.join(), o = spot.get(k); if (o) problems.push({level: 'check', text: 'Two points sit on the same spot but are not joined.', node: n.id}); else spot.set(k, n.id); }
  for (const r of iso.runs) { const a = at.get(r.a), b = at.get(r.b); if (a && b) for (const n of iso.nodes) if (n.id !== r.a && n.id !== r.b && between(n.at, a.at, b.at)) problems.push({level: 'check', text: 'A point sits on the middle of this run but is not joined to it.', node: n.id, run: r.id}); }
  const ran = iso.runs.flatMap(r => { const a = at.get(r.a)?.at, b = at.get(r.b)?.at; return a && b ? [{r, a, b}] : []; }), called = (id: string) => { const p = pieceOf({pieces}, id); return p ? `run ${p.mark}` : 'a run marked fitting to fitting'; };
  ran.forEach((p, i) => { for (const q of ran.slice(i + 1)) { const x = crossing(p.a, p.b, q.a, q.b); if (x && !spot.has(x.join())) problems.push({level: 'check', text: `${cap(called(p.r.id))} and ${called(q.r.id)} cross here but are not joined.`, run: q.r.id, runs: [p.r.id, q.r.id], at: x}); } });

  const where = positions(iso, at, lengths, id => !!found.get(id)?.bent, (id, run) => { const k = found.get(id)?.step; return k?.run === run ? k.by : [0, 0, 0]; }); problems.push(...where.problems);
  const seen = new Set<string>(); return {fitted, pieces, direct, items, place: where.place, problems: problems.filter(p => { const k = `${p.level}|${p.text}|${p.node ?? ''}|${p.run ?? ''}|${p.runs ?? ''}`; return !seen.has(k) && !!seen.add(k); }).sort((a, b) => +(a.level === 'check') - +(b.level === 'check'))};
}
const join = (a?: string[], b?: string[]) => a || b ? [...new Set([...(a ?? []), ...(b ?? [])])] : undefined;
/** Strictly between the two ends, on the line. Exact, because positions are whole numbers. */
export function between(p: V3, a: V3, b: V3): boolean { const u = b.map((v, i) => v - a[i]) as V3, w = p.map((v, i) => v - a[i]) as V3, d = dot(u, w); return d > 0 && d < dot(u, u) && along(u, w); }

/** Where two pipes pass through each other, both past their ends, or null. Whether they do is exact, because positions are whole numbers. */
export function crossing(a: V3, b: V3, c: V3, d: V3): V3 | null {
  const less = (p: V3, q: V3) => p.map((v, i) => v - q[i]) as V3, X = (p: V3, q: V3): V3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], u = less(b, a), v = less(d, c), w = less(c, a), n = X(u, v), nn = dot(n, n); if (!nn || dot(w, n)) return null;
  const s = dot(X(w, v), n), t = dot(X(w, u), n); return s > 0 && s < nn && t > 0 && t < nn ? a.map((k, i) => k + u[i] * s / nn) as V3 : null; }
/** How far apart along a pipe two branches still touch, when one is turned `deg` round the pipe from the other. Less than zero when they never do. */
function reach(r1: number, r2: number, big: number, deg: number): number { let most = -1; for (let i = 0; i <= 360; i++) { const p = deg * i / 360 * Math.PI / 180, q = deg * (360 - i) / 360 * Math.PI / 180, x = r1 * r1 - (big * Math.sin(p)) ** 2, y = r2 * r2 - (big * Math.sin(q)) ** 2; if (p <= Math.PI / 2 + 1e-9 && q <= Math.PI / 2 + 1e-9 && x >= 0 && y >= 0) most = Math.max(most, Math.sqrt(x) + Math.sqrt(y)); } return most; }

/**
 * True positions in inches. The drawing gives directions and the typed lengths give distances.
 * At an eccentric reducer the point is on the centreline of the big side, and the small side starts half the difference in outside diameter above or below it.
 * Only one connected group is placed, the one with the most measured runs, and its first point is 0, 0, 0: two groups with nothing measured between them have no known distance apart.
 */
function positions(iso: Iso, at: Map<string, Node>, lengths: Map<string, number>, bent: (id: string) => boolean, off: (id: string, run: string) => V3 | null) {
  const links = new Map<string, {to: string; step: V3; run: string}[]>(iso.nodes.map(n => [n.id, []])), problems: Problem[] = [];
  for (const r of iso.runs) { const a = at.get(r.a), b = at.get(r.b), l = lengths.get(r.id); if (!a || !b || l == null || bent(r.a) || bent(r.b)) continue; const d = b.at.map((v, i) => v - a.at[i]) as V3, n = Math.sqrt(dot(d, d)); if (!n) continue; const p = off(r.a, r.id), q = off(r.b, r.id); if (!p || !q) continue; const step = d.map((v, i) => p[i] + v / n * l - q[i]) as V3;
    links.get(r.a)!.push({to: r.b, step, run: r.id}); links.get(r.b)!.push({to: r.a, step: step.map(v => -v) as V3, run: r.id}); }
  let best = new Map<string, V3>(), most = 0; const done = new Set<string>();
  for (const n of iso.nodes) { if (done.has(n.id) || !links.get(n.id)!.length) continue; const here = new Map<string, V3>([[n.id, [0, 0, 0]]]), walked = new Set<string>(), queue = [n.id];
    for (let id = queue.shift(); id !== undefined; id = queue.shift()) { done.add(id); const p = here.get(id)!; for (const k of links.get(id)!) { if (walked.has(k.run)) continue; walked.add(k.run); const q = p.map((v, i) => v + k.step[i]) as V3, was = here.get(k.to);
      if (!was) { here.set(k.to, q); queue.push(k.to); continue; } const miss = Math.hypot(...q.map((v, i) => v - was[i]));
      if (miss > LOOP_SLACK + 1e-9) problems.push({level: 'stop', text: `This loop does not close. Going round it the two ways misses by ${calc.fmtFtIn(miss)}. Check the lengths and angles in the loop.`, run: k.run, node: k.to}); } }
    if (walked.size > most) { most = walked.size; best = here; } }
  return {place: best, problems};
}
/** The pipe a run is part of, or undefined where there is none (fitting to fitting). Several runs share one piece when it passes branch outlets. */
export const pieceOf = (w: Pick<Worked, 'pieces'>, run: string): Piece | undefined => w.pieces.find(p => p.run === run || p.runs?.includes(run));
/** Where a figure in this drawing can be checked. */
export const tableRef = (f: {setId?: string; tableId?: string}) => f.setId && f.tableId ? `entry:${tableEntryId(f.setId, f.tableId)}` : null;
