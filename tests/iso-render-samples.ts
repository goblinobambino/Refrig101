/** Made-up drawings that between them use every symbol. For tests and for looking at, not shipped. */
import type {Iso, Joint, Node, Part, Run, TitleBlock, V3, ValveType} from '../src/domain/iso/types';

const title = (drawing: string): TitleBlock => ({job: 'Plant 2 ammonia, “sample”', drawing, line: '4"-HGD-101', service: 'Hot gas defrost', by: 'Test', date: '2027-01-01', rev: '0', notes: 'Sample drawing only. Slope is not shown.\nValve tags by others, ½" drains, Ø and 45° print properly.'});
export function maker(name: string) {
  const iso: Iso = {v: 1, kind: 'iso', nodes: [], runs: [], notes: [], north: 0, gaps: {bw: '1/8', sw: '', gasket: ''}, title: title(name)};
  const node = (at: V3, part: Part = {kind: 'auto'}, tag?: string): string => { const old = iso.nodes.find(n => n.at.every((v, i) => v === at[i])); if (old) { if (part.kind !== 'auto') old.part = part; if (tag) old.tag = tag; return old.id; } const n: Node = {id: 'n' + (iso.nodes.length + 1), at, part, tag}; iso.nodes.push(n); return n.id; };
  const run = (a: V3, b: V3, size = '4', joint: Joint = 'bw', length = '', more: Partial<Run> = {}) => { const r: Run = {id: 'r' + (iso.runs.length + 1), a: node(a), b: node(b), size, sch: size === '4' ? '40' : '80', joint, length, ...more}; iso.runs.push(r); return r.id; };
  return {iso, node, run, note: (at: V3, text: string) => { iso.notes.push({id: 't' + (iso.notes.length + 1), at, text}); }};
}

/** The sort of line he would really draw. */
export function lineSample(): Iso {
  const {iso, node, run, note} = maker('Discharge to condenser'); iso.gaps = {bw: '1/8', sw: '1/16', gasket: '1/16'};
  node([0, 0, 0], {kind: 'equipment', name: 'Compressor C-1'});
  run([0, 0, 0], [0, 2, 0], '4', 'bw', '1\' 6"'); node([0, 2, 0], {kind: 'flange', cls: '300', pair: true});
  run([0, 2, 0], [0, 4, 0], '4', 'bw', '2\' 3-1/2'); run([0, 4, 0], [0, 4, 3], '4', 'bw', '9\' 0'); run([0, 4, 3], [2, 4, 3], '4', 'bw', '3\' 2-1/4');
  node([2, 4, 3], {kind: 'valve', valve: 'globe', ends: 'flanged', cls: '300', length: '14'}, 'HGV-12');
  run([2, 4, 3], [5, 4, 3], '4', 'bw', '12\' 3-5/8'); run([5, 4, 3], [8, 4, 3], '4', 'bw', '21\' 0', {broken: true}); run([8, 4, 3], [8, 4, 5], '4', 'bw', '6\' 0', {weld: 'field'});
  run([5, 4, 3], [5, 2, 3], '3/4', 'sw', '1\' 2'); run([5, 2, 3], [5, 1, 3], '3/4', 'sw', '5-1/2'); node([5, 4, 3], {kind: 'outlet', style: 'olet', take: '3-3/8'}); node([5, 2, 3], {kind: 'valve', valve: 'ball', ends: 'sw', length: '2-3/4'}, 'V-3'); run([5, 1, 3], [5, 1, 1], '3/4', 'sw', ''); node([5, 1, 1], {kind: 'cap'});
  run([8, 4, 5], [10, 4, 5], '4', 'bw', '2\' 0'); node([10, 4, 5], {kind: 'reducer', shape: 'ecc', flat: 'bottom'}); run([10, 4, 5], [12, 4, 5], '3', 'bw', '3\' 0'); run([12, 4, 5], [13, 5, 5], '3', 'bw', '1\' 11'); run([13, 5, 5], [15, 5, 5], '3', 'bw', '4\' 4'); node([15, 5, 5], {kind: 'open'}, 'To condenser');
  note([7, 4, 3], 'Pipe support here, by others'); note([1, 2, 6], 'Insulate after test');
  return iso;
}
/** Branches welded onto a header that runs straight through: up, down, out to the side, and one header standing up. */
export function outletSample(): Iso {
  const {iso, node, run} = maker('Outlets'); iso.gaps = {bw: '1/8', sw: '1/16', gasket: ''};
  const h = (i: number): V3 => [i * 2, 0, 0]; for (let i = 0; i < 5; i++) run(h(i), h(i + 1), '4', 'bw', '2\' 0');
  run(h(1), [2, 0, 2], '3/4', 'sw', '1\' 0'); node(h(1), {kind: 'outlet', style: 'olet', take: '3-3/8'}); run(h(2), [4, 0, -2], '1', 'thd', '1\' 0'); node(h(2), {kind: 'outlet', style: 'olet', take: ''}); run(h(3), [6, 2, 0], '2', 'bw', '1\' 3'); node(h(3), {kind: 'outlet', style: 'olet', take: '3-5/8'}); run(h(4), [8, 0, 2], '2', 'bw', '1\' 4'); node(h(4), {kind: 'outlet', style: 'stub', take: '2-1/4'});
  run(h(5), [10, 0, 2], '4', 'bw', '2\' 6'); run([10, 0, 2], [10, 0, 4], '4', 'bw', '2\' 0'); node([10, 0, 2], {kind: 'outlet', style: 'olet', take: '3-3/8'}); run([10, 0, 2], [10, 2, 2], '3/4', 'sw', ''); node([10, 0, 4], {kind: 'cap'}); node([0, 0, 0], {kind: 'open'}); return iso;
}
/** Every valve with every kind of end, on all three axes. */
export function valveSample(): Iso {
  const {iso, node, run} = maker('Valves'), types: ValveType[] = ['globe', 'ball', 'check', 'gate', 'butterfly', 'solenoid', 'regulator', 'expansion', 'strainer', 'other', 'angle', 'relief'], ends = ['bw', 'sw', 'thd', 'flanged'] as const;
  types.forEach((v, i) => { const e = ends[i % 4], j: Joint = e === 'flanged' ? 'bw' : e, col = i % 4, rowN = Math.floor(i / 4), o: V3 = [col * 3 + rowN * 3, col * 3 - rowN * 3, 0], at = (x: number, y: number, z: number): V3 => [o[0] + x, o[1] + y, o[2] + z];
    const bent = v === 'angle' || v === 'relief', dir = i % 3, go = (k: number): V3 => bent ? (k < 0 ? at(0, 0, -1) : at(1, 0, 0)) : dir === 0 ? at(k, 0, 0) : dir === 1 ? at(0, k, 0) : at(0, 0, k);
    run(go(-1), at(0, 0, 0), '2', j, '8'); run(at(0, 0, 0), go(1), '2', j, '8'); node(at(0, 0, 0), {kind: 'valve', valve: v, ends: e, cls: '300', length: ''}, v.toUpperCase()); });
  return iso;
}
/** Elbows, tees, reducers, caps, unions, flanges and joints in each way of joining. */
export function fittingSample(): Iso {
  const {iso, node, run} = maker('Fittings');
  (['bw', 'sw', 'thd'] as Joint[]).forEach((j, i) => { const s = j === 'bw' ? '4' : '2', t = j === 'bw' ? '2' : '1', at = (x: number, y: number, z = 0): V3 => [x + i * 4, y - i * 4, z];
    run(at(0, 0), at(2, 0), s, j, '2\' 0'); run(at(2, 0), at(4, 0), s, j, '2\' 0'); run(at(2, 0), at(2, 0, 2), s, j, '1\' 6', {weld: 'field'}); node(at(2, 0, 2), {kind: 'cap'});
    run(at(4, 0), at(4, 2), s, j, '3\' 0'); node(at(4, 2), {kind: 'joint'}); run(at(4, 2), at(4, 4), s, j, '3\' 0'); node(at(4, 4), {kind: 'reducer', shape: i ? 'ecc' : 'conc', flat: i === 1 ? 'top' : 'bottom'}); run(at(4, 4), at(4, 6), t, j, '10'); node(at(4, 6), j === 'bw' ? {kind: 'flange', cls: '150', pair: true} : {kind: 'union'}); run(at(4, 6), at(4, 8), t, j, '11'); node(at(4, 8), {kind: 'flange', cls: '150', pair: false}); node(at(0, 0), {kind: 'open'}); });
  return iso;
}
/** Lines that cross without joining, 45s in each plane, a rolling offset and a jog seen end on. */
export function crossSample(): Iso {
  const {iso, node, run, note} = maker('Crossings and offsets'); iso.north = 1;
  run([0, 0, 0], [6, 0, 0], '4', 'bw', '20\' 0'); run([3, -3, 1], [3, 3, 1], '2', 'bw', '16\' 0'); run([3, 3, 1], [3, 3, -2], '2', 'bw', '12\' 0');
  run([6, 0, 0], [7, 1, 0], '4', 'bw', '2\' 1'); run([7, 1, 0], [9, 1, 0], '4', 'bw', '4\' 0'); run([9, 1, 0], [10, 1, 1], '4', 'bw', '1\' 8'); run([10, 1, 1], [12, 1, 1], '4', 'bw', '3\' 0'); run([12, 1, 1], [13, 2, 2], '4', 'bw', '2\' 2'); run([13, 2, 2], [15, 2, 2], '4', 'bw', '4\' 6');
  run([0, 0, 0], [0, 2, 0], '4', 'bw', '4\' 0'); run([0, 2, 0], [0, 3, 1], '4', 'bw', '1\' 5'); run([0, 3, 1], [0, 5, 1], '4', 'bw', '4\' 0');
  node([3, -3, 1], {kind: 'open'}); node([0, 5, 1], {kind: 'open'}); node([15, 2, 2], {kind: 'flange', cls: '300', pair: false}); note([3, 1, 1], 'Passes over the 4" line');
  return iso;
}
/** All measured and square, so the plain views come out to scale. */
export function scaleSample(): Iso {
  const {iso, node, run} = maker('To scale');
  run([0, 0, 0], [3, 0, 0], '4', 'bw', '3\' 0'); run([3, 0, 0], [3, 0, 2], '4', 'bw', '2\' 0'); run([3, 0, 2], [3, 3, 2], '4', 'bw', '3\' 0'); run([3, 3, 2], [6, 3, 2], '4', 'bw', '5\' 0'); run([6, 3, 2], [6, 3, 0], '4', 'bw', '2\' 0'); run([6, 3, 0], [6, 1, 0], '4', 'bw', '2\' 0');
  node([0, 0, 0], {kind: 'flange', cls: '300', pair: false}); run([6, 1, 0], [7, 1, 0], '4', 'bw', '', {direct: true}); run([7, 1, 0], [7, 1, -2], '4', 'bw', '1\' 9'); run([7, 1, -2], [5, 1, -2], '4', 'bw', '1\' 8'); node([5, 1, -2], {kind: 'cap'}); return iso;
}
export const SAMPLES = {line: lineSample, valves: valveSample, fittings: fittingSample, crossings: crossSample, scale: scaleSample, outlets: outletSample};
