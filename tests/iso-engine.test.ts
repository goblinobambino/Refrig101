/** Every expected number is worked by hand from the published table figure written beside it. None was copied from the code's output. */
import {describe, expect, test} from 'vitest';
import {addRun, insertPart, newIso, setNode, setRun, type RunSpec} from '../src/domain/iso/edit';
import {nameOf, partName, tablesFor, valveLengthLabel, work} from '../src/domain/iso/engine';
import {calcById} from '../src/domain/calculators';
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
    expect(checks(w)).toMatch(/steps over by 1-1\/16"/); // (4.5 - 2.375) / 2 = 1.0625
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
  const part = (): Part => of<() => Part>([() => ({kind: 'auto', table: of(TAB)}), () => ({kind: 'auto'}), () => ({kind: 'auto'}), () => ({kind: 'open'}), () => ({kind: 'cap'}), () => ({kind: 'joint', table: of(TAB)}), () => ({kind: 'union', length: of(LEN), table: of(TAB)}), () => ({kind: 'reducer', shape: of(['conc', 'ecc'] as const), table: of(TAB)}), () => ({kind: 'flange', cls: of(['150', '300'] as const), pair: rnd() < .6, table: of(TAB), take: of(LEN)}), () => valve(of(['bw', 'sw', 'thd', 'flanged'] as const), of(LEN), {valve: of(['globe', 'angle', 'butterfly'] as const), cls: of([undefined, '150', '300'])}), () => ({kind: 'equipment', name: of(['', 'Pump'])})])();
  let cut = 0; for (let i = 0; i < 6000; i++) {
    const nodes = Array.from({length: 2 + Math.floor(rnd() * 6)}, (_, k) => ({id: `n${k}`, at: [of([0, 1, 2]), of([0, 1, 2]), of([0, 0, 1])] as V3, part: part()})), joint = of(['bw', 'sw', 'thd'] as const), size = of(['1', '2', '4', '8']);
    const d: Iso = freeze({...newIso(), gaps: {bw: of(['', '1/8', '0', 'x', '-1', '1/8']), sw: of(['', '1/16', 'x']), gasket: of([undefined, '1/16', ''])}, nodes, runs: Array.from({length: 1 + Math.floor(rnd() * 7)}, (_, k) => ({id: `r${k}`, a: of(nodes).id, b: rnd() < .02 ? 'gone' : of(nodes).id, size: rnd() < .8 ? size : of(['1', '2', '4', '9']), sch: of(['40', '80', 'zz']), joint: rnd() < .9 ? joint : of(['bw', 'sw', 'thd'] as const), length: of(LEN), ...(rnd() < .15 ? {direct: true as const} : {})}))});
    const w = work(d); expect(w.fitted.size).toBe(nodes.length); expect(w.pieces.length + w.direct.size).toBe(d.runs.length); for (const j of w.direct.values()) { expect(d.runs.find(r => r.id === j.run)!.direct).toBe(true); expect(w.pieces.some(p => p.run === j.run)).toBe(false); if (j.centre == null) expect(j.why).not.toBe(''); else expect(j.centre).toBeGreaterThan(0); }
    for (const p of w.pieces) { const r = d.runs.find(x => x.id === p.run)!, l = calc.parseLen(r.length); if (p.cut == null) { expect(p.why).not.toBe(''); continue; } cut++; expect(p.why).toBe(''); expect(l! > 0).toBe(true); expect(p.cut > 0 && p.cut <= l!).toBe(true); expect(l! - p.takeA! - p.takeB!).toBeCloseTo(p.cut, 9);
      for (const id of [r.a, r.b]) { const n = nodes.find(x => x.id === id)!; if (n.part.kind === 'valve') expect((calc.parseLen(n.part.length) ?? 0) > 0).toBe(true); expect(w.fitted.get(id)!.problem).toBeUndefined(); } }
    for (const q of w.place.values()) expect(q.every(Number.isFinite)).toBe(true); for (const it of w.items) { expect(Number.isFinite(it.qty)).toBe(true); if (it.kind === 'pipe' && w.pieces.some(p => p.cut == null && it.runs!.includes(p.run))) expect(it.incomplete).toBeTruthy(); } }
  expect(cut).toBeGreaterThan(200); });
test('every part has a name', () => { expect(partName({kind: 'equipment', name: ' '})).toBe('Equipment'); expect(partName(valve('flanged', '', {cls: '300'}))).toBe('Globe valve, flanged, Class 300'); });
test('a part put in a run by the editor is worked out', () => { const d = draw(BW4, [[[0, 0, 0], [4, 0, 0], '48']]), e = insertPart(d, 'r1', valve('bw', '12')), w = work(setRun(setRun(e.iso, 'r1', {length: '20'}), 'r2', {length: '28'})); near(cuts(w), [13.875, 21.875]); });
