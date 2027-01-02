/**
 * The calculators: what each one asks for, and the sum it does.
 * Every input arrives as the text the person typed. A result carries plain numbers (inches, degrees, feet, °F) and the screen decides how to show them.
 * Missing or unusable input never becomes a number: the result is `wait` (still to be typed) or `error` (cannot be done).
 */
import {calc, isRefusal, type Refusal} from './engine';
import {FITTINGS, SETS, fittingTitle, pipeOf, sizeNote, tableEntryId, type Fitting, type Table} from '../data/tables';

type SetId = keyof typeof SETS;
export type Text = Record<string, string | undefined>;
export type Field =
  | {k: string; label: string; kind: 'len'; placeholder?: string; preset?: string; hint?: string; /** a bare number is always inches here, even with the app set to mm */ inches?: boolean}
  | {k: string; label: string; kind: 'num'; unit: string; placeholder?: string; hint?: string}
  | {k: string; label: string; kind: 'temp'; placeholder?: string; hint?: string}
  | {k: string; label: string; kind: 'opt'; options: [string, string][]; preset?: string; hint?: string};
/** in = a length on the pipe (feet and inches), dim = a dimension or takeoff, exact = never as a fraction */
export type Value = {label: string; v: number; as: 'in' | 'dim' | 'exact' | 'deg' | 'percent' | 'perfoot'; note?: string};
/** A table a result was worked out from, so the screen can show whether anyone has checked it. */
export type Used = {setId: SetId; table: Table; block: string};
export type SupportGroup = Used & {row: Record<string, number | null | undefined>};
export type Done = {main: Value; rows: Value[]; note?: string; /** shown above the answer */ warnings?: string[]; drawing?: Record<string, number>; uses: Used[]};
/** Shortest span first. `tightest` is the smallest number in any document, `from` every document that gives it, `overAshrae` whether some span is longer than the short end of ASHRAE's 8 to 10 ft, `ashraeLeads` whether every span is. */
export type Supports = {groups: SupportGroup[]; tightest: number; from: SupportGroup[]; overAshrae: boolean; ashraeLeads: boolean; uses: Used[]};
export type Result = {wait: string} | Refusal | Done | Supports;
export type Calculator = {id: string; name: string; hint: string; /** uses the pipe size at the top of the screen */ sized?: boolean; drawing?: string; sketch?: string[]; fields: (t: Text, size: string) => Field[]; run: (t: Text, size: string) => Result; confirm?: string};

const table = (setId: SetId, id: string) => SETS[setId].tables.find(t => t.id === id);
export const used = (setId: SetId, t: Table): Used => ({setId, table: t, block: `${tableEntryId(setId, t.id)}.values`});

// ---- reading what was typed
class Stop extends Error { constructor(public result: {wait: string} | Refusal) { super('stopped'); } }
const wait = (w: string): never => { throw new Stop({wait: w}); };
const refuse = (e: string): never => { throw new Stop({error: e}); };
const ok = <T>(r: T | Refusal): T => { if (isRefusal(r)) throw new Stop(r); return r as T; };
const guarded = (f: Calculator['run']): Calculator['run'] => (t, size) => { try { return f(t, size); } catch (e) { if (e instanceof Stop) return e.result; throw e; } };
const text = (t: Text, k: string, preset = '') => (t[k] ?? preset).trim();
/** null = not typed yet. Text that cannot be read with certainty is refused, never skipped. */
function length(t: Text, k: string, name: string, preset?: string): number | null {
  const s = text(t, k, preset); if (!s) return null;
  return calc.parseLen(s) ?? refuse(`Could not read "${s}" as a length for ${name}. Type it again.`);
}
export const readNumber = (s: string): number | null => /^-?(\d+\.?\d*|\.\d+)$/.test(s.trim()) ? +s : null;
function number(t: Text, k: string, name: string): number | null { const s = text(t, k); return s ? readNumber(s) ?? refuse(`Could not read "${s}" as a number for ${name}. Type it again.`) : null; }

/**
 * A pressure or temperature is stored together with the unit it was typed in ("25 psig", "-5 C").
 * Changing the display unit later converts it; it can never turn 25 psig into 25 kPa.
 */
export type Unit = 'psig' | 'kPa' | 'F' | 'C';
export type Reading = {typed: string; n: number; unit: Unit; /** psig or °F */ base: number};
export const packReading = (typed: string, unit: Unit) => typed.trim() === '' ? '' : `${typed.trim()} ${unit}`;
export function readReading(s: string | undefined, kind: 'press' | 'temp'): Reading | null {
  const m = /^(\S+) (psig|kPa|F|C)$/.exec((s ?? '').trim()), n = m && readNumber(m[1]); if (!m || n == null) return null; // no unit stored: do not guess one
  const unit = m[2] as Unit; if ((unit === 'psig' || unit === 'kPa') !== (kind === 'press')) return null;
  return {typed: m[1], n, unit, base: unit === 'kPa' ? calc.kpaToPsi(n) : unit === 'C' ? calc.cToF(n) : n};
}
/** The same reading in another unit. Typed text comes back untouched when the unit has not changed. */
export function readingIn(r: Reading, unit: Unit): string { if (r.unit === unit) return r.typed; return String(+(unit === 'kPa' ? calc.psiToKpa(r.base) : unit === 'C' ? calc.fToC(r.base) : r.base).toFixed(unit === 'psig' ? 2 : 1)); }

// ---- takeoffs. The fitting pages and the cut length calculators both use these, so they cannot disagree.
export type Joint = 'thd' | 'sw' | 'bw';
export const engagement = (size: string): number | null => table('threads', 'npt')?.rows[size]?.EN ?? null;
export type Takeoff = {/** which end of the fitting, when it matters */ end: string; from: 'thd' | 'sw' | 'bw' | 'flange'; /** published dimension */ dim: number; /** null when it cannot be worked out */ take: number | null; engagement?: number | null; why?: string};
const PORTS: Partial<Record<string, [string, string][]>> = {
  'thd-90': [['A', '']], 'thd-45': [['C', '']], 'thd-tee': [['A', '']], 'thd-street90': [['A', 'female end']],
  'sw-90': [['A', '']], 'sw-45': [['A', '']], 'sw-tee': [['A', '']],
  'bw-90lr': [['A', '']], 'bw-90sr': [['A', '']], 'bw-45': [['B', '']], 'bw-tee': [['C', 'run'], ['M', 'outlet']], 'bw-redtee': [['C', 'run'], ['M', 'outlet']],
  'fl-wn': [['Y', '']],
};
/** Every takeoff a fitting has at this row. A blank dimension gives no takeoff at all. */
export function takeoffs(t: Table, rowKey: string): (Takeoff & {port: string})[] {
  const row = t.rows[rowKey]; if (!row) return [];
  return (PORTS[t.drawing] ?? []).flatMap(([port, end]): (Takeoff & {port: string})[] => {
    const dim = row[port]; if (dim == null) return [];
    if (t.drawing.startsWith('thd')) return [{port, ...threadedTake(dim, rowKey, end)}];
    return [{port, end, from: t.drawing === 'fl-wn' ? 'flange' : t.drawing.startsWith('sw') ? 'sw' : 'bw', dim, take: dim}];
  });
}
/**
 * Fittings that sit in the line, or close it. The published length is end to end, so a pipe drawing measures to the centre of the fitting and each side takes half.
 * A cap closes the line, so the run is measured to the outside end of the cap and the whole length comes off. Socket weld unions are not here: their table gives a range, not a length.
 */
const LINE: Partial<Record<string, [key: string, share: number]>> = {'bw-conc': ['H', .5], 'bw-ecc': ['H', .5], 'bw-cap': ['E', 1], 'sw-coupling': ['E', .5], 'thd-coupling': ['W', .5], 'thd-reducer': ['L', .5], 'thd-union': ['L', .5]};
/** `size` is the pipe on the side being worked out: a reducer has a different make-up at each end. */
export function lineTakeoff(t: Table, rowKey: string, size: string): Takeoff | null {
  const l = LINE[t.drawing], n = l && t.rows[rowKey]?.[l[0]]; if (!l || n == null) return null; const dim = n * l[1];
  return t.drawing.startsWith('thd') ? threadedTake(dim, size) : {end: '', from: t.drawing.startsWith('sw') ? 'sw' : 'bw', dim, take: dim};
}
/** Any threaded end: centre to end, less the make-up for that pipe size. */
export function threadedTake(dim: number, size: string, end = ''): Takeoff { const e = engagement(size), r = e == null ? null : calc.takeoffThreaded({centreToEnd: dim, engagement: e});
  return {end, from: 'thd', dim, engagement: e, take: typeof r === 'number' ? r : null, why: e == null ? 'No thread make-up is listed for this size.' : isRefusal(r) ? r.error : undefined}; }
/** The rows of a table that the gaps list names as having no maker's sheet. Read from that list, so there is no second copy to go stale. */
export const WEAK_ROWS: Record<string, string[]> = Object.fromEntries(([['bw-redtee', 'Reducing tees'], ['bw-conc', 'Concentric reducers'], ['bw-ecc', 'Eccentric reducers']] as const).map(([id, name]) =>
  [id, (SETS.buttweld.gaps.find(g => g.startsWith(`${name} with no maker's sheet`))?.split(':').pop() ?? '').replace(/\.$/, '').split(',').map(r => r.trim().replace(' x ', 'x')).filter(Boolean)]));
const inGaps = (setId: SetId, start: string) => SETS[setId].gaps.find(g => g.startsWith(start));
/** Everything known against one row of a table: its own note, disagreeing or missing maker's sheets, and a table with one source. `port` is the end used, when it matters. */
export function cautions(t: Table, row: string, port?: string): string[] {
  const big = pipeOf(row.split('x')[0])?.od ?? 0;
  return [sizeNote(t, row), t.id === 'bw-45' && row === '14' && inGaps('buttweld', '45° elbow NPS 14'), WEAK_ROWS[t.id]?.includes(row) && `No maker's sheet was found for ${row.replace('x', ' x ')} in. Measure this one before you cut.`,
    t.id === 'bw-tee' && port !== 'C' && big >= 14 && 'Measure the outlet before you cut. On runs of 14 in and larger, B16.9 only recommends this figure.', t.id === 'fl-wn-300' && row === '24' && inGaps('flanges', '24 in Class 300'),
    t.check === 'one-source' && 'Only one published source was found for this table. Measure the fitting before you cut.'].filter((x): x is string => !!x);
}
/**
 * The one rule for a cut length, for the calculators and the drawings. Centre to centre less both takeoffs, and then whether the pipe can really go in.
 * Pipe goes inside a socket or a thread, so a short piece can have the right sum and still not go together: the fittings meet first.
 * `into` is how far it goes in at each end (a socket depth less the gap): null when that is not known, undefined where there is no fitting.
 * No source gives a smallest space for welding or for a wrench, so none is named. The space there is gets stated, and the person judges it.
 */
export function cutFor(centre: number, takeA: number, takeB: number, into: (number | null | undefined)[], size: string, joint: Joint): {cut: number; warning?: string} | Refusal {
  const known = into.reduce<number>((n, v) => n + (v ?? 0), 0), touch = takeA + takeB + known, near = Math.round(touch * 16) / 16, x = near < 12 ? calc.fmtFrac(near) : calc.fmtFtIn(near), blind = into.filter(v => v === null).length, two = into.every(v => v !== undefined);
  const room = `Make sure there is room ${joint === 'thd' ? 'for a wrench' : 'to weld'}.`, deeper = joint === 'sw' ? ' The socket depth in the table is a minimum, so the real fitting can be deeper' : '';
  const limit = (blind ? `It has to be longer than ${x} centre to centre, and more again for the socket whose depth is not in the tables.` : two ? `The fittings touch at ${x} centre to centre, so it has to be longer than that.` : `The end of the pipe is level with the face of the fitting at ${x}, so it has to be longer than that.`) + (deeper && `${deeper}.`);
  const r = calc.cutLength({centreToCentre: centre, takeoffA: takeA, takeoffB: takeB}); if (isRefusal(r)) return known > 0 && centre > 0 ? {error: `${r.error} ${limit}`} : r; const {cut} = r;
  if (!known && !blind) return {cut}; if (known > 0 && centre <= Math.max(touch, near) + 1e-6) return {error: limit};
  const space = centre - touch, tiny = space < 1 / 32, say = tiny ? '1/32"' : calc.fmtFrac(Math.floor(space * 32 + 1e-6) / 32, 32), usual = table('socketweld', 'sw-coupling-3000')?.rows[size]?.J ?? 0; // rounded down, so it never says there is more than there is
  if (blind) return space < blind * usual ? {cut, warning: 'This pipe is very short, and the depth of a socket here is not in the tables. Check that the fittings do not meet before it is all the way in.'}
    : two && space < blind * usual + 1 - 1e-9 ? {cut, warning: `The depth of a socket here is not in the tables, so the space between the fitting faces is not known. It is less than ${say}. ${room}`} : {cut};
  return two && space < 1 - 1e-9 ? {cut, warning: `${tiny ? 'Less than' : 'Only'} ${say} between the fitting faces. ${room}${deeper && `${deeper} and leave less.`}`} : {cut};
}
/** A gap or gasket over this is more likely to be millimetres typed without the mm. Only a reason to ask, not a limit on anything. */
const ASK_MM = {'root gap': 1 / 4, 'gasket thickness': 1 / 4, 'socket gap': 1 / 8};
/** The question to ask about a typed gap, or null. Not asked when the unit was typed. */
export function askMm(what: keyof typeof ASK_MM, typed: string | undefined): string | null {
  const t = (typed ?? '').trim(), v = t && !/m$/i.test(t) ? calc.parseLen(t) : null; return v != null && v > ASK_MM[what] + 1e-9 ? `The ${what} is typed as ${t}. That is ${Number.isInteger(v * 64) ? calc.fmtFrac(v, 64).replace('"', '') : +v.toFixed(3)} in. Did you mean mm?` : null; }
export const MAKEUP = 'It depends on make-up: how deep your die is set and how hard the joint is pulled up both change it. Make up one joint, measure it, and compare before you cut.';

// ---- cut length
export type EndChoice = {id: string; label: string; fitting: Fitting; port: string; row: string; take: Takeoff};
export const JOINT_OF = (t: Fitting): Joint | null => t.drawing.startsWith('thd') ? 'thd' : t.drawing.startsWith('sw') ? 'sw' : t.drawing.startsWith('bw') || t.drawing === 'fl-wn' ? 'bw' : null;
export const isTee = (t: Fitting) => t.drawing.endsWith('-tee');
const label = (t: Fitting, port: string, row?: string) => { const e = PORTS[t.drawing]?.find(p => p[0] === port)?.[1]; return fittingTitle(t) + (row?.includes('x') ? ` ${row.split('x').map(n => n + '"').join(' × ')}` : '') + (e ? `, ${e}` : ''); };
const REDTEE = FITTINGS.find(t => t.drawing === 'bw-redtee');
/** Fittings of this joint type that have a figure where this pipe size joins them. A reducing tee is listed under its run size and under its outlet size. */
export const endChoices = (joint: Joint, size: string): EndChoice[] => [
  ...FITTINGS.filter(t => JOINT_OF(t) === joint && t !== REDTEE).flatMap(t => takeoffs(t, size).filter(o => o.take != null).map(o => ({id: `${t.id}.${o.port}`, label: label(t, o.port), fitting: t, port: o.port, row: size, take: o}))),
  ...(joint === 'bw' && REDTEE ? Object.keys(REDTEE.rows).flatMap(row => { const [run, outlet] = row.split('x'); return takeoffs(REDTEE, row).filter(o => o.take != null && (o.port === 'M' ? outlet : run) === size).map(o => ({id: `${REDTEE.id}.${o.port}.${row}`, label: label(REDTEE, o.port, row), fitting: REDTEE, port: o.port, row, take: o})); }) : [])];
/** Name for a stored choice, whether or not it exists at this size. */
const choiceName = (id: string) => { const [tid, port, row] = id.split('.'), t = FITTINGS.find(f => f.id === tid); return t && port ? label(t, port, row) : null; };
/** A reducing tee is a different length from the straight tees in these tables. */
export const TEE_WARNING: Record<Joint, string> = {bw: 'This figure is for a straight tee, all three openings the same size. For a reducing tee, pick it by size from the list.', sw: 'This figure is for a straight tee, all three openings the same size. A reducing tee can be longer. Measure it and pick "Type my own takeoff".', thd: 'This figure is for a straight tee, all three openings the same size. A reducing tee is a different length. Measure it and pick "Type my own takeoff".'};
const PLAIN = 'plain', OWN = 'own';
/** A takeoff typed for one pipe size is kept under that size and is not offered at another. */
const ownKey = (end: 'a' | 'b', size: string) => `t${end}@${size}`;
const OWN_LABEL: Record<Joint, string> = {thd: 'takeoff, make-up already taken off', sw: 'centre to socket bottom', bw: 'centre to weld face'};
export const GAP_PRESET = SETS.socketweld.gap ? '1/16' : undefined;

function cutLength(joint: Joint): Pick<Calculator, 'fields' | 'run' | 'sized'> {
  const NAMES = {a: 'end A', b: 'end B'};
  return {
    sized: true,
    fields: (t, size) => {
      const options: [string, string][] = [[PLAIN, 'Plain end, no fitting'], ...endChoices(joint, size).map(e => [e.id, e.label] as [string, string]), [OWN, 'Type my own takeoff']];
      const end = (k: 'a' | 'b'): Field[] => { const v = text(t, k), gone = v && !options.some(o => o[0] === v) ? choiceName(v) : null;
        return [{k, label: `Fitting at ${NAMES[k]}`, kind: 'opt', options, hint: gone ? `Not available at ${size}": ${gone}. Pick again.` : undefined}, ...(v === OWN ? [{k: ownKey(k, size), label: `At ${NAMES[k]}: ${OWN_LABEL[joint]}`, kind: 'len' as const, hint: `For ${size}" pipe only`}] : [])]; };
      return [{k: 'cc', label: 'Centre to centre', kind: 'len'}, ...end('a'), ...end('b'),
        ...(joint === 'thd' ? [] : joint === 'sw' ? [{k: 'gap', label: 'Gap at the bottom of each socket', kind: 'len' as const, preset: GAP_PRESET, placeholder: 'Per the weld procedure'}] : [{k: 'gap', label: 'Root gap at each weld', kind: 'len' as const, placeholder: 'Per the weld procedure'}])];
    },
    run: guarded((t, size) => {
      const cc = length(t, 'cc', 'centre to centre') ?? wait('Enter the centre to centre length.');
      const pick = (k: 'a' | 'b') => text(t, k) || wait(`Pick what is on ${NAMES[k]}. Pick plain end if there is no fitting.`);
      const picks = {a: pick('a'), b: pick('b')}, welds = [picks.a, picks.b].filter(p => p !== PLAIN).length;
      const uses: Used[] = [], add = (u: Used) => { if (!uses.some(x => x.block === u.block)) uses.push(u); };
      let flange = false; const warnings: string[] = [], warn = (w: string | null) => { if (w && !warnings.includes(w)) warnings.push(w); };
      // Fittings are checked before the gap is asked for, so a choice left over from another size is reported first.
      const end = (k: 'a' | 'b'): {dim: number; plain: boolean; own: boolean; thread?: number; into: number | null | undefined} => {
        const p = picks[k];
        if (p === PLAIN) return {dim: 0, plain: true, own: false, into: undefined};
        if (p === OWN) return {dim: length(t, ownKey(k, size), `the takeoff at ${NAMES[k]}`) ?? wait(`Enter the ${OWN_LABEL[joint]} at ${NAMES[k]}, for ${size}" pipe.`), plain: false, own: true, into: joint === 'thd' ? engagement(size) ?? 0 : joint === 'sw' ? null : 0};
        const c = endChoices(joint, size).find(e => e.id === p);
        if (!c) { const n = choiceName(p); return refuse(n ? `${n} at ${NAMES[k]} has no figure for ${size}" pipe. Pick the fitting again.` : `The fitting at ${NAMES[k]} is not known for ${size}" pipe. Pick it again.`); }
        add(used(c.fitting.fam, c.fitting)); if (joint === 'thd') add(used('threads', table('threads', 'npt')!)); if (c.take.from === 'flange') flange = true;
        for (const own of cautions(c.fitting, c.row, c.port)) warn(`${c.label}: ${own}`); if (isTee(c.fitting)) warn(TEE_WARNING[joint]);
        return {dim: c.take.dim, plain: false, own: false, thread: c.take.take!, into: joint === 'thd' ? c.take.engagement ?? 0 : joint === 'sw' ? c.fitting.rows[c.row].J ?? null : 0};
      };
      const A = end('a'), B = end('b');
      const gap = joint === 'thd' || !welds ? 0 : length(t, 'gap', 'the gap', joint === 'sw' ? GAP_PRESET : undefined) ?? wait('Enter the gap. Use 0 if there is none.');
      if (gap < 0) refuse('The gap cannot be negative.'); if (joint !== 'thd' && welds) warn(askMm(joint === 'sw' ? 'socket gap' : 'root gap', t.gap));
      const net = (e: ReturnType<typeof end>, k: 'a' | 'b') => { if (e.plain) return 0; if (joint === 'thd') return e.own ? e.dim : e.thread!; if (e.dim <= 0) refuse(`The ${OWN_LABEL[joint]} at ${NAMES[k]} must be more than zero.`); return ok(calc.takeoffSocket({centreToBottom: e.dim, gap})); };
      const takeA = net(A, 'a'), takeB = net(B, 'b'), r = ok(cutFor(cc, takeA, takeB, [A, B].map(e => joint === 'sw' && e.into ? Math.max(0, e.into - gap) : e.into), size, joint)) as {cut: number; warning?: string}; warn(r.warning ?? null);
      const why = (e: ReturnType<typeof end>) => e.plain ? 'plain end' : e.own ? (joint === 'thd' ? 'as you typed it' : 'as you typed it, plus the gap') : joint === 'thd' ? 'centre to end less thread make-up' : 'table figure plus the gap';
      return {main: {label: 'Cut length', v: r.cut, as: 'in'}, uses, warnings,
        rows: [{label: 'Exact', v: r.cut, as: 'exact'}, {label: 'Taken off at end A', v: takeA, as: 'dim', note: why(A)}, {label: 'Taken off at end B', v: takeB, as: 'dim', note: why(B)}, ...(gap && welds ? [{label: welds === 2 ? 'Gaps, both ends together' : 'Gap', v: gap * welds, as: 'dim' as const, note: 'already included above'}] : [])],
        note: [joint === 'thd' ? welds ? `The takeoff is the centre to end less thread make-up. ${MAKEUP}` : '' : joint === 'sw' ? welds ? 'The gap is taken once per socket. Follow the weld procedure if it differs.' : '' : welds ? 'The root gap is taken once per weld. Use the figure in your weld procedure.' : '',
          flange ? 'At a flange, measure from the gasket face, raised face included. No allowance is made for the gasket.' : ''].filter(Boolean).join(' ') || undefined};
    }),
  };
}

// ---- the list
const ANGLES: [string, string][] = [['45', '45°'], ['60', '60°'], ['22.5', '22.5°'], ['30', '30°']];
const angleFields = (t: Text, options: [string, string][]): Field[] => [{k: 'ang', label: 'Fitting angle', kind: 'opt', options, preset: '45'}, ...(t.ang === 'other' ? [{k: 'oa', label: 'Your angle', kind: 'num' as const, unit: 'degrees'}] : [])];
const angle = (t: Text) => { const a = text(t, 'ang', '45'); return a === 'other' ? number(t, 'oa', 'the angle') : readNumber(a); };
const SLOPE = {ipf: ['Inches per foot', 'inPerFt'], pct: ['Percent', 'percent'], deg: ['Degrees', 'degrees'], tot: ['Total drop', 'drop']} as const;
const elbowKey = (size: string) => `own@${size}`;

export const CALCS: Calculator[] = [
  {id: 'offset', name: 'Simple offset', hint: 'Set, run and travel', drawing: 'offset-simple', sketch: ['set', 'run', 'travel', 'angle'],
    fields: t => [...angleFields(t, [...ANGLES, ['90', '90°'], ['other', 'Other']]), {k: 'set', label: 'Set (the offset)', kind: 'len'}, {k: 'run', label: 'Run, if known', kind: 'len'}, {k: 'travel', label: 'Travel, if known', kind: 'len'}],
    run: guarded(t => {
      const set = length(t, 'set', 'the set'), run = length(t, 'run', 'the run'), travel = length(t, 'travel', 'the travel'), known = [set, run, travel].filter(x => x != null).length;
      if (!known) wait('Enter the set, the run or the travel.');
      if (known === 3) refuse('Enter only two of set, run and travel. Clear one and it will be worked out.');
      const a = known === 1 ? angle(t) ?? wait('Enter the angle, or a second length.') : null, r = ok(calc.simpleOffset({set, run, travel, angle: a}));
      return {drawing: r, main: {label: 'Travel, centre to centre', v: r.travel, as: 'in'}, rows: [{label: 'Travel, exact', v: r.travel, as: 'exact'}, {label: 'Set', v: r.set, as: 'in'}, {label: 'Run', v: r.run, as: 'in'}, {label: 'Angle', v: r.angle, as: 'deg'}], uses: [],
        note: known === 2 ? 'You entered two lengths, so the angle is worked out from them. The fitting angle picked above is not used.' : undefined};
    })},
  {id: 'rolling', name: 'Rolling offset', hint: 'Rise, roll and travel', drawing: 'offset-rolling', sketch: ['rise', 'roll', 'trueOffset', 'travel', 'angle'],
    fields: t => [{k: 'rise', label: 'Rise (up or down)', kind: 'len'}, {k: 'roll', label: 'Roll (side to side)', kind: 'len'}, ...angleFields(t, [...ANGLES, ['other', 'Other']])],
    run: guarded(t => {
      const rise = length(t, 'rise', 'the rise') ?? wait('Enter the rise.'), roll = length(t, 'roll', 'the roll') ?? wait('Enter the roll.'), a = angle(t) ?? wait('Enter the angle.'), r = ok(calc.rollingOffset({rise, roll, angle: a}));
      return {drawing: {rise, roll, trueOffset: r.trueOffset, travel: r.travel, run: r.run, angle: r.angle, rollAngle: r.rollAngle}, main: {label: 'Travel, centre to centre', v: r.travel, as: 'in'},
        rows: [{label: 'Travel, exact', v: r.travel, as: 'exact'}, {label: 'True offset', v: r.trueOffset, as: 'in'}, {label: 'Run (advance)', v: r.run, as: 'in'}, {label: 'Roll angle', v: r.rollAngle, as: 'deg', note: 'turned up from level'}], uses: []};
    })},
  {id: 'odd', name: 'Odd-angle elbow', hint: 'Cut any angle from a 90', drawing: 'elbow-odd', sketch: ['angle', 'radius', 'takeoff', 'back', 'centre', 'throat'], sized: true,
    fields: (t, size) => [{k: 'ang', label: 'Angle you need', kind: 'num', unit: 'degrees'}, {k: 'rad', label: 'Cut from', kind: 'opt', options: [['lr', 'Long radius 90'], ['sr', 'Short radius 90'], ['own', 'Type the radius']], preset: 'lr'}, ...(t.rad === 'own' ? [{k: elbowKey(size), label: 'Centreline radius', kind: 'len' as const, hint: `For ${size}" pipe only`}] : [])],
    run: guarded((t, size) => {
      const a = number(t, 'ang', 'the angle') ?? wait('Enter the angle.'), from = text(t, 'rad', 'lr'), tb = from === 'own' ? null : table('buttweld', from === 'sr' ? 'bw-90sr' : 'bw-90lr')!;
      const radius = (tb ? tb.rows[size]?.A ?? refuse(`No ${from === 'sr' ? 'short' : 'long'} radius 90 is listed for ${size}" pipe. Pick "Type the radius" and measure your elbow.`) : length(t, elbowKey(size), 'the radius')) ?? wait(`Enter the centreline radius for ${size}" pipe.`);
      const od = pipeOf(size).od, r = ok(calc.oddElbow({angle: a, radius, od}));
      return {drawing: {angle: a, radius, od, ...r}, main: {label: 'Takeoff', v: r.takeoff, as: 'dim'}, uses: tb ? [used('buttweld', tb)] : [], warnings: tb && sizeNote(tb, size) ? [sizeNote(tb, size)!] : [],
        rows: [{label: 'Mark on the outside (heel)', v: r.back, as: 'dim'}, {label: 'Mark on the centreline', v: r.centre, as: 'dim'}, {label: 'Mark on the inside (throat)', v: r.throat, as: 'dim'}, {label: 'Elbow radius used', v: radius, as: 'dim'}, {label: 'Pipe outside diameter used', v: od, as: 'exact'}],
        note: 'Measure the marks from the good face of the 90, along the elbow. No allowance is made for the width of the cut or for grinding.'};
    })},
  {id: 'cut-thd', name: 'Cut length, threaded', hint: 'Takeoff less thread make-up', ...cutLength('thd')},
  {id: 'cut-sw', name: 'Cut length, socket weld', hint: 'With the gap at the socket bottom', ...cutLength('sw')},
  {id: 'cut-bw', name: 'Cut length, butt weld', hint: 'With the root gap', ...cutLength('bw')},
  {id: 'slope', name: 'Slope', hint: 'Per foot, percent, degrees or drop', drawing: 'slope', sketch: ['run', 'drop', 'degrees'],
    fields: t => { const by = (t.by && t.by in SLOPE ? t.by : 'ipf') as keyof typeof SLOPE;
      return [{k: 'run', label: 'Length of run, measured level', kind: 'len'}, {k: 'by', label: 'I know the', kind: 'opt', options: Object.entries(SLOPE).map(([k, v]) => [k, v[0]] as [string, string]), preset: 'ipf'}, by === 'pct' ? {k: 'pct', label: 'Percent', kind: 'num', unit: '%'} : by === 'deg' ? {k: 'deg', label: 'Degrees', kind: 'num', unit: 'degrees'} : {k: by, label: SLOPE[by][0], kind: 'len', inches: by === 'ipf'}]; },
    run: guarded(t => {
      const run = length(t, 'run', 'the run') ?? wait('Enter the run.'), by = (t.by && t.by in SLOPE ? t.by : 'ipf') as keyof typeof SLOPE, name = SLOPE[by][0].toLowerCase();
      const x = (by === 'pct' || by === 'deg' ? number(t, by, name) : length(t, by, name)) ?? wait(`Enter the ${name}.`), r = ok(calc.slope({run, [SLOPE[by][1]]: x}));
      return {drawing: {run: r.run, drop: r.drop, degrees: r.degrees}, main: {label: 'Drop over the run', v: r.drop, as: 'in'}, rows: [{label: 'Drop, exact', v: r.drop, as: 'exact'}, {label: 'Drop per foot', v: r.inPerFt, as: 'perfoot'}, {label: 'Percent', v: r.percent, as: 'percent'}, {label: 'Degrees', v: r.degrees, as: 'deg'}], uses: []};
    }),
    confirm: 'Which way suction, oil and relief lines slope, and how much, comes from the job spec and the drawings, not from this app.'},
  {id: 'expansion', name: 'Thermal expansion', hint: 'Carbon steel growth and shrink',
    fields: () => [{k: 'run', label: 'Length of run', kind: 'len'}, {k: 't1', label: 'Temperature when installed', kind: 'temp'}, {k: 't2', label: 'Operating temperature', kind: 'temp'}],
    run: guarded(t => {
      const run = length(t, 'run', 'the run') ?? wait('Enter the run.'), t1 = readReading(t.t1, 'temp') ?? wait('Enter the temperature when installed.'), t2 = readReading(t.t2, 'temp') ?? wait('Enter the operating temperature.');
      const tb = table('expansion', 'cs')!, keys = Object.keys(tb.rows).map(Number).sort((a, b) => a - b), lo = keys[0], hi = keys[keys.length - 1];
      const at = (f: number) => { // straight line between the two published rows on either side, never past the ends
        const above = keys.find(k => k >= f), below = keys.findLast(k => k <= f), a = above == null ? null : tb.rows[above].E, b = below == null ? null : tb.rows[below].E;
        if (above == null || below == null || a == null || b == null) return refuse(`The published table covers ${lo} to ${hi} °F (${calc.fToC(lo).toFixed(0)} to ${calc.fToC(hi).toFixed(0)} °C). Nothing is shown outside it.`);
        return above === below ? a : b + (a - b) * (f - below) / (above - below); };
      const from = at(t1.base), to = at(t2.base), r = ok(calc.expansion({lengthFt: run / 12, inPer100ftFrom: from, inPer100ftTo: to})), size = Math.abs(r.change);
      return {main: {label: r.change < 0 ? 'Pipe gets shorter by' : r.change > 0 ? 'Pipe gets longer by' : 'No change in length', v: size, as: 'in'}, rows: [{label: 'Exact', v: size, as: 'exact'}], uses: [used('expansion', tb)], note: 'Free movement only. This does not check stress, loops or the load on anchors.'};
    }),
    confirm: 'Flexibility and anchors must be checked to ASME B31.5 by the designer.'},
  {id: 'support', name: 'Support spacing', hint: 'Hanger spacing and rod size', sized: true, fields: () => [],
    run: (_t, size) => {
      const groups = SETS.supports.tables.filter(t => t.rows[size]?.S != null).map(t => ({...used('supports', t), row: t.rows[size]})).sort((a, b) => a.row.S! - b.row.S!);
      if (!groups.length) return {error: `No support spacing is listed for ${size}" pipe, so nothing is shown. Use the job spec.`};
      const tightest = groups[0].row.S!;
      return {groups, tightest, from: groups.filter(g => g.row.S === tightest), overAshrae: groups.some(g => g.row.S! > 8), ashraeLeads: tightest > 8, uses: groups.map(({setId, table, block}) => ({setId, table, block}))};
    },
    confirm: 'Confirm against ASME B31.5, CSA B52 and the job spec. Insulation, valves, frost and ice all shorten the span.'},
];
export const calcById = (id: string) => CALCS.find(c => c.id === id);
