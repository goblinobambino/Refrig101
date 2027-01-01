import {describe, expect, test} from 'vitest';
import * as E from '../src/domain/iso/edit';
import {work} from '../src/domain/iso/engine';
import type {Iso, Part, V3} from '../src/domain/iso/types';

const S: E.RunSpec = {size: '4', sch: '40', joint: 'bw'}, O: V3 = [0, 0, 0], X: V3 = [8, 0, 0];
const freeze = <T,>(x: T): T => { if (x && typeof x === 'object') { Object.values(x).forEach(freeze); Object.freeze(x); } return x; };
const run = (d: Iso, a: string | V3, b: string | V3, s: Partial<E.RunSpec> = {}) => { const e = E.addRun(freeze(d), a, b, {...S, ...s}); expect(e.iso, e.said.join()).not.toBe(d); return e; };
const one = () => run(E.newIso(), O, X, {length: '96'}).iso, at = (d: Iso, p: V3) => d.nodes.find(n => n.at.join() === p.join())?.id, refused = (d: Iso, e: E.Edit, why: RegExp) => { expect(e.iso).toBe(d); expect(e.said.join()).toMatch(why); };

describe('drawing pipe', () => {
  test('carries on from a point and joins one already there', () => { let d = one(); d = run(d, 'n2', [8, 4, 0]).iso; d = run(d, [8, 4, 0], O).iso; expect(d.nodes.length).toBe(3); expect(d.runs.map(r => [r.a, r.b])).toEqual([['n1', 'n2'], ['n2', 'n3'], ['n3', 'n1']]); });
  test('starting or ending on the middle of a run splits it, clears its length and says so', () => {
    for (const [a, b] of [[[4, 0, 0], [4, 4, 0]], [[4, 4, 0], [4, 0, 0]]] as [V3, V3][]) { const e = run(one(), a, b); expect(e.said).toEqual([expect.stringMatching(/typed length was cleared/)]); expect(e.iso.runs.map(r => r.length)).toEqual(['', '', '']); expect(e.iso.runs[0].id).toBe('r1'); expect(work(e.iso).fitted.get(at(e.iso, [4, 0, 0])!)!.name).toBe('4" straight tee'); }
    expect(run(run(E.newIso(), O, X).iso, [4, 0, 0], [4, 4, 0]).said).toEqual([]); }); // nothing was typed, so nothing was lost
  test('works on a slope too, and only when the point is really on the run', () => { const d = run(E.newIso(), O, [4, 4, 4]).iso; expect(run(d, [2, 2, 2], [2, 2, 6]).iso.runs.length).toBe(3); expect(run(d, [2, 2, 1], [2, 2, 0]).iso.runs.length).toBe(2); });
  test('an open end that is carried on becomes a joint worked out from the pipe', () => { const d = E.setNode(one(), 'n2', {part: {kind: 'open'}}), e = run(d, 'n2', [8, 4, 0]); expect(e.iso.nodes[1].part).toEqual({kind: 'auto'}); expect(e.said.length).toBe(1); });
  test('refuses pipe on top of pipe, no length, and points that are gone', () => { const d = freeze(one()); for (const [a, b] of [[O, X], [X, O], [[2, 0, 0], [6, 0, 0]], [[-2, 0, 0], [10, 0, 0]], [[4, 0, 0], [12, 0, 0]]] as [V3, V3][]) refused(d, E.addRun(d, a, b, S), /already pipe/); refused(d, E.addRun(d, O, O, S), /same point/); refused(d, E.addRun(d, 'zz', O, S), /no longer/); expect(() => E.addRun(d, X, [9, 0, 0], {...S, size: '9'})).toThrow(); expect(run(d, X, [12, 0, 0]).iso.runs.length).toBe(2); });
});

describe('changing', () => {
  test('split then rejoin gives the drawing back, less the length', () => {
    const d = one(), i = E.insertPart(freeze(d), 'r1', {kind: 'joint'}); expect(i.iso.nodes.length).toBe(3); expect(at(i.iso, [4, 0, 0])).toBe(i.node); const back = E.removeNode(freeze(i.iso), i.node!); expect(back.iso).toEqual(E.setRun(d, 'r1', {length: ''})); expect(back.said).toEqual([]);
    const again = E.removeNode(freeze(E.setRun(i.iso, 'r2', {length: '48'})), i.node!); expect(again.iso.runs[0].length).toBe(''); expect(again.said.join()).toMatch(/lengths were cleared/); });
  test('removing a point', () => {
    const tee = run(one(), [4, 0, 0], [4, 4, 0]).iso, mid = at(tee, [4, 0, 0])!; refused(tee, E.removeNode(tee, mid), /Remove the branch first/); const r = E.removeRun(freeze(tee), 'r3'); expect(r.iso.nodes.length).toBe(3); expect(r.said.join()).toMatch(/counts as a joint/); expect(E.removeNode(r.iso, mid).iso.runs.length).toBe(1);
    const mixed = E.setRun(r.iso, 'r2', {size: '2'}); refused(mixed, E.removeNode(mixed, mid), /different on each side/); const ell = run(one(), 'n2', [8, 4, 0]).iso; refused(ell, E.removeNode(ell, 'n2'), /turns here/); const gone = E.removeNode(ell, 'n3'); expect(gone.iso.runs.length).toBe(1); expect(gone.iso.nodes.length).toBe(2); });
  test('joining runs drawn towards each other', () => { const d = run(run(E.newIso(), O, [4, 0, 0]).iso, X, [4, 0, 0]).iso, e = E.removeNode(d, at(d, [4, 0, 0])!); expect(e.iso.runs.map(r => [r.a, r.b])).toEqual([[at(d, O), at(d, X)]]); });
  test('moving keeps what was measured', () => { const d = freeze(run(one(), 'n2', [8, 4, 0], {length: '48'}).iso), e = E.moveNode(d, 'n3', [8, 6, 0]); expect(e.iso.runs).toBe(d.runs); expect(e.iso.nodes[2].at).toEqual([8, 6, 0]); refused(d, E.moveNode(d, 'n3', O), /already a point/); refused(d, E.moveNode(d, 'n3', [4, 0, 0]), /on another pipe/); expect(E.moveNode(d, 'n3', [8, 4, 0]).iso).toBe(d); });
  test('putting a part in', () => { const d = freeze(one()); expect(at(E.insertPart(d, 'r1', {kind: 'joint'}, [6, 0, 0]).iso, [6, 0, 0])).toBe('n3'); refused(d, E.insertPart(d, 'r1', {kind: 'joint'}, [6, 1, 0]), /not on the run/); refused(d, E.insertPart(d, 'r1', {kind: 'cap'}), /does not go in the middle/); expect(E.insertPart(d, 'r1', {kind: 'reducer', shape: 'conc'}).said.join()).toMatch(/set the pipe size/); const short = run(E.newIso(), O, [1, 1, 0]).iso; refused(short, E.insertPart(short, 'r1', {kind: 'joint'}), /drawn too short/); });
  test('setting, notes and tidying', () => {
    const d = freeze(one()); expect(E.setRun(d, 'r1', {length: '96'})).toBe(d); expect(E.setRun(d, 'r1', {weld: 'shop'}).runs[0].weld).toBe('shop'); expect('weld' in E.setRun(E.setRun(d, 'r1', {weld: 'shop'}), 'r1', {weld: undefined}).runs[0]).toBe(false); expect(E.setRun(d, 'zz', {length: '1'})).toBe(d); expect(E.setNode(d, 'n1', {tag: 'V-1'}).nodes[0].tag).toBe('V-1');
    const n = E.addNote(d, [1, 1, 0], ' hi '); expect(n.notes).toEqual([{id: 't1', at: [1, 1, 0], text: 'hi'}]); expect(E.addNote(d, O, ' ')).toBe(d); expect(E.setNote(n, 't1', '').notes).toEqual([]); expect(E.tidy(d)).toBe(d);
    const messy: Iso = {...d, nodes: [...d.nodes, {id: 'n9', at: [5, 5, 5], part: {kind: 'auto'}}], runs: [...d.runs, {...d.runs[0], id: 'r9', b: 'gone'}]}; expect(E.tidy(freeze(messy))).toEqual(d); });
});

describe('reading a stored drawing', () => {
  const full = () => { let d = E.insertPart(one(), 'r1', {kind: 'valve', valve: 'globe', ends: 'flanged', cls: '150', length: '9'}).iso; d = E.addNote(d, O, 'note'); return {...d, gaps: {...d.gaps, gasket: '1/16'}}; };
  test('a good one comes back letter for letter', () => { const s = JSON.stringify(full()); expect(JSON.stringify(E.checkIso(JSON.parse(s)))).toBe(s); expect(JSON.stringify(E.check(s))).toBe(s); expect(E.checkIso(E.newIso()).kind).toBe('iso'); });
  test('anything malformed is refused', () => {
    const spoil: ((d: any) => void)[] = [d => { d.v = 2; }, d => { d.kind = 'x'; }, d => { delete d.nodes; }, d => { d.nodes[0].at = [0, 0]; }, d => { d.nodes[0].at = [0, .5, 0]; }, d => { d.nodes[0].at = [0, null, 0]; }, d => { d.nodes[1].id = d.nodes[0].id; }, d => { d.nodes[0].part = {kind: 'magic'}; }, d => { d.nodes[2].part.length = 9; }, d => { d.nodes[2].part.cls = '600'; }, d => { d.nodes[0].part = null; }, d => { d.runs[0].a = 'zz'; }, d => { d.runs[0].b = d.runs[0].a; }, d => { d.runs[0].size = '9'; }, d => { d.runs[0].joint = 'glue'; }, d => { d.runs[0].length = 48; }, d => { d.runs[0].weld = 'maybe'; }, d => { d.runs = {}; }, d => { d.notes[0].text = 5; }, d => { d.north = 4; }, d => { d.gaps.bw = 0; }, d => { d.gaps.gasket = 1; }, d => { delete d.title.rev; }, d => { d.title = []; }];
    for (const f of spoil) { const d = JSON.parse(JSON.stringify(full())); f(d); expect(() => E.checkIso(d), String(f)).toThrow(/cannot be read/); expect(E.check(d)).toBeNull(); expect(E.check(JSON.stringify(d))).toBeNull(); } for (const x of [null, undefined, 5, 'hello', [], '', '{', 'null']) { expect(() => E.checkIso(x)).toThrow(); expect(E.check(x)).toBeNull(); } });
  test('sketches too', () => { const s = {v: 1, kind: 'sketch', view: 'plan', lines: [{id: 'a', pts: [[0, 0], [1, .5]], style: 'pipe'}], circles: [{id: 'c', at: [0, 0], r: .5}], dims: [], texts: [], title: E.newIso().title}; expect(E.check(JSON.stringify(s))).toEqual(s); expect(E.check({...s, view: 'up'})).toBeNull(); expect(E.check({...s, lines: [{id: 'a', pts: [[0, 0]], style: 'pipe'}]})).toBeNull(); expect(() => E.checkIso(s)).toThrow(); });
});

test('a long run of random changes: nothing passed in is altered, every drawing can be stored, read and worked out', () => {
  let seed = 11; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, of = <T,>(l: readonly T[]) => l[Math.floor(rnd() * l.length)], p = (): V3 => [of([0, 2, 4, 6]), of([0, 2, 4]), of([0, 0, 2])], id = (l: {id: string}[]) => l.length ? of(l).id : 'none';
  const parts: Part[] = [{kind: 'auto'}, {kind: 'joint'}, {kind: 'reducer', shape: 'conc'}, {kind: 'flange', cls: '150', pair: true}, {kind: 'valve', valve: 'ball', ends: 'bw', length: '6'}, {kind: 'open'}, {kind: 'cap'}]; let changed = 0;
  for (let k = 0; k < 25; k++) { let d = E.newIso(); for (let i = 0; i < 80; i++) { freeze(d); const was = JSON.stringify(d);
    const e = of<() => E.Edit | Iso>([() => E.addRun(d, p(), p(), {...S, size: of(['4', '2']), length: of(['', '40'])}), () => E.addRun(d, id(d.nodes), p(), S), () => E.addRun(d, p(), p(), S), () => E.moveNode(d, id(d.nodes), p()), () => E.removeRun(d, id(d.runs)), () => E.removeNode(d, id(d.nodes)), () => E.insertPart(d, id(d.runs), of(parts)), () => E.setRun(d, id(d.runs), {length: of(['', '60']), size: of(['2', '4'])}), () => E.setNode(d, id(d.nodes), {part: of(parts)}), () => E.tidy(d)])(), next = 'iso' in e ? e.iso : e;
    expect(JSON.stringify(d)).toBe(was); if ('iso' in e && e.iso === d && e.said.length === 0) expect(next).toBe(d); expect(JSON.stringify(E.checkIso(JSON.parse(JSON.stringify(next))))).toBe(JSON.stringify(next)); expect(E.tidy(next)).toBe(next); if (next !== d) changed++; d = next; } work(freeze(d)); }
  expect(changed).toBeGreaterThan(500); });
