/** Every expected number is worked by hand from the published table figure written beside it. None was copied from the code's output. */
import {describe, expect, test} from 'vitest';
import {addRun, insertPart, newIso, removeRun, setNode, setRun, type RunSpec} from '../src/domain/iso/edit';
import {nameOf, outletTakeLabel, partName, pieceOf, tablesFor, valveLengthLabel, work} from '../src/domain/iso/engine';
import {WEAK_ROWS, calcById} from '../src/domain/calculators';
import {calc} from '../src/domain/engine';
import {FITTINGS, SETS, SIZES} from '../src/data/tables';
import type {Iso, Joint, Part, V3, Worked} from '../src/domain/iso/types';

type Leg = [from: V3, to: V3, length: string, spec?: Partial<RunSpec>];
const draw = (spec: RunSpec, legs: Leg[], gaps: Partial<Iso['gaps']> = {bw: '1/8', gasket: '1/16'}): Iso => { let d: Iso = {...newIso(), gaps: {bw: '', sw: '', ...gaps}}; for (const [a, b, length, s] of legs) { const e = addRun(d, a, b, {...spec, length, ...s}); if (e.iso === d) throw new Error(e.said.join()); d = e.iso; } return d; };
const BW4: RunSpec = {size: '4', sch: '40', joint: 'bw'}, BW2: RunSpec = {...BW4, size: '2'}, SW1: RunSpec = {size: '1', sch: '80', joint: 'sw'}, TH1: RunSpec = {size: '1', sch: '80', joint: 'thd'};
const at = (d: Iso, p: V3) => d.nodes.find(n => n.at.join() === p.join())!.id, put = (d: Iso, p: V3, part: Part) => setNode(d, at(d, p), {part});
const cuts = (w: Worked) => w.pieces.map(p => p.cut), qty = (w: Worked, kind: string, name = '', size?: string) => w.items.filter(i => i.kind === kind && i.name.includes(name) && (!size || i.size === size)).reduce((n, i) => n + i.qty, 0);
const near = (got: (number | null)[], want: number[]) => { expect(got.length).toBe(want.length); got.forEach((g, i) => { expect(g, `piece ${i + 1}`).not.toBeNull(); expect(g!).toBeCloseTo(want[i], 6); }); };
const stops = (w: Worked) => w.problems.filter(p => p.level === 'stop').map(p => p.text).join(' | '), checks = (w: Worked) => w.problems.filter(p => p.level === 'check').map(p => p.text).join(' | ');
/** two runs in line with something between them */
const line = (spec: RunSpec, part: Part, l = '40', second: Partial<RunSpec> = {}, gaps?: Partial<Iso['gaps']>) => put(draw(spec, [[[0, 0, 0], [4, 0, 0], l], [[4, 0, 0], [8, 0, 0], l, second]], gaps), [4, 0, 0], part);
const valve = (ends: Extract<Part, {kind: 'valve'}>['ends'], length: string, x: object = {}): Part => ({kind: 'valve', valve: 'globe', ends, length, ...x});

describe('butt weld', () => {
  test('U-bend, two elbows', () => {
    // 4" long radius 90 is 6 in centre to end, plus 1/8 root gap = 6.125. 48 - 6.125 = 41.875. 24 - 12.25 = 11.75.
    const d = draw(BW4, [[[0, 0, 0], [4, 0, 0], `4'`], [[4, 0, 0], [4, 2, 0], `2'`], [[4, 2, 0], [0, 2, 0], '48"']]), w = work(d); near(cuts(w), [41.875, 11.75, 41.875]); expect(w.pieces.map(p => p.mark)).toEqual(['1', '2', '3']);
    expect(w.pieces[1].takeA).toBeCloseTo(6.125, 9); expect(w.items.find(i => i.kind === 'pipe')).toMatchObject({qty: 95.5, unit: 'in', size: '4', name: 'Pipe, Sch 40', incomplete: undefined}); expect(qty(w, 'fitting', '90° elbow, long radius', '4')).toBe(2); expect(qty(w, 'weld')).toBe(4);
    expect(nameOf(d, at(d, [4, 0, 0]))).toBe('4" 90° elbow, long radius'); expect(w.fitted.get(at(d, [4, 0, 0]))).toMatchObject({setId: 'buttweld', tableId: 'bw-90lr', row: '4'}); expect(stops(w)).toBe(''); expect(w.place.get(at(d, [0, 2, 0]))).toEqual([0, 24, 0]);
    // short radius picked at one corner: 4.00 in. 48 - 4.125 = 43.875, and 24 - 4.125 - 6.125 = 13.75.
    near(cuts(work(setNode(d, at(d, [4, 0, 0]), {part: {kind: 'auto', table: 'bw-90sr'}}))), [43.875, 13.75, 41.875]); });
  test('tee with a smaller branch uses the reducing tee table', () => {
    // 4 x 2 reducing tee: C 4.12 run, M 3.50 outlet. 36 - 4.245 = 31.755. 20 - 3.625 = 16.375.
    const d = draw(BW4, [[[0, 0, 0], [4, 0, 0], '36'], [[4, 0, 0], [8, 0, 0], '36'], [[4, 0, 0], [4, 0, 3], '20', {size: '2'}]]), w = work(d); near(cuts(w), [31.755, 31.755, 16.375]);
    expect(qty(w, 'fitting', 'Reducing tee', '4x2')).toBe(1); expect(qty(w, 'weld', '', '4')).toBe(2); expect(qty(w, 'weld', '', '2')).toBe(1); expect(w.pieces[2].warnings.join()).toMatch(/Measure the outlet before you cut/); expect(nameOf(d, at(d, [4, 0, 0]))).toBe('4" × 2" reducing tee');
    // straight 4" tee: C and M 4.12. 36 - 4.245 = 31.755, 20 - 4.245 = 15.755
    const s = work(draw(BW4, [[[0, 0, 0], [4, 0, 0], '36'], [[4, 0, 0], [8, 0, 0], '36'], [[4, 0, 0], [4, 0, 3], '20']])); near(cuts(s), [31.755, 31.755, 15.755]); expect(s.pieces[0].warnings.join()).toMatch(/straight tee/);
    // the order the runs were drawn in makes no difference
    const r = work(draw(BW4, [[[4, 0, 0], [4, 0, 3], '20', {size: '2'}], [[4, 0, 0], [8, 0, 0], '36'], [[0, 0, 0], [4, 0, 0], '36']])); near(cuts(r), [16.375, 31.755, 31.755]); });
  test('45° offset, true geometry', () => {
    // 2" 45 is 1.38, plus 1/8 = 1.505. 30 - 1.505 = 28.495. 17 - 3.01 = 13.99. The 17 in travel moves 17 x 0.70710678 = 12.0208153 each way.
    const d = draw(BW2, [[[0, 0, 0], [3, 0, 0], '30'], [[3, 0, 0], [5, 2, 0], '17'], [[5, 2, 0], [8, 2, 0], '30']]), w = work(d); near(cuts(w), [28.495, 13.99, 28.495]); expect(qty(w, 'fitting', '45° elbow', '2')).toBe(2);
    const p = w.place.get(at(d, [8, 2, 0]))!; expect(p[0]).toBeCloseTo(72.0208153, 6); expect(p[1]).toBeCloseTo(12.0208153, 6); });
  test('rolling offset', () => {
    // 5 along, 4 over, 3 up is a true 45 (4-3-5), so 2" 45s at 1.505: 42.4375 - 3.01 = 39.4275.
    const t = draw(BW2, [[[0, 0, 0], [3, 0, 0], '30'], [[3, 0, 0], [8, 4, 3], '42-7/16'], [[8, 4, 3], [11, 4, 3], '30']]); near(cuts(work(t)), [28.495, 39.4275, 28.495]);
    // 1 along, 1 over, 1 up is 54.7356°. Cut from a 2" long radius 90 (3.00): 3 x tan 27.3678° = 3 x 0.5176381 = 1.5529143, plus 1/8 = 1.6779143. 30 - 3.3558286 = 26.6441714.
    const o = draw(BW2, [[[0, 0, 0], [3, 0, 0], '30'], [[3, 0, 0], [6, 3, 3], '30'], [[6, 3, 3], [9, 3, 3], '30']]), w = work(o); near(cuts(w), [28.3220857, 26.6441714, 28.3220857]); expect(checks(w)).toMatch(/54\.7° is the angle as drawn/); expect(qty(w, 'fitting', 'cut to 54.7°')).toBe(2);
    // the same drawing with 45s picked: cut with the 45, but nothing past the elbow is placed, because the drawn angle is not the real one
    const f = work(put(put(o, [3, 0, 0], {kind: 'auto', table: 'bw-45'}), [6, 3, 3], {kind: 'auto', table: 'bw-45'})); near(cuts(f), [28.495, 26.99, 28.495]); expect(f.place.size).toBe(0); expect(checks(f)).toMatch(/a 45° elbow is picked/); });
  test('reducer, joint and cap', () => {
    // 4 x 2 reducer is 4 in long: half is 2, plus 1/8. 40 - 2.125 = 37.875 on both sides.
    const w = work(line(BW4, {kind: 'reducer', shape: 'ecc', flat: 'bottom'}, '40', {size: '2'})); near(cuts(w), [37.875, 37.875]); expect(qty(w, 'fitting', 'Eccentric reducer', '4x2')).toBe(1);
    expect(checks(w)).toMatch(/steps down by 1-1\/16"/); // (4.5 - 2.375) / 2 = 1.0625
    near(cuts(work(line(BW4, {kind: 'auto'}, '40', {size: '2'}))), [37.875, 37.875]); // the size change alone is enough
    const j = work(line(BW4, {kind: 'joint'})); near(cuts(j), [39.9375, 39.9375]); expect(qty(j, 'weld')).toBe(1); // one weld, half of 1/8 each side
    const d = put(draw(BW4, [[[0, 0, 0], [4, 0, 0], '40']]), [4, 0, 0], {kind: 'cap'}); near(cuts(work(d)), [37.375]); // cap 2.50 long, plus 1/8
    expect(work(setRun(d, 'r1', {sch: '160'})).pieces[0]).toMatchObject({cut: null, why: expect.stringMatching(/up to XS only/)}); });
});

describe('socket weld and threaded', () => {
  const ell: Leg[] = [[[0, 0, 0], [4, 0, 0], '20'], [[4, 0, 0], [4, 2, 0], '20']];
  test('elbows are Class 3000 until picked, and that is said', () => {
    // 1" Class 3000 socket weld 90: 0.875 to the socket bottom, plus the usual 1/16 = 0.9375. 20 - 0.9375 = 19.0625.
    const w = work(draw(SW1, ell, {})); near(cuts(w), [19.0625, 19.0625]); expect(checks(w)).toMatch(/Class 3000 forged steel is used/); expect(checks(w)).toMatch(/No socket gap is typed, so 1\/16" is used/); expect(qty(w, 'weld', 'Socket weld')).toBe(2);
    // 1" Class 3000 threaded 90: 1.75 less 0.6609 make-up = 1.0891. 20 - 1.0891 = 18.9109.
    const t = draw(TH1, ell, {}), v = work(t); near(cuts(v), [18.9109, 18.9109]); expect(qty(v, 'weld')).toBe(0); expect(checks(v)).toMatch(/depends on make-up/);
    // Class 6000: 2.00 - 0.6609 = 1.3391
    const six = work(put(t, [4, 0, 0], {kind: 'auto', table: 'thd-90-f6000'})); near(cuts(six), [18.6609, 18.6609]); expect(checks(six)).not.toMatch(/Class 3000 forged/);
    expect(checks(work(put(t, [4, 0, 0], {kind: 'auto', table: 'thd-90-m150'})))).toMatch(/SAFETY/); });
  test('couplings, reducing coupling, unions', () => {
    // 1" socket coupling: 0.50 between socket bottoms, half is 0.25, plus 1/16 = 0.3125. Two welds.
    const s = work(line(SW1, {kind: 'joint'}, '20', {}, {})); near(cuts(s), [19.6875, 19.6875]); expect(qty(s, 'weld')).toBe(2);
    near(cuts(work(line(TH1, {kind: 'joint'}, '20', {}, {}))), [19.4709, 19.4709]); // 2.38 / 2 = 1.19, less 0.6609 = 0.5291
    near(cuts(work(line({...TH1, size: '2'}, {kind: 'reducer', shape: 'conc'}, '20', {size: '1'}, {}))), [19.0019, 18.9659]); // 3.39 / 2 = 1.695, less 0.6969 = 0.9981 on the 2", less 0.6609 = 1.0341 on the 1"
    const u = work(line(SW1, {kind: 'union'}, '20', {}, {})); expect(cuts(u)).toEqual([null, null]); expect(u.pieces[0].why).toMatch(/Tighten the one you are using/); expect(qty(u, 'fitting', 'union')).toBe(1);
    near(cuts(work(line(SW1, {kind: 'union', length: '1-1/4'}, '20', {}, {}))), [19.3125, 19.3125]); // 0.625 + 0.0625
    near(cuts(work(line(TH1, {kind: 'union', length: '2.5'}, '20', {}, {}))), [19.4109, 19.4109]); }); // 1.25 - 0.6609 = 0.5891
  test('a reducing tee has no table, so it is refused, and is still on the list', () => {
    for (const s of [SW1, TH1]) { const w = work(draw(s, [[[0, 0, 0], [4, 0, 0], '20'], [[4, 0, 0], [8, 0, 0], '20'], [[4, 0, 0], [4, 2, 0], '20', {size: '3/4'}]], {})); expect(cuts(w)).toEqual([null, null, null]); expect(w.pieces[2].why).toMatch(/no table for a .* reducing tee/); expect(qty(w, 'fitting', 'reducing tee', '1x3/4')).toBe(1); } });
});

describe('flanges and valves', () => {
  test('flanged valve between weld neck flanges', () => {
    // 4" Class 150 weld neck Y 3.00. Valve 11.5 long, half 5.75. 5.75 + 0.0625 gasket + 3.00 + 0.125 root gap = 8.9375. 40 - 8.9375 = 31.0625. Bolting: 8 studs 5/8 x 3-1/2 at each of two joints.
    const w = work(line(BW4, valve('flanged', '11.5', {cls: '150'}))); near(cuts(w), [31.0625, 31.0625]); expect(w.items.find(i => i.kind === 'bolts')).toMatchObject({qty: 16, size: '4', incomplete: undefined, name: expect.stringContaining('5/8" × 3-1/2"')}); expect(qty(w, 'gasket')).toBe(2); expect(qty(w, 'flange', 'Weld neck')).toBe(2); expect(qty(w, 'weld')).toBe(2); expect(qty(w, 'valve')).toBe(1);
    expect(w.pieces[0].warnings.join()).toMatch(/flange face to flange face/); });
  test('bolted pair, and one flange', () => {
    near(cuts(work(line(BW4, {kind: 'flange', cls: '150', pair: true}))), [36.84375, 36.84375]); // 3.00 + 1/8 + half of 1/16 = 3.15625
    const one = draw(BW4, [[[0, 0, 0], [4, 0, 0], '40']]), w = work(put(one, [4, 0, 0], {kind: 'flange', cls: '300', pair: false})); near(cuts(w), [36.495]); expect(checks(w)).toMatch(/studs and gasket for this flange are not in the materials/); expect(checks(w)).toMatch(/At 1 single flange the length is taken to the gasket face/); // 3.38 + 0.125
    const g = work({...line(BW4, {kind: 'flange', cls: '150', pair: true}), gaps: {bw: '1/8', sw: ''}}); expect(cuts(g)).toEqual([null, null]); expect(g.pieces[0].why).toMatch(/gasket thickness/); expect(g.items.find(i => i.kind === 'gasket')!.incomplete).toBeTruthy(); });
  test('slip-on, threaded and socket weld flanges have no takeoff until one is measured', () => {
    for (const [s, table, why] of [[BW4, 'fl-so-150', /set back inside/], [TH1, undefined, /threaded flange/], [SW1, undefined, /depth of the socket/]] as const) { const p: Part = {kind: 'flange', cls: '150', pair: true, table}, w = work(line(s, p)); expect(cuts(w)).toEqual([null, null]); expect(w.pieces[0].why).toMatch(why); expect(qty(w, 'flange')).toBe(2);
      near(cuts(work(line(s, {...p, take: '1/2'}))), [39.46875, 39.46875]); } }); // 0.5 + half of 1/16
  test('a blank stud length is said to be blank', () => {
    expect(SETS.flanges.tables.find(t => t.id === 'fl-bolts-150')!.rows['8'].SL).toBeNull();
    expect(work(line({...BW4, size: '8'}, {kind: 'flange', cls: '150', pair: true})).items.find(i => i.kind === 'bolts')).toMatchObject({qty: 8, name: expect.stringContaining('length not listed'), incomplete: expect.stringMatching(/blank in the table/)});
    expect(work(line(BW4, valve('flanged', '2', {cls: '150', valve: 'butterfly'}))).items.find(i => i.kind === 'bolts')!.incomplete).toMatch(/wafer, lug or flanged/); });
  test('valves with other ends', () => {
    near(cuts(work(line(BW4, valve('bw', '12')))), [33.875, 33.875]); // 6 + 1/8
    near(cuts(work(line(SW1, valve('sw', '3'), '20', {}, {}))), [18.4375, 18.4375]); // 1.5 + 1/16
    near(cuts(work(line(TH1, valve('thd', '4'), '20', {}, {}))), [18.6609, 18.6609]); // 2 - 0.6609 = 1.3391
    const none = work(line(BW4, valve('bw', ''))); expect(cuts(none)).toEqual([null, null]); expect(none.pieces[0].why).toMatch(/Valve lengths are not in the tables/); expect(qty(none, 'valve')).toBe(1);
    expect(work(line(BW4, valve('thd', '4'))).pieces[0].why).toMatch(/valve has threaded ends, but the pipe is butt weld/); });
  test('angle valve: turns 90°, and its length is centre to end', () => {
    const d = draw(BW4, [[[0, 0, 0], [4, 0, 0], '40'], [[4, 0, 0], [4, 0, 2], '40']]), p = valve('bw', '5', {valve: 'angle'}), w = work(put(d, [4, 0, 0], p)); near(cuts(w), [34.875, 34.875]); // 5 + 1/8
    expect(w.pieces[0].warnings.join()).toMatch(/centre to weld end, the same on both sides/); expect(valveLengthLabel({valve: 'angle', ends: 'bw'})).toBe('centre to weld end'); expect(work(line(BW4, p)).pieces[0].why).toMatch(/turns the line 90°/); expect(work(put(d, [4, 0, 0], valve('bw', '5'))).pieces[0].why).toMatch(/straight line/); });
});

describe('fitting to fitting, no pipe', () => {
  const join = (d: Iso, id = 'r2') => setRun(d, id, {direct: true}), centre = (w: Worked, id = 'r2') => w.direct.get(id)?.centre;
  const U = (mid: string) => draw(BW4, [[[0, 0, 0], [4, 0, 0], '48'], [[4, 0, 0], [4, 2, 0], mid], [[4, 2, 0], [0, 2, 0], '48']]);
  test('elbow to elbow', () => {
    // 4" long radius: 6 + 6 + one 1/8 root gap = 12-1/8. Three welds in all: one each end, one between.
    const d = join(U('')), w = work(d); expect(centre(w)).toBeCloseTo(12.125, 9); expect(w.pieces.map(p => [p.run, p.mark])).toEqual([['r1', '1'], ['r3', '2']]); near(cuts(w), [41.875, 41.875]); expect(qty(w, 'weld')).toBe(3); expect(w.items.find(i => i.kind === 'pipe')).toMatchObject({qty: 83.75, incomplete: undefined}); expect(qty(w, 'fitting')).toBe(2);
    expect(stops(w)).toBe(''); expect(checks(w)).not.toMatch(/no length yet/); expect(w.place.get(at(d, [0, 2, 0]))![1]).toBeCloseTo(12.125, 9);
    const only = work(join(draw(BW4, [[[0, 0, 0], [0, 4, 0], ''], [[0, 0, 0], [4, 0, 0], ''], [[4, 0, 0], [4, 4, 0], '']]))); expect(only.items.filter(i => i.kind === 'weld').reduce((n, i) => n + i.qty, 0)).toBe(3); expect(only.items.find(i => i.kind === 'weld' && i.runs!.includes('r2'))!.nodes!.length).toBe(2); });
  test('a typed length may agree within 1/8, and is a problem naming both when it does not', () => { expect(stops(work(join(U('12'))))).toBe(''); const w = work(join(U('11-7/8'))); expect(stops(w)).toMatch(/typed here is 0'-11 7\/8".*come to 1'-0 1\/8"/); expect(centre(w)).toBeCloseTo(12.125, 9); expect(stops(work(join(U('junk'))))).toMatch(/Could not read/); });
  test('elbow to weld neck, and to a bolted pair', () => {
    // 6 + 3.00 + 1/8 = 9-1/8 to the gasket face. In a bolted pair, half of a 1/16 gasket more: 9.15625.
    const d = join(draw(BW4, [[[0, 0, 0], [4, 0, 0], '48'], [[4, 0, 0], [4, 2, 0], '']])), w = work(put(d, [4, 2, 0], {kind: 'flange', cls: '150', pair: false})); expect(centre(w)).toBeCloseTo(9.125, 9); expect(qty(w, 'weld')).toBe(2); near(cuts(w), [41.875]);
    const p = join(draw(BW4, [[[0, 0, 0], [4, 0, 0], '48'], [[4, 0, 0], [4, 2, 0], ''], [[4, 2, 0], [4, 6, 0], '40']])); expect(centre(work(put(p, [4, 2, 0], {kind: 'flange', cls: '150', pair: true})))).toBeCloseTo(9.15625, 9); });
  test('tee to reducer, and elbow to a welded valve', () => {
    // 4" tee 4.12 + half of a 4 in reducer 2 + 1/8 = 6.245
    const w = work(put(join(draw(BW4, [[[0, 0, 0], [4, 0, 0], '48'], [[4, 0, 0], [6, 0, 0], ''], [[6, 0, 0], [9, 0, 0], '30', {size: '2'}], [[4, 0, 0], [4, 4, 0], '30']])), [6, 0, 0], {kind: 'reducer', shape: 'conc'})); expect(centre(w)).toBeCloseTo(6.245, 9); near(cuts(w), [43.755, 27.875, 25.755]); expect(qty(w, 'weld')).toBe(4); // 48 - 4.245, 30 - 2.125, 30 - 4.245
    const v = draw(BW4, [[[0, 0, 0], [4, 0, 0], '48'], [[4, 0, 0], [4, 2, 0], ''], [[4, 2, 0], [4, 6, 0], '40']]); expect(centre(work(put(join(v), [4, 2, 0], valve('bw', '12'))))).toBeCloseTo(12.125, 9); // 6 + 6 + 1/8
    const none = work(put(join(v), [4, 2, 0], valve('bw', ''))); expect(none.direct.get('r2')).toMatchObject({centre: null, why: expect.stringMatching(/Valve lengths are not in the tables/)}); });
  test('where it cannot be', () => {
    const legs: Leg[] = [[[0, 0, 0], [4, 0, 0], '20'], [[4, 0, 0], [4, 2, 0], ''], [[4, 2, 0], [0, 2, 0], '20']], no = (d: Iso, why: RegExp) => { const w = work(join(d)); expect(w.direct.size).toBe(0); expect(w.pieces[1]).toMatchObject({cut: null, why: expect.stringMatching(why)}); expect(stops(w)).toMatch(why); expect(w.items.find(i => i.kind === 'pipe')!.incomplete).toBeTruthy(); };
    no(draw(SW1, legs), /need a piece of pipe/); no(draw(TH1, legs), /need a nipple/); no(draw(BW4, legs.slice(0, 2)), /One end is open pipe/); no(line(BW4, {kind: 'joint'}), /straight joint between two pipes/);
    no(put(draw(BW4, legs), [4, 2, 0], {kind: 'equipment', name: 'Pump'}), /Pump is not a fitting/); no(put(draw(BW4, legs.slice(0, 2)), [4, 2, 0], {kind: 'flange', cls: '150', pair: false, table: 'fl-so-150'}), /slides over pipe/); });
  test('no root gap typed: no figure, but still one weld', () => { const w = work({...join(U('')), gaps: {bw: '', sw: ''}}); expect(w.direct.get('r2')).toMatchObject({centre: null, why: expect.stringMatching(/root gap/)}); expect(qty(w, 'weld')).toBe(3); });
  test('a normal run with no room for pipe suggests it, a hopeless one does not', () => { const say = (l: string) => work(U(l)).pieces[1].why; for (const l of ['12-1/8', '12', '12-1/4']) expect(say(l), l).toMatch(/mark the run fitting to fitting/); expect(say('10')).not.toMatch(/mark the run/); expect(work(draw(TH1, [[[0, 0, 0], [4, 0, 0], '20'], [[4, 0, 0], [4, 2, 0], '2'], [[4, 2, 0], [0, 2, 0], '20']])).pieces[1].why).not.toMatch(/mark the run/); });
});

describe('what was chosen for the person is said, once', () => {
  const times = (w: Worked, r: RegExp) => w.problems.filter(p => p.level === 'check' && r.test(p.text)).length, ell: Leg[] = [[[0, 0, 0], [4, 0, 0], '20'], [[4, 0, 0], [4, 2, 0], '20'], [[4, 2, 0], [0, 2, 0], '20']];
  test('defaults', () => {
    const t = work(draw(TH1, ell)); expect(times(t, /2 threaded fittings, so Class 3000/)).toBe(1); const s = work(draw(SW1, ell, {})); expect(times(s, /2 socket weld fittings, so Class 3000/)).toBe(1); expect(times(s, /so 1\/16" is used/)).toBe(1);
    const b = draw(BW4, ell), w = work(b); expect(times(w, /2 turns, so butt weld long radius/)).toBe(1); expect(times(w, /2 ends have nothing picked/)).toBe(1); expect(times(work(put(put(b, [4, 0, 0], {kind: 'auto', table: 'bw-90lr'}), [4, 2, 0], {kind: 'auto', table: 'bw-90sr'})), /long radius/)).toBe(0);
    expect(times(work(line(BW4, {kind: 'auto'}, '40', {size: '2'})), /concentric reducer is used/)).toBe(1); expect(times(work(line(BW4, {kind: 'reducer', shape: 'conc'}, '40', {size: '2'})), /concentric/)).toBe(0); expect(times(work(line(BW4, {kind: 'flange', cls: '150', pair: true})), /so weld neck is used/)).toBe(1); });
  test('malleable and brass: the safety note comes through once for each table, naming the fitting', () => {
    const d = draw(TH1, ell), m: Part = {kind: 'auto', table: 'thd-90-m150'}, w = work(put(put(d, [4, 0, 0], m), [4, 2, 0], m)); expect(times(w, /^Threaded 90° elbow, malleable, Class 150: SAFETY/)).toBe(1); expect(times(work(d), /SAFETY/)).toBe(0);
    for (const length of [undefined, '2-1/16']) expect(times(work(line(TH1, {kind: 'union', table: 'thd-union-m150', length})), /^Threaded union, malleable, Class 150: SAFETY: this union has a brass seat/)).toBe(1);
    expect(times(work(line({...TH1, size: '2'}, {kind: 'reducer', shape: 'conc', table: 'thd-reducer-m150'}, '20', {size: '1'})), /SAFETY/)).toBe(1);
    // every malleable table in the app carries the note, so none can slip through
    const iron = FITTINGS.filter(t => /malleable/.test(t.name)); expect(iron.length).toBeGreaterThan(8); for (const t of iron) expect(t.note, t.id).toMatch(/^SAFETY/); });
});

describe('measured flange takeoffs belong to one side', () => {
  const TH2: Partial<RunSpec> = {joint: 'thd'}, pair: Part = {kind: 'flange', cls: '150', pair: true};
  test('butt weld to threaded: the weld neck keeps its table', () => {
    // 2" Class 150 weld neck 2.50 + 1/8 + half of 1/16 = 2.65625: 37.34375. Threaded side 1/2 + 1/32 = 0.53125: 39.46875.
    for (const p of [{...pair, take: '1/2'}, {...pair, takes: {r2: '1/2'}}] as Part[]) near(cuts(work(line(BW2, p, '40', TH2))), [37.34375, 39.46875]);
    expect(cuts(work(line(BW2, {...pair, takes: {r1: '1/2'}} as Part, '40', TH2)))).toEqual([39.46875, null]); }); // typed for the weld neck side only: that side uses it, the other still asks
  test('two sides measured apart', () => { const so = {...pair, table: 'fl-so-150'}; near(cuts(work(line(BW4, {...so, takes: {r1: '1/2', r2: '3/4'}} as Part))), [39.46875, 39.21875]); near(cuts(work(line(BW4, {...so, take: '1/2'} as Part))), [39.46875, 39.46875]); });
  test('an old figure that could be for either side is not used', () => {
    const w = work(line(BW4, {...pair, take: '1/2'} as Part)); near(cuts(w), [36.84375, 36.84375]); expect(checks(w)).toMatch(/is ignored\. A weld neck flange uses/); // both weld neck: 3.15625
    const m = work(line(SW1, {...pair, take: '1/2'} as Part, '40', TH2)); expect(cuts(m)).toEqual([null, null]); expect(checks(m)).toMatch(/not for which side/); });
  test('an old figure on one weld neck flange is ignored, and that is said', () => {
    const end: Part = {kind: 'flange', cls: '150', pair: false, take: '1/2'}, one = (s: RunSpec, p: Part) => work(put(draw(s, [[[0, 0, 0], [4, 0, 0], '40']]), [4, 0, 0], p)), w = one(BW4, end); near(cuts(w), [36.875]); expect(checks(w)).toMatch(/takeoff stored here, 1\/2, is ignored\. A weld neck flange uses the figure in the table/); // 3.00 + 1/8
    const v = one(BW4, valve('flanged', '11.5', {cls: '150', take: '1/2'})); near(cuts(v), [31.0625]); expect(checks(v)).toMatch(/is ignored/); const so = one(BW4, {...end, table: 'fl-so-150'} as Part); near(cuts(so), [39.5]); expect(checks(so)).not.toMatch(/ignored|not used/); near(cuts(one(TH1, end)), [39.5]); });
  test('flanged valve, butt weld one side and socket weld the other', () => { // half of 8 is 4, + 1/16 gasket. + 2.50 + 1/8 = 6.6875 on the weld neck, + 1/2 = 4.5625 on the other
    for (const x of [{take: '1/2'}, {takes: {r2: '1/2'}}]) near(cuts(work(line(BW2, valve('flanged', '8', {cls: '150', ...x}), '40', {joint: 'sw'}))), [33.3125, 35.4375]); });
});

describe('pipe too short to go together', () => {
  const mid = (s: RunSpec, l: string) => work(draw(s, [[[0, 0, 0], [4, 0, 0], '20'], [[4, 0, 0], [4, 2, 0], l], [[4, 2, 0], [0, 2, 0], '20']], {})).pieces[1];
  const deep = /The socket depth in the table is a minimum, so the real fitting can be deeper/;
  test('socket weld: the faces of two 1" Class 3000 elbows touch at 2 x (0.875 + 0.50) = 2-3/4', () => {
    for (const l of ['2-1/2', '2-3/4']) { const p = mid(SW1, l); expect(p).toMatchObject({cut: null, why: expect.stringMatching(/^The fittings touch at 2-3\/4" centre to centre, so it has to be longer than that\./)}); expect(p.why).toMatch(deep); expect(p.why).not.toMatch(/fits|smallest/); } expect(mid(SW1, '1').why).toMatch(/will not fit\. The fittings touch at 2-3\/4"/);
    // 1/16 past touching: 2.8125 - 2 x 0.9375 = 0.9375 long, with 1/16 showing. At 3-3/4 a full inch shows and nothing is said.
    const near_ = mid(SW1, '2-13/16'); expect(near_.cut).toBeCloseTo(.9375, 9); expect(near_.warnings.join()).toMatch(/Only 1\/16" between the fitting faces\. Make sure there is room to weld\./); expect(near_.warnings.join()).toMatch(deep); expect(mid(SW1, '3-11/16').warnings.join()).toMatch(/Only 15\/16" between/); expect(mid(SW1, '3-3/4').warnings.join()).not.toMatch(/between the fitting faces/); });
  test('threaded: the faces of two 1" Class 3000 elbows touch at 2 x 1.75 = 3-1/2', () => {
    for (const l of ['3', '3-1/2']) expect(mid(TH1, l)).toMatchObject({cut: null, why: expect.stringMatching(/^The fittings touch at 3-1\/2" centre to centre/)}); expect(mid(TH1, '3-1/2').why).not.toMatch(/socket/); const p = mid(TH1, '4'); expect(p.cut).toBeCloseTo(1.8218, 9); expect(p.warnings.join()).toMatch(/Only 1\/2" between the fitting faces\. Make sure there is room for a wrench\./); expect(p.warnings.join()).not.toMatch(/socket depth/);
    for (const l of ['2-9/16', '2-5/8']) expect(mid({...TH1, size: '1/2'}, l).why).toMatch(/touch at 2-5\/8"/); expect(mid({...TH1, size: '1/2'}, '2-11/16').warnings.join()).toMatch(/Only 1\/16"/); }); // 2 x 1.31 = 2.62. 2-11/16 leaves 0.0675
  test('only one fitting: the pipe has to come out of it, and there is no space to speak of', () => { const one = (l: string) => work(draw(SW1, [[[0, 0, 0], [4, 0, 0], '20'], [[4, 0, 0], [4, 2, 0], l]], {})).pieces[1]; expect(one('1-3/8').why).toMatch(/level with the face of the fitting at 1-3\/8"/); expect(one('1-1/2').cut).toBeCloseTo(.5625, 9); expect(one('1-1/2').warnings.join()).not.toMatch(/between the fitting faces/); }); // 0.875 + 0.50 = 1-3/8
  test('butt weld has no such limit', () => { expect(mid(BW4, '12-1/2').cut).toBeNull(); near([work(draw(BW4, [[[0, 0, 0], [4, 0, 0], '20'], [[4, 0, 0], [4, 2, 0], '12-1/2'], [[4, 2, 0], [0, 2, 0], '20']])).pieces[1].cut], [.25]); });
  test('the cut length calculator has the same rule', () => { for (const [id, a, short, cc, touch, room, gap] of [['cut-sw', 'sw-90-3000.A', '2-1/2', '2-3/4', '2-3/4', 'weld', '1/16'], ['cut-thd', 'thd-90-f3000.A', '3', '3-1/2', '3-1/2', 'a wrench']] as string[][]) { const go = (l: string) => calcById(id)!.run({cc: l, a, b: a, gap}, '1') as any; for (const l of [short, cc]) expect(go(l).error).toContain(`The fittings touch at ${touch}"`); const r = go(`${cc.split('-')[0]}-7/8`); expect(r.main.v).toBeGreaterThan(0); expect(r.warnings.join()).toMatch(id === 'cut-sw' ? /Only 1\/8" between.*room to weld/ : /Only 3\/8" between.*room for a wrench/); } });
  test('a socket of unknown depth gives a warning, and a measured socket weld flange its own depth', () => {
    const v = (l: string) => work(put(draw(SW1, [[[0, 0, 0], [4, 0, 0], '20'], [[4, 0, 0], [4, 4, 0], l], [[4, 4, 0], [4, 8, 0], '20']], {}), [4, 4, 0], valve('sw', '3'))).pieces[1]; expect(v('3')).toMatchObject({cut: .5, warnings: expect.arrayContaining([expect.stringMatching(/very short/)])}); expect(v('4').warnings.join()).toMatch(/is not known\. It is less than 1-1\/16"\. Make sure there is room to weld/); expect(v('5').warnings.join()).not.toMatch(/depth of a socket/); // 3 - 1.5625 - 0.9375 = 0.5, and 4 leaves 1.5, less 0.4375 in the elbow
    // 1" Class 150 socket weld flange is 0.69 through the hub. Pipe 1/4 back from the face is 0.44 in. With 0.4375 in the elbow: 0.25 + 0.9375 + 0.8775 = 2.065, so 2-1/8 leaves 0.06.
    const f = (l: string) => work(put(draw(SW1, [[[0, 0, 0], [4, 0, 0], '20'], [[4, 0, 0], [4, 4, 0], l]], {}), [4, 4, 0], {kind: 'flange', cls: '150', pair: false, takes: {r2: '1/4'}})).pieces[1]; for (const l of ['2', '2-1/16']) expect(f(l).why).toMatch(/touch at 2-1\/16"/); expect(f('2-1/8').cut).toBeCloseTo(.9375, 9); expect(f('2-1/8').warnings.join()).toMatch(/Only 1\/32" between/); });
});

describe('what is said on the piece', () => {
  const says = (w: Worked, i = 0) => w.pieces[i].warnings.join(' | ');
  test('where the length runs to', () => {
    expect(says(work(line({...BW4, size: '16'}, {kind: 'reducer', shape: 'conc'}, '60', {size: '8'})))).toMatch(/to the middle of the reducer, not to its end/); expect(checks(work(line(BW4, {kind: 'reducer', shape: 'conc'}, '60', {size: '2'})))).toMatch(/At 1 reducer the length is taken to the middle/);
    expect(says(work(line(SW1, {kind: 'joint'})))).toMatch(/to the middle of the coupling/); expect(says(work(line(BW4, {kind: 'joint'})))).toMatch(/to the middle of the root gap/); expect(says(work(line(SW1, {kind: 'union', length: '1-1/4'})))).toMatch(/to the middle of the union/); expect(says(work(line(BW4, {kind: 'flange', cls: '150', pair: true})))).toMatch(/to the middle of the gasket/); });
  test('it is said before anything is typed', () => {
    const none = (s: RunSpec, p: Part, want: RegExp, second: Partial<RunSpec> = {}) => { for (const gaps of [{}, {bw: '1/8', gasket: '1/16'}]) { const w = work(line(s, p, '', second, gaps)); expect(cuts(w)).toEqual([null, null]); for (const i of [0, 1]) expect(says(w, i), `${s.joint} ${p.kind}`).toMatch(want); } };
    for (const s of [BW4, SW1, TH1]) none(s, {kind: 'flange', cls: '150', pair: true}, /length is measured to the middle of the gasket/); none(BW4, {kind: 'flange', cls: '150', pair: true, table: 'fl-so-150'}, /middle of the gasket/); for (const s of [SW1, TH1]) none(s, {kind: 'union'}, /length is measured to the middle of the union/);
    for (const joint of ['bw', 'sw', 'thd'] as Joint[]) for (const shape of ['conc', 'ecc'] as const) none({...TH1, joint, size: '2'}, {kind: 'reducer', shape}, /length is measured to the middle of the reducer/, {size: '1-1/2'}); none(SW1, {kind: 'joint'}, /middle of the coupling/); none(BW4, {kind: 'joint'}, /middle of the root gap/); });
  test('everything known against the row used', () => {
    const ell = (s: RunSpec, to: V3) => work(draw(s, [[[0, 0, 0], [4, 0, 0], '120'], [[4, 0, 0], to, '120']])), B = (size: string): RunSpec => ({...BW4, size});
    expect(says(ell(B('14'), [8, 4, 0]))).toMatch(/8\.75 in is shown/); expect(says(ell(B('12'), [8, 4, 0]))).toBe(''); expect(says(ell(B('3/4'), [4, 4, 0]))).toMatch(/Measure this one before you cut/);
    const red = (a: string, b: string, shape: 'conc' | 'ecc') => says(work(line(B(a), {kind: 'reducer', shape, flat: 'top'}, '120', {size: b}))); expect(red('16', '8', 'conc')).toMatch(/No maker's sheet was found for 16 x 8/); expect(red('5', '2', 'ecc')).toMatch(/No maker's sheet/); expect(red('5', '2', 'conc')).not.toMatch(/maker's sheet/);
    const tee = (size: string, b: string) => work(draw(B(size), [[[0, 0, 0], [4, 0, 0], '90'], [[4, 0, 0], [8, 0, 0], '90'], [[4, 0, 0], [4, 4, 0], '90', {size: b}]])); expect(says(tee('16', '16'), 2)).toMatch(/only recommends this figure/); expect(says(tee('12', '12'), 2)).not.toMatch(/recommends/); expect(says(tee('16', '8'), 2)).toMatch(/No maker's sheet was found for 16 x 8/);
    expect(says(work(line({...TH1, size: '2'}, {kind: 'reducer', shape: 'conc'}, '20', {size: '1'})))).toMatch(/Only one published source/); expect(says(work(line(SW1, {kind: 'union', length: '1-1/4'})))).toMatch(/Only one published source/); });
  test('the list of weak rows is really read from the gaps, and every row in it is in the table', () => { expect(Object.entries(WEAK_ROWS).map(([k, v]) => [k, v.length])).toEqual([['bw-redtee', 26], ['bw-conc', 5], ['bw-ecc', 20]]); for (const [id, rows] of Object.entries(WEAK_ROWS)) for (const row of rows) expect(FITTINGS.find(t => t.id === id)!.rows[row], `${id} ${row}`).toBeDefined(); });
});

describe('eccentric reducer in a loop', () => {
  // 4 x 2: the centreline steps (4.5 - 2.375) / 2 = 1.0625. Flat on the bottom, the 2" side is that much lower, so a 40 in riser on the 2" side goes with 38-15/16 on the 4" side.
  const loop = (flat: 'top' | 'bottom' | undefined, back: string) => { const S2 = {size: '2'}; let d = draw(BW4, [[[0, 0, 0], [4, 0, 0], '40'], [[4, 0, 0], [8, 0, 0], '40', S2], [[8, 0, 0], [8, 0, 4], '40', S2], [[8, 0, 4], [4, 0, 4], '40', S2], [[4, 0, 4], [0, 0, 4], '40'], [[0, 0, 4], [0, 0, 0], back]]); d = put(d, [4, 0, 0], {kind: 'reducer', shape: 'ecc', flat}); return put(d, [4, 0, 4], {kind: 'reducer', shape: 'conc'}); };
  test('the step is part of the sum', () => { const d = loop('bottom', '38-15/16'), w = work(d); expect(stops(w)).toBe(''); expect(w.place.get(at(d, [8, 0, 0]))![2]).toBeCloseTo(-1.0625, 9); expect(stops(work(loop('bottom', '40')))).toMatch(/misses by 0'-1 1\/16"/); expect(stops(work(loop('top', '41-1/16')))).toBe(''); expect(stops(work(loop('top', '40')))).toMatch(/misses by/); });
  test('not judged while nobody has said which way is flat, or on a riser', () => { const w = work(loop(undefined, '60')); expect(stops(w)).toBe(''); expect(checks(w)).toMatch(/Pick flat side up or down.*no loop through it is checked/);
    const up = put(draw(BW4, [[[0, 0, 0], [0, 0, 4], '40'], [[0, 0, 4], [0, 0, 8], '40', {size: '2'}]]), [0, 0, 4], {kind: 'reducer', shape: 'ecc', flat: 'top'}), v = work(up); expect(checks(v)).toMatch(/runs up and down here/); expect(v.place.size).toBe(2); near(cuts(v), [37.875, 37.875]); });
});

describe('branch outlets', () => {
  const S34: Partial<RunSpec> = {size: '3/4', sch: '80', joint: 'sw'}, T34: Partial<RunSpec> = {...S34, joint: 'thd'}, olet = (take: string): Part => ({kind: 'outlet', style: 'olet', take}), stub = (take: string): Part => ({kind: 'outlet', style: 'stub', take});
  const header = () => draw(BW4, [[[0, 0, 0], [4, 0, 0], '20'], [[4, 0, 0], [8, 0, 0], '30'], [[8, 0, 0], [12, 0, 0], '25'], [[4, 0, 0], [4, 0, -4], '12', S34], [[8, 0, 0], [8, 0, -4], '12', T34], [[12, 0, 0], [12, 4, 0], '40']]), full = () => put(put(header(), [4, 0, 0], olet('2-3/4')), [8, 0, 0], olet('3'));
  test('the header is one piece through both, and each branch takes its own joint', () => {
    // Header 20 + 30 + 25 = 75, less one elbow at 6.125 = 68.875. Socket branch 2.75 + 1/16 = 2.8125: 9.1875. Threaded branch 3 less 0.5533 make-up = 2.4467: 9.5533. Last leg 40 - 6.125 = 33.875.
    const d = full(), w = work(d); expect(w.pieces.map(p => [p.run, p.runs, p.mark])).toEqual([['r1', ['r1', 'r2', 'r3'], '1'], ['r4', undefined, '2'], ['r5', undefined, '3'], ['r6', undefined, '4']]); near(cuts(w), [68.875, 9.1875, 9.5533, 33.875]); expect(w.pieces[0].centre).toBe(75); expect(stops(w)).toBe(''); expect(pieceOf(w, 'r3')!.mark).toBe('1');
    expect(w.items.find(i => i.kind === 'pipe' && i.size === '4')).toMatchObject({qty: 102.75, incomplete: undefined, runs: ['r1', 'r2', 'r3', 'r6']}); expect(qty(w, 'weld', 'Branch weld', '3/4')).toBe(2); expect(qty(w, 'weld', 'Socket weld', '3/4')).toBe(1); expect(qty(w, 'weld', 'Butt weld', '4')).toBe(2); expect(qty(w, 'weld')).toBe(5); expect(qty(w, 'fitting', 'Socket outlet', '4x3/4')).toBe(1); expect(qty(w, 'fitting', 'Threaded outlet')).toBe(1);
    expect(nameOf(d, at(d, [4, 0, 0]))).toBe('4" × 3/4" socket outlet'); expect(w.problems.filter(p => p.level === 'check' && /ASME B31\.5.*reinforcement/.test(p.text)).length).toBe(1); expect(w.pieces[1].warnings.join()).toMatch(/header centreline to the socket bottom/); });
  test('the header is the same whichever end it was drawn from', () => { const d = full(), turned: Iso = {...d, runs: [...d.runs].reverse().map(r => r.id === 'r2' ? {...r, a: r.b, b: r.a} : r)}, w = work(turned), p = pieceOf(w, 'r1')!; expect(p.cut).toBeCloseTo(68.875, 9); expect(p.runs!.length).toBe(3); expect(p.run).toBe('r3'); });
  test('butt weld outlet, and a stub', () => {
    const B1: Partial<RunSpec> = {size: '1'}, legs: Leg[] = [[[0, 0, 0], [4, 0, 0], '20'], [[4, 0, 0], [8, 0, 0], '20'], [[4, 0, 0], [4, 4, 0], '12', B1]], b = work(put(draw(BW4, legs), [4, 0, 0], olet('3'))); near(cuts(b), [40, 8.875]); expect(qty(b, 'weld')).toBe(2); expect(qty(b, 'fitting', 'Butt weld outlet')).toBe(1); // 12 - 3 - 1/8
    const d = put(draw(BW4, legs), [4, 0, 0], stub('2-1/4')), s = work(d); near(cuts(s), [40, 9.75]); expect(qty(s, 'weld')).toBe(1); expect(qty(s, 'fitting')).toBe(0); expect(s.pieces[1].warnings.join()).toMatch(/coped to fit/); expect(checks(s)).toMatch(/1 stub-in branch has to be confirmed/); expect(nameOf(d, at(d, [4, 0, 0]))).toBe('4" × 1" stub-in'); });
  test('what is missing stops only the pipe it belongs to', () => {
    const a = work(setRun(full(), 'r2', {length: ''})); expect(a.pieces[0]).toMatchObject({cut: null, centre: null, why: expect.stringMatching(/through 2 branch outlets\. 1 of its 3 centre to centre lengths is missing/)}); expect(a.pieces[1].cut).not.toBeNull(); expect(a.items.find(i => i.kind === 'pipe' && i.size === '4')!.incomplete).toBeTruthy();
    const d = header(), b = work(put(put(d, [4, 0, 0], olet('')), [8, 0, 0], olet('2'))); expect(b.pieces[0].cut).toBeCloseTo(68.875, 9); expect(b.pieces[1].why).toMatch(/Enter the takeoff of the branch outlet: header centreline to the socket bottom/); expect(b.pieces[2].why).toMatch(/does not reach the outside of the 4" pipe/); }); // the pipe itself is 2.25 from the centre
  test('where one cannot go, and where one is suggested', () => {
    const X: V3 = [4, 0, 0], tee = (b: Partial<RunSpec>, second: Partial<RunSpec> = {}, to: V3 = [4, 4, 0]) => draw(BW4, [[[0, 0, 0], X, '20'], [X, [8, 0, 0], '20', second], [X, to, '20', b]]), why = (d: Iso) => { const w = work(d); expect(stops(w)).not.toBe(''); expect(w.pieces.every(p => p.cut == null)).toBe(true); return w.pieces[0].why; };
    expect(why(put(tee(S34, {sch: '80'}), X, olet('3')))).toMatch(/same size and schedule/); expect(why(put(tee(S34, {}, [8, 4, 0]), X, olet('3')))).toMatch(/90°/); expect(why(put(tee({size: '6'}), X, olet('3')))).toMatch(/bigger than the pipe/); expect(why(line(BW4, olet('3')))).toMatch(/needs a branch/);
    expect(why(tee(S34))).toMatch(/joins the two.*pick a branch outlet here/); expect(why(tee({size: '3/4'}))).toMatch(/No figure is listed.*pick a branch outlet here/); expect(why(draw(SW1, [[[0, 0, 0], X, '20'], [X, [8, 0, 0], '20'], [X, [4, 4, 0], '20', {size: '1/2'}]], {}))).toMatch(/reducing tee.*pick a branch outlet here/); expect(why(tee(S34, {size: '3'}))).not.toMatch(/branch outlet/);
    const g = work(setRun(full(), 'r2', {direct: true})); expect(pieceOf(g, 'r2')!.why).toMatch(/so it is pipe/); });
  test('taking the branch away leaves a plain joint, and an outlet welded straight to an elbow has no pipe', () => {
    const d = full(), e = removeRun(d, 'r4'); expect(e.iso.nodes.find(n => n.id === at(d, [4, 0, 0]))!.part).toEqual({kind: 'auto'});
    // 1" butt weld outlet 3.00 to the bevel, 1" long radius 90 1.50, one 1/8 gap = 4.625
    const B1: Partial<RunSpec> = {size: '1'}, w = work(setRun(put(draw(BW4, [[[0, 0, 0], [4, 0, 0], '20'], [[4, 0, 0], [8, 0, 0], '20'], [[4, 0, 0], [4, 4, 0], '', B1], [[4, 4, 0], [8, 4, 0], '20', B1]]), [4, 0, 0], olet('3')), 'r3', {direct: true})); expect(w.direct.get('r3')!.centre).toBeCloseTo(4.625, 9); expect(qty(w, 'weld', 'Butt weld', '1')).toBe(2); expect(qty(w, 'weld', 'Branch weld')).toBe(1); });
  // 8" pipe is 8.625 outside, 4" is 4.5. An 8" long radius 90 is 12, plus a 1/8 root gap = 12-1/8 to the pipe. Half the 4" branch is 2-1/4.
  const BW8: RunSpec = {...BW4, size: '8'}, B4: Partial<RunSpec> = {size: '4'}, off8 = (first: string, last = '60') => work(put(draw(BW8, [[[0, -4, 0], [0, 0, 0], '60'], [[0, 0, 0], [4, 0, 0], first], [[4, 0, 0], [12, 0, 0], last], [[4, 0, 0], [4, 0, 4], '20', B4]]), [4, 0, 0], olet('5-1/2')));
  test('an outlet on a fitting, or on its weld, stops the header', () => {
    const on = off8('6'); expect(on.pieces[1]).toMatchObject({cut: null, why: expect.stringMatching(/8" × 4" butt weld outlet lands on the 8" 90° elbow, long radius\. It is 0'-6" from that point, and the fitting reaches 1'-0 1\/8"/)}); expect(stops(on)).toMatch(/lands on/); expect(on.pieces[2].cut).not.toBeNull();
    for (const l of ['12-1/8', '12-1/4', '14-3/8']) expect(off8(l).pieces[1].cut, l).toBeNull(); expect(off8('14').pieces[1].why).toMatch(/runs into the 8" 90° elbow, long radius or its weld.*Half the branch is 2-1\/4"/); // 12.125 + 2.25 = 14-3/8 is just touching
    const close = off8('15'); expect(close.pieces[1].cut).toBeCloseTo(62.875, 9); expect(checks(close)).toMatch(/is 0'-0 5\/8" at most from the 8" 90° elbow, long radius\. Confirm the spacing with the job spec and the weld procedure/); // 15 - 14.375
    expect(checks(off8('18-3/4'))).toMatch(/Confirm the spacing/); expect(checks(off8('18-7/8'))).not.toMatch(/Confirm the spacing/); expect(off8('40', '2').pieces[1].why).toMatch(/hangs over the end of the pipe/); expect(stops(off8('6', ''))).not.toMatch(/lands on/); }); // 14.375 + 4.5 = 18-7/8 is one branch clear. A length missing: not judged
  test('the short piece rule holds between a stub and a fitting', () => { const f = (l: string) => work(put(draw(BW4, [[[0, 0, 0], [4, 0, 0], '20'], [[4, 0, 0], [8, 0, 0], '20'], [[4, 0, 0], [4, 4, 0], l, SW1], [[4, 4, 0], [8, 4, 0], '20', SW1]]), [4, 0, 0], stub('2-1/4'))).pieces[1]; expect(f('3-5/8').why).toMatch(/touch at 3-5\/8"/); expect(f('4').cut).toBeCloseTo(.8125, 9); expect(f('4').warnings.join()).toMatch(/Only 3\/8" between/); }); // 2.25 + 0.875 + 0.50 = 3.625. 4 - 2.25 - 0.9375
  test('two outlets on each other', () => {
    const two = (gap: string, to: V3 = [8, 0, 4]) => work(put(put(draw(BW8, [[[0, 0, 0], [4, 0, 0], '20'], [[4, 0, 0], [8, 0, 0], gap], [[8, 0, 0], [12, 0, 0], '20'], [[4, 0, 0], [4, 0, 4], '20', B4], [[8, 0, 0], to, '20', B4]]), [4, 0, 0], olet('5-1/2')), [8, 0, 0], olet('5-1/2')));
    for (const g of ['1', '4-1/2']) expect(two(g).pieces[0].why).toMatch(/run into each other\. They are 0'-.* apart, centre to centre/); expect(two('5').pieces[0].cut).toBeCloseTo(45, 9); expect(checks(two('5'))).toMatch(/have 0'-0 1\/2" at most between them\. Confirm/); expect(checks(two('9'))).not.toMatch(/Confirm the spacing/); // 4.5 + 4.5
    // On opposite sides, or a quarter turn round, two 4" branches on 8" pipe cannot meet: each covers 31° either way (sine 2.25 / 4.3125).
    for (const to of [[8, 0, -4], [8, 4, 0]] as V3[]) { const w = two('1', to); expect(w.pieces[0].cut).toBeCloseTo(41, 9); expect(checks(w)).toMatch(/different sides of the pipe, 0'-1" apart along it\. Confirm/); } });
  test('the label says what to measure', () => { expect(outletTakeLabel('olet', 'bw')).toBe('header centreline to the bevelled end of the outlet'); expect(outletTakeLabel('stub', 'thd')).toBe('header centreline to the end of the branch pipe'); });
});

describe('what is missing or cannot be', () => {
  test('a missing length gives no cut, and the total says it is short', () => {
    const d = draw(BW4, [[[0, 0, 0], [4, 0, 0], '48'], [[4, 0, 0], [4, 2, 0], ''], [[4, 2, 0], [0, 2, 0], '48']]), w = work(d); expect(cuts(w)).toEqual([41.875, null, 41.875]); expect(w.pieces[1].why).toBe('Enter the centre to centre length of this run.'); expect(w.items.find(i => i.kind === 'pipe')).toMatchObject({qty: 83.75, incomplete: expect.stringMatching(/1 of 3 pieces has no cut length/)});
    expect([...w.place.keys()]).toEqual([at(d, [0, 0, 0]), at(d, [4, 0, 0])]); // the far leg is measured too, but nothing ties it to this one
    for (const bad of ['abc', '-4', '0']) { const x = work(setRun(d, 'r2', {length: bad})); expect(x.pieces[1].cut).toBeNull(); expect(stops(x)).not.toBe(''); } });
  test('no root gap, no butt weld cut', () => { const w = work(draw(BW4, [[[0, 0, 0], [4, 0, 0], '48'], [[4, 0, 0], [4, 2, 0], '24']], {})); expect(cuts(w)).toEqual([null, null]); expect(stops(w)).toBe('Enter the root gap for this drawing. Use 0 if there is none.'); near(cuts(work(draw(BW4, [[[0, 0, 0], [4, 0, 0], '48']], {}))), [48]); });
  test('fittings longer than the run', () => {
    const d = draw(BW4, [[[0, 0, 0], [4, 0, 0], '48'], [[4, 0, 0], [4, 2, 0], '12'], [[4, 2, 0], [0, 2, 0], '48']]), w = work(d); expect(w.pieces[1]).toMatchObject({cut: null, why: expect.stringMatching(/take up more than .* by 1\/4"/)}); // 12.25 into 12
    expect(work(setRun(d, 'r2', {length: '12-1/8'})).pieces[1].why).toMatch(/Two fittings welded straight to each other come to 1'-0 1\/8" here.*mark the run fitting to fitting/); });
  test('a blank table cell or a size not listed', () => {
    expect(FITTINGS.find(t => t.id === 'thd-90-m300')!.rows['4']).toBeUndefined(); expect(FITTINGS.find(t => t.id === 'bw-redtee')!.rows['4x3/4']).toBeUndefined();
    const e = work(put(draw({...TH1, size: '4'}, [[[0, 0, 0], [4, 0, 0], '40'], [[4, 0, 0], [4, 2, 0], '40']]), [4, 0, 0], {kind: 'auto', table: 'thd-90-m300'})); expect(cuts(e)).toEqual([null, null]); expect(e.pieces[0].why).toMatch(/No figure is listed for 4" in: Threaded 90° elbow, malleable, Class 300/);
    const t = work(draw(BW4, [[[0, 0, 0], [4, 0, 0], '36'], [[4, 0, 0], [8, 0, 0], '36'], [[4, 0, 0], [4, 0, 3], '20', {size: '3/4'}]])); expect(cuts(t)).toEqual([null, null, null]); expect(qty(t, 'fitting', 'Reducing tee', '4x3/4')).toBe(1); });
  test('shapes no fitting makes', () => {
    const X: V3 = [4, 0, 0], legs = (...to: [V3, Partial<RunSpec>?][]): Leg[] => to.map(([p, s]) => [X, p, '40', s]), why = (...to: [V3, Partial<RunSpec>?][]) => { const w = work(draw(BW4, legs(...to))); expect(cuts(w)).toEqual(to.map(() => null)); expect(stops(w)).not.toBe(''); return w.pieces[0].why; };
    expect(why([[0, 0, 0]], [[8, 0, 0]], [[4, 4, 0]], [[4, -4, 0]])).toMatch(/That is a cross/); expect(why([[0, 0, 0]], [[8, 0, 0]], [[8, 4, 0]])).toMatch(/lateral/); expect(why([[0, 0, 0]], [[4, 4, 0]], [[4, 0, 4]])).toMatch(/no two are in line/);
    expect(why([[0, 0, 0]], [[0, 4, 0]])).toMatch(/turns back on itself by 135°/); expect(why([[0, 0, 0]], [[4, 4, 0], {size: '2'}])).toMatch(/reducing elbow/); expect(why([[0, 0, 0]], [[8, 0, 0], {joint: 'thd'}])).toMatch(/No fitting in the tables joins the two/); expect(why([[0, 0, 0]], [[8, 0, 0]], [[4, 4, 0], {size: '6'}])).toMatch(/branch is bigger/);
    expect(why([[0, 0, 0]], [[8, 0, 0], {size: '2'}], [[4, 4, 0], {size: '2'}])).toMatch(/reducer beside the tee/); expect(why([[0, 0, 0]], [[8, 0, 0]], [[4, 4, 0]], [[4, -4, 0]], [[4, 0, 4]])).toMatch(/5 runs meet here/);
    const w = work(draw(BW4, legs([[0, 0, 0]], [[4, 4, 0]], [[4, 0, 4]]))); expect(w.items.find(i => i.kind === 'other')).toMatchObject({qty: 1, incomplete: expect.stringMatching(/not decided/)}); });
  test('a picked part that does not suit is refused', () => {
    const turn: Iso = draw(BW4, [[[0, 0, 0], [4, 0, 0], '40'], [[4, 0, 0], [4, 2, 0], '40']]), why = (p: Part, d = turn) => { const w = work(put(d, [4, 0, 0], p)); expect(cuts(w)).toEqual([null, null]); return w.pieces[0].why; };
    for (const table of ['bw-45', 'bw-tee', 'sw-90-3000', 'nonsense', 'fl-wn-150']) why({kind: 'auto', table}); for (const p of [{kind: 'open'}, {kind: 'cap'}, {kind: 'joint'}, {kind: 'reducer', shape: 'conc'}, {kind: 'flange', cls: '150', pair: true}] as Part[]) why(p);
    const s = line(BW4, {kind: 'auto'}); expect(why({kind: 'reducer', shape: 'conc'}, s)).toMatch(/same size/); expect(why({kind: 'flange', cls: '150', pair: false}, s)).toMatch(/something to bolt to/); expect(why({kind: 'flange', cls: '150', pair: true, table: 'fl-wn-300'}, s)).toMatch(/Class 300, but Class 150/); expect(why({kind: 'union'}, s)).toMatch(/no butt weld union/); expect(why(valve('flanged', '9'), s)).toMatch(/Pick the flange class/); });
});

describe('looks like millimetres', () => {
  test('a gap or gasket far over the usual is asked about, and still used', () => {
    const go = (gaps: Partial<Iso['gaps']>) => work(draw(BW4, [[[0, 0, 0], [4, 0, 0], '48'], [[4, 0, 0], [4, 2, 0], '48']], gaps)), w = go({bw: '3', gasket: '2', sw: '1.5'}); near(cuts(w), [39, 39]); for (const t of ['root gap is typed as 3. That is 3 in. Did you mean mm?', 'gasket thickness is typed as 2. That is 2 in. Did', 'socket gap is typed as 1.5. That is 1-1/2 in. Did']) expect(checks(w)).toContain(t); // 48 - 6 - 3
    for (const gaps of [{bw: '1/4', gasket: '1/4', sw: '1/8'}, {bw: '3 mm', gasket: '10 mm'}, {bw: ''}]) expect(checks(go(gaps))).not.toMatch(/mean mm/); expect(checks(go({bw: '5/16'}))).toMatch(/That is 5\/16 in/); });
  test('the calculators ask too', () => { const ask = (id: string, a: string, gap: string) => JSON.stringify(calcById(id)!.run({cc: '48', a, b: 'plain', gap}, '1')); expect(ask('cut-bw', 'bw-90lr.A', '3')).toMatch(/root gap is typed as 3\. That is 3 in\. Did you mean mm\?/); expect(ask('cut-sw', 'sw-90-3000.A', '1.6')).toMatch(/That is 1\.6 in/); for (const [id, a, g] of [['cut-bw', 'bw-90lr.A', '1/8'], ['cut-sw', 'sw-90-3000.A', '1/16'], ['cut-bw', 'bw-90lr.A', '3 mm']]) expect(ask(id, a, g)).not.toMatch(/mean mm/); });
});

describe('pipes that cross without being joined', () => {
  const crosses = (d: Iso) => work(d).problems.filter(p => /cross here/.test(p.text)), X = (legs: Leg[]) => crosses(draw(BW4, legs));
  test('both runs are named, with the place', () => {
    const c = X([[[10, 10, 0], [14, 10, 0], '48'], [[0, 0, 0], [4, 0, 0], '48'], [[2, -2, 0], [2, 2, 0], '48']]); expect(c).toEqual([{level: 'check', text: 'Run 2 and run 3 cross here but are not joined.', run: 'r3', runs: ['r2', 'r3'], at: [2, 0, 0]}]);
    expect(X([[[0, 0, 0], [3, 3, 0], '48'], [[0, 3, 0], [3, 0, 0], '48']])[0].at).toEqual([1.5, 1.5, 0]); }); // half way between grid points
  test('not where they pass over each other, touch at an end, join or run side by side', () => {
    expect(X([[[0, 0, 0], [4, 0, 0], '48'], [[2, -2, 1], [2, 2, 1], '48']])).toEqual([]); expect(X([[[0, 0, 0], [4, 0, 0], '48'], [[2, 0, 0], [2, 2, 0], '48']])).toEqual([]); expect(X([[[0, 0, 0], [4, 0, 0], '48'], [[4, 0, 0], [4, 4, 0], '48']])).toEqual([]); expect(X([[[0, 0, 0], [4, 0, 0], '48'], [[0, 1, 0], [4, 1, 0], '48']])).toEqual([]); expect(X([[[0, 0, 0], [4, 0, 0], '48'], [[5, -2, 0], [5, 2, 0], '48']])).toEqual([]); });
});

describe('true positions', () => {
  const box = (last: string) => draw(BW4, [[[0, 0, 0], [4, 0, 0], '48'], [[4, 0, 0], [4, 2, 0], '24'], [[4, 2, 0], [0, 2, 0], last], [[0, 2, 0], [0, 0, 0], '24']]);
  test('a loop that closes, and one that does not', () => {
    const w = work(box('48')); expect(stops(w)).toBe(''); near(cuts(w), [35.75, 11.75, 35.75, 11.75]); expect(w.place.size).toBe(4); // 48 - 12.25, 24 - 12.25
    expect(stops(work(box('49-1/2')))).toMatch(/does not close.*misses by 0'-1 1\/2"/); expect(stops(work(box('48-1/8')))).toBe(''); });
  test('a loop with one side not measured is not judged', () => { const w = work(box('')); expect(stops(w)).toBe(''); expect(w.place.size).toBe(4); });
  test('two measured loops sharing a side', () => {
    // 3-4-5: 30 along, 40 up, and the slope back must be 50
    const tri = (l: string) => stops(work(draw(BW2, [[[0, 0, 0], [3, 0, 0], '30'], [[3, 0, 0], [3, 4, 0], '40'], [[3, 4, 0], [0, 0, 0], l]]))); expect(tri('50')).not.toMatch(/close/); expect(tri('52')).toMatch(/misses by 0'-2"/); });
});

test('the cut length calculator gives the same answer for the same fittings', () => {
  let n = 0; for (const joint of ['bw', 'sw', 'thd'] as Joint[]) for (const size of SIZES) for (const [table, port, to] of [[{bw: 'bw-90lr', sw: 'sw-90-3000', thd: 'thd-90-f3000'}[joint], 'A', [4, 4, 0]], [{bw: 'bw-45', sw: 'sw-45-3000', thd: 'thd-45-f3000'}[joint], {bw: 'B', sw: 'A', thd: 'C'}[joint], [8, 4, 0]]] as [string, string, V3][]) {
    const mine = work(draw({size, sch: '40', joint}, [[[0, 0, 0], [4, 0, 0], '200'], [[4, 0, 0], to, '150']])).pieces[0].cut, theirs = calcById(`cut-${joint}`)!.run({cc: '200', a: 'plain', b: `${table}.${port}`, gap: joint === 'sw' ? undefined : '1/8'}, size);
    expect(mine, `${table} ${size}`).toBe('main' in theirs ? theirs.main.v : null); if (mine != null) n++; }
  expect(n).toBeGreaterThan(80); });

test('tables offered at a point all work there', () => {
  const d = draw(TH1, [[[0, 0, 0], [4, 0, 0], '20'], [[4, 0, 0], [4, 2, 0], '20']]), ids = tablesFor(d, at(d, [4, 0, 0])).map(t => t.id); expect(ids).toContain('thd-90-f6000'); expect(ids.some(i => i.includes('street'))).toBe(false); for (const table of ids) expect(cuts(work(put(d, [4, 0, 0], {kind: 'auto', table}))).every(c => c != null), table).toBe(true); });

test('random drawings never throw, never cut with something missing, and never change what they were given', () => {
  let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, of = <T,>(l: readonly T[]) => l[Math.floor(rnd() * l.length)];
  const freeze = (x: any): any => { if (x && typeof x === 'object') { Object.values(x).forEach(freeze); Object.freeze(x); } return x; }, LEN = ['', '', '10', `4' 3-1/2`, '1200 mm', '1', 'junk', '-5', '0', '100', '60'], TAB = [undefined, undefined, undefined, 'junk', ...FITTINGS.map(t => t.id)];
  const part = (): Part => of<() => Part>([() => ({kind: 'auto', table: of(TAB)}), () => ({kind: 'auto'}), () => ({kind: 'auto'}), () => ({kind: 'open'}), () => ({kind: 'cap'}), () => ({kind: 'joint', table: of(TAB)}), () => ({kind: 'union', length: of(LEN), table: of(TAB)}), () => ({kind: 'reducer', shape: of(['conc', 'ecc'] as const), table: of(TAB)}), () => ({kind: 'flange', cls: of(['150', '300'] as const), pair: rnd() < .6, table: of(TAB), take: of(LEN), takes: of([undefined, {r0: of(LEN), r1: of(LEN)}])}), () => valve(of(['bw', 'sw', 'thd', 'flanged'] as const), of(LEN), {valve: of(['globe', 'angle', 'butterfly'] as const), cls: of([undefined, '150', '300'])}), () => ({kind: 'equipment', name: of(['', 'Pump'])}), () => ({kind: 'outlet', style: of(['olet', 'stub'] as const), take: of(LEN)})])();
  let cut = 0; for (let i = 0; i < 10000; i++) {
    const nodes = Array.from({length: 2 + Math.floor(rnd() * 6)}, (_, k) => ({id: `n${k}`, at: [of([0, 1, 2]), of([0, 1, 2]), of([0, 0, 1])] as V3, part: part()})), joint = of(['bw', 'sw', 'thd'] as const), size = of(['1', '2', '4', '8']);
    const d: Iso = freeze({...newIso(), gaps: {bw: of(['', '1/8', '0', 'x', '-1', '1/8']), sw: of(['', '1/16', 'x']), gasket: of([undefined, '1/16', ''])}, nodes, runs: Array.from({length: 1 + Math.floor(rnd() * 7)}, (_, k) => ({id: `r${k}`, a: of(nodes).id, b: rnd() < .02 ? 'gone' : of(nodes).id, size: rnd() < .8 ? size : of(['1', '2', '4', '9']), sch: of(['40', '80', 'zz']), joint: rnd() < .9 ? joint : of(['bw', 'sw', 'thd'] as const), length: of(LEN), ...(rnd() < .15 ? {direct: true as const} : {})}))});
    const w = work(d); expect(w.fitted.size).toBe(nodes.length); expect([...w.pieces.flatMap(p => p.runs ?? [p.run]), ...w.direct.keys()].sort()).toEqual(d.runs.map(r => r.id).sort()); for (const j of w.direct.values()) { expect(d.runs.find(r => r.id === j.run)!.direct).toBe(true); expect(w.pieces.some(p => p.run === j.run)).toBe(false); if (j.centre == null) expect(j.why).not.toBe(''); else expect(j.centre).toBeGreaterThan(0); }
    for (const p of w.pieces) { const r = d.runs.find(x => x.id === p.run)!, all = (p.runs ?? [p.run]).map(i => calc.parseLen(d.runs.find(x => x.id === i)!.length)), l = all.some(v => v == null || v <= 0) ? null : all.reduce<number>((n, v) => n + v!, 0); if (p.cut == null) { expect(p.why).not.toBe(''); continue; } cut++; expect(p.why).toBe(''); expect(l! > 0).toBe(true); expect(p.cut > 0 && p.cut <= l!).toBe(true); expect(l! - p.takeA! - p.takeB!).toBeCloseTo(p.cut, 9);
      if (!p.runs) for (const id of [r.a, r.b]) { const n = nodes.find(x => x.id === id)!; if (n.part.kind === 'valve') expect((calc.parseLen(n.part.length) ?? 0) > 0).toBe(true); expect(w.fitted.get(id)!.problem).toBeUndefined(); } }
    for (const q of w.place.values()) expect(q.every(Number.isFinite)).toBe(true); for (const it of w.items) { expect(Number.isFinite(it.qty)).toBe(true); if (it.kind === 'pipe' && w.pieces.some(p => p.cut == null && it.runs!.includes(p.run))) expect(it.incomplete).toBeTruthy(); } }
  expect(cut).toBeGreaterThan(200); });
test('every part has a name', () => { expect(partName({kind: 'equipment', name: ' '})).toBe('Equipment'); expect(partName(valve('flanged', '', {cls: '300'}))).toBe('Globe valve, flanged, Class 300'); });
test('a part put in a run by the editor is worked out', () => { const d = draw(BW4, [[[0, 0, 0], [4, 0, 0], '48']]), e = insertPart(d, 'r1', valve('bw', '12')), w = work(setRun(setRun(e.iso, 'r1', {length: '20'}), 'r2', {length: '28'})); near(cuts(w), [13.875, 21.875]); });
test('the gasket is listed as it was typed, never rounded to the nearest fraction', () => {
  const name = (gasket: string) => work(put(draw(BW4, [[[0, 0, 0], [2, 0, 0], '40'], [[2, 0, 0], [4, 0, 0], '40']], {bw: '1/8', gasket}), [2, 0, 0], {kind: 'flange', cls: '150', pair: true})).items.find(i => i.kind === 'gasket')!.name;
  expect(name('1/16')).toContain('1/16'); expect(name('1.5 mm')).toContain('1.5 mm'); expect(name('3 mm')).toContain('3 mm'); expect(name('1/8')).toContain('1/8');
});
