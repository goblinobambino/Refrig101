/** Every expected number here was worked out by hand from the published table figures written beside it. None was copied from the code's output. */
import {describe, expect, test} from 'vitest';
import {CALCS, calcById, endChoices, packReading, readReading, readingIn, takeoffs, type Done, type Result, type Text} from '../src/domain/calculators';
import {FITTINGS, SETS, SIZES} from '../src/data/tables';

const run = (id: string, t: Text, size = '2'): Result => calcById(id)!.run(t, size);
const done = (id: string, t: Text, size = '2'): Done => { const r = run(id, t, size); if (!('main' in r)) throw new Error(`${id} ${size}: ${JSON.stringify(r)}`); return r; };
const row = (d: Done, label: string) => d.rows.find(r => r.label === label)!.v;
// These throw, so a result that merely mentions the right words cannot pass for a refusal.
const refused = (r: Result) => { if ('error' in r) return r.error; throw new Error(`not refused: ${JSON.stringify(r).slice(0, 200)}`); };
const waits = (r: Result) => { if ('wait' in r) return r.wait; throw new Error(`not waiting: ${JSON.stringify(r).slice(0, 200)}`); };
/** A refusal test means something only if the table really has nothing there. */
const blank = (table: string, size: string, key: string) => expect(FITTINGS.find(f => f.id === table)!.rows[size]?.[key] ?? null, `${table} ${size} ${key} should be blank`).toBeNull();

describe('cut length, threaded: centre to centre less (centre to end − make-up) at each end', () => {
  const cases: [string, Text, number, string][] = [
    ['1/2', {cc: '12', a: 'thd-90-f3000.A', b: 'plain'}, 11.2243, '1.31 − 0.5343 = 0.7757; 12 − 0.7757'],
    ['3/4', {cc: '24"', a: 'thd-90-f3000.A', b: 'thd-45-f3000.C'}, 22.4866, '1.50 − 0.5533 = 0.9467; 1.12 − 0.5533 = 0.5667; 24 − 1.5134'],
    ['1', {cc: '10', a: 'thd-street90-f3000.A', b: 'plain'}, 8.9309, 'street 90, female end: 1.73 − 0.6609 = 1.0691; 10 − 1.0691'],
    ['1-1/2', {cc: '2 ft', a: 'thd-90-m150.A', b: 'thd-90-m150.A'}, 21.4818, '1.94 − 0.6809 = 1.2591; 24 − 2.5182'],
    ['2', {cc: "3'-4", a: 'thd-90-f3000.A', b: 'thd-90-f3000.A'}, 36.3938, '2.50 − 0.6969 = 1.8031; 40 − 3.6062'],
    ['3', {cc: '30', a: 'thd-90-f3000.A', b: 'plain'}, 27.266, '3.75 − 1.016 = 2.734; 30 − 2.734'],
    ['2', {cc: '20', a: 'own', 'ta@2': '1-3/4', b: 'plain'}, 18.25, '20 − 1.75, typed takeoff is used as it is'],
  ];
  for (const [size, t, want, how] of cases) test(`${size}": ${how}`, () => { const d = done('cut-thd', t, size); expect(d.main.v).toBeCloseTo(want, 6); expect(row(d, 'Exact')).toBe(d.main.v); });
  test('the text says the takeoff depends on make-up', () => expect(done('cut-thd', cases[0][1], '1/2').note).toMatch(/depends on make-up/));
});

describe('cut length, socket weld: centre to socket bottom + gap at each end', () => {
  const cases: [string, Text, number, string][] = [
    ['3/8', {cc: '10', a: 'sw-90-3000.A', b: 'sw-90-3000.A'}, 8.8125, '17/32 + 1/16 = 19/32 each; 10 − 1-3/16'],
    ['2', {cc: '30', a: 'sw-90-3000.A', b: 'sw-45-3000.A'}, 27.375, '1-1/2 + 1/16 and 1 + 1/16; 30 − 2-5/8'],
    ['4', {cc: '24', a: 'sw-90-3000.A', b: 'plain', gap: '1/8'}, 21.25, '2-5/8 + 1/8 = 2-3/4; one socket, one gap'],
    ['1', {cc: '12', a: 'sw-tee-6000.A', b: 'plain', gap: '0'}, 10.9375, '1-1/16, no gap; 12 − 1-1/16'],
    ['2', {cc: '30', a: 'own', 'ta@2': '1-1/2', b: 'plain'}, 28.4375, 'typed centre to socket bottom still gets the gap: 30 − 1-1/2 − 1/16'],
  ];
  for (const [size, t, want, how] of cases) test(`${size}": ${how}`, () => expect(done('cut-sw', t, size).main.v).toBeCloseTo(want, 9));
  test('a cleared gap is asked for, not taken as zero', () => expect(waits(run('cut-sw', {cc: '30', a: 'sw-90-3000.A', b: 'plain', gap: ''}))).toMatch(/gap/));
});

describe('cut length, butt weld: centre to weld face + root gap at each end', () => {
  const cases: [string, Text, number, string][] = [
    ['2', {cc: '48', a: 'bw-90lr.A', b: 'bw-90lr.A', gap: '1/8'}, 41.75, '48 − 3 − 3 − 1/8 − 1/8'],
    ['6', {cc: '60', a: 'bw-90lr.A', b: 'bw-45.B', gap: '3/32'}, 47.0625, '60 − 9 − 3-3/4 − 3/16'],
    ['8', {cc: '36', a: 'bw-tee.M', b: 'bw-90sr.A', gap: '0'}, 21, '36 − 7 − 8'],
    ['4', {cc: '36', a: 'fl-wn-150.Y', b: 'bw-90lr.A', gap: '1/8'}, 26.75, 'weld neck Y 3 and elbow 6: 36 − 9 − 1/4'],
    ['4', {cc: '36', a: 'plain', b: 'plain'}, 36, 'two plain ends need no gap'],
  ];
  for (const [size, t, want, how] of cases) test(`${size}": ${how}`, () => expect(done('cut-bw', t, size).main.v).toBeCloseTo(want, 9));
  test('the root gap has no default', () => expect(waits(run('cut-bw', {cc: '48', a: 'bw-90lr.A', b: 'plain'}))).toMatch(/gap/));
  test('a negative root gap would cut the pipe long, so it is refused', () => expect(refused(run('cut-bw', {cc: '48', a: 'bw-90lr.A', b: 'plain', gap: '-1/8'}))).toMatch(/negative/));
  test('a flange says where to measure from', () => expect(done('cut-bw', cases[3][1], '4').note).toMatch(/gasket face/));
});

test('every fitting offered, every size: the table figure is taken off once, with make-up or gap', () => {
  let n = 0; const npt = SETS.threads.tables[0].rows;
  for (const size of SIZES) for (const [joint, id] of [['thd', 'cut-thd'], ['sw', 'cut-sw'], ['bw', 'cut-bw']] as const) for (const e of endChoices(joint, size)) {
    const dim = e.fitting.rows[e.row][e.port]!, off = joint === 'thd' ? dim - npt[size].EN! : dim + .125; expect(dim, e.id).toBeGreaterThan(0);
    expect(done(id, {cc: '200', a: e.id, b: 'plain', gap: '1/8'}, size).main.v, `${size} ${e.id}`).toBeCloseTo(200 - off, 9); n++;
  }
  expect(n).toBeGreaterThan(200);
});

describe('tees: straight and reducing are never mixed up', () => {
  test('outlet of an 8 x 4 reducing tee on 4" pipe: 6.12 + 1/8 off 120', () => { const d = done('cut-bw', {cc: '120', a: 'bw-redtee.M.8x4', b: 'plain', gap: '1/8'}, '4'); expect(d.main.v).toBeCloseTo(113.755, 9); expect(d.warnings!.join()).toMatch(/Reducing tee 8" × 4", outlet: Measure/); });
  test('run of the same tee on 8" pipe: 7 + 1/8 off 120', () => expect(done('cut-bw', {cc: '120', a: 'bw-redtee.C.8x4', b: 'plain', gap: '1/8'}, '8').main.v).toBeCloseTo(112.875, 9));
  test('the run is not offered on outlet pipe, nor the outlet on run pipe', () => { const ids = (s: string) => endChoices('bw', s).map(e => e.id); expect(ids('4')).toContain('bw-redtee.M.8x4'); expect(ids('4')).not.toContain('bw-redtee.C.8x4'); expect(ids('8')).toContain('bw-redtee.C.8x4'); expect(ids('8')).not.toContain('bw-redtee.M.8x4'); });
  test('a reducing tee left over from another size is refused by name', () => expect(refused(run('cut-bw', {cc: '120', a: 'bw-redtee.M.8x4', b: 'plain', gap: '1/8'}, '3'))).toMatch(/Reducing tee 8" × 4", outlet.*3"/));
  test('every straight tee is called straight and warns about reducing tees', () => { let n = 0; for (const [j, id] of [['thd', 'cut-thd'], ['sw', 'cut-sw'], ['bw', 'cut-bw']] as const) for (const e of endChoices(j, '1').filter(e => e.fitting.drawing.endsWith('-tee'))) { n++; expect(e.label).toMatch(/^Straight tee/); expect(done(id, {cc: '60', a: e.id, b: 'plain', gap: '0'}, '1').warnings!.join()).toMatch(/straight tee.*reducing tee/i); } expect(n).toBeGreaterThan(5); });
});

describe('sizes where makers disagree warn beside the answer', () => {
  test('3/4" long radius 90 warns, 1" does not', () => { const t = {cc: '60', a: 'bw-90lr.A', b: 'plain', gap: '0'}; expect(done('cut-bw', t, '3/4').warnings!.join()).toMatch(/1-1\/8/); expect(done('cut-bw', t, '1').warnings).toEqual([]); });
  test('so does an odd elbow cut from it', () => expect(done('odd', {ang: '30'}, '3/4').warnings!.join()).toMatch(/1-1\/8/));
});

describe('missing or stale information is refused, never guessed', () => {
  test('nothing picked at an end is asked for', () => { expect(waits(run('cut-thd', {}))).toMatch(/centre to centre/); expect(waits(run('cut-thd', {cc: '20'}))).toMatch(/end A/); expect(waits(run('cut-thd', {cc: '20', a: 'plain'}))).toMatch(/end B/); });
  // Class 300 malleable 90 has a figure at 2 in but is blank at 4 in: version 1 quietly changed this to a plain end.
  test('a threaded fitting picked at 2" is refused at 4" where the table is blank', () => { const t = {cc: '40', a: 'thd-90-m300.A', b: 'plain'}; blank('thd-90-m300', '4', 'A'); expect('main' in run('cut-thd', t, '2')).toBe(true); expect(refused(run('cut-thd', t, '4'))).toMatch(/90° elbow, malleable, Class 300.*4"/); });
  test('Class 6000 socket weld stops at 2"', () => { blank('sw-90-6000', '3', 'A'); expect(refused(run('cut-sw', {cc: '40', a: 'plain', b: 'sw-90-6000.A'}, '3'))).toMatch(/end B.*3"/); });
test('malleable Class 300 tee is blank at 3/4" because the makers disagree', () => { blank('thd-tee-m300', '3/4', 'A'); expect(refused(run('cut-thd', {cc: '40', a: 'plain', b: 'thd-tee-m300.A'}, '3/4'))).toMatch(/end B.*3\/4"/); });
  test('butt weld 45 at 14", 8.75 to the weld face: 90 − 8-3/4 − 1/8', () => expect(done('cut-bw', {cc: '90', a: 'bw-45.B', b: 'plain', gap: '1/8'}, '14').main.v).toBeCloseTo(81.125, 9));
  test('short radius 90 does not exist at 3/4"', () => { blank('bw-90sr', '3/4', 'A'); expect(refused(run('cut-bw', {cc: '90', a: 'bw-90sr.A', b: 'plain', gap: '1/8'}, '3/4'))).toMatch(/3\/4"/); });
  test('no threaded or socket fittings at 24": only plain or typed ends are offered', () => { for (const j of ['thd', 'sw'] as const) expect(endChoices(j, '24')).toEqual([]); });
  test('a fitting from another joint type is refused', () => expect(refused(run('cut-thd', {cc: '40', a: 'bw-90lr.A', b: 'plain'}))).toMatch(/Pick/));
  test('a takeoff typed at one size is not used at another', () => { const t = {cc: '40', a: 'own', 'ta@2': '3', b: 'plain'}; expect(done('cut-thd', t, '2').main.v).toBe(37); expect(waits(run('cut-thd', t, '3'))).toMatch(/3" pipe/); });
  test('the screen is told when a stored choice is not available', () => { const f = calcById('cut-thd')!.fields({a: 'thd-90-m300.A'}, '4').find(x => x.k === 'a')!; expect(f.hint).toMatch(/Not available at 4"/); expect(f.kind === 'opt' && f.options.some(o => o[0] === 'thd-90-m300.A')).toBe(false); });
  test('text that cannot be read is refused', () => { expect(refused(run('cut-thd', {cc: '3 4', a: 'plain', b: 'plain'}))).toMatch(/Could not read/); expect(refused(run('odd', {ang: '4..5'}))).toMatch(/Could not read/); });
  test('fittings longer than the space', () => expect(refused(run('cut-bw', {cc: '5', a: 'bw-90lr.A', b: 'bw-90lr.A', gap: '0'}))).toMatch(/will not fit/));
  test('a blank dimension gives no takeoff, whether the cell is null or the row is missing', () => { const t = FITTINGS.find(f => f.id === 'bw-45')!; expect(takeoffs(t, '2')).toHaveLength(1); expect(takeoffs({...t, rows: {'2': {B: null}}}, '2')).toEqual([]); expect(takeoffs({...t, rows: {}}, '2')).toEqual([]); });
  test('every calculator with nothing typed gives no number', () => { for (const c of CALCS.filter(c => c.id !== 'support')) for (const s of ['1/8', '2', '24']) expect(Object.keys(c.run({}, s)), c.id).toEqual(['wait']); });
});

describe('offsets, elbow, slope', () => {
  test('45s, 10 in set: 10 × 1.41421', () => { const d = done('offset', {set: '10'}); expect(d.main.v).toBeCloseTo(14.1421, 4); expect(row(d, 'Run')).toBeCloseTo(10, 9); });
  test('30s, 6 in set: 6 ÷ 0.5 = 12; run 6 × 1.73205', () => { const d = done('offset', {ang: '30', set: '6'}); expect(d.main.v).toBeCloseTo(12, 9); expect(row(d, 'Run')).toBeCloseTo(10.3923, 4); });
  test('set 3, run 4: 3-4-5 triangle, 36.87°, picked angle is not used', () => { const d = done('offset', {ang: '45', set: '3', run: '4'}); expect(d.main.v).toBe(5); expect(row(d, 'Angle')).toBeCloseTo(36.8699, 4); expect(d.note).toMatch(/not used/); });
  test('three lengths, or no angle, give no answer', () => { expect(refused(run('offset', {set: '3', run: '4', travel: '5'}))).toMatch(/only two/); expect(waits(run('offset', {ang: 'other', set: '3'}))).toMatch(/angle/); });
  test('rolling: rise 16, roll 12: 20 true, 28.284 travel, 53.13° from level', () => { const d = done('rolling', {rise: '16', roll: '12'}); expect(row(d, 'True offset')).toBe(20); expect(d.main.v).toBeCloseTo(28.2843, 4); expect(row(d, 'Roll angle')).toBeCloseTo(53.1301, 4); });
  test('rolling at 60: rise 3, roll 4: 5 ÷ 0.866025', () => expect(done('rolling', {rise: '3', roll: '4', ang: 'other', oa: '60'}).main.v).toBeCloseTo(5.7735, 4));
  test('45° from a 2" long radius: 3 × tan 22.5°; heel (3 + 1.1875) × 0.785398', () => { const d = done('odd', {ang: '45'}); expect(d.main.v).toBeCloseTo(1.24264, 5); expect(row(d, 'Mark on the outside (heel)')).toBeCloseTo(3.28885, 5); expect(row(d, 'Mark on the inside (throat)')).toBeCloseTo(1.42353, 4); });
  test('45° from a 6" short radius: 6 × 0.4142136', () => expect(done('odd', {ang: '45', rad: 'sr'}, '6').main.v).toBeCloseTo(2.48528, 5));
  test('no elbow listed at 1/4", or short radius at 1/2"', () => { blank('bw-90lr', '1/4', 'A'); blank('bw-90sr', '1/2', 'A'); expect(refused(run('odd', {ang: '45'}, '1/4'))).toMatch(/1\/4"/); expect(refused(run('odd', {ang: '45', rad: 'sr'}, '1/2'))).toMatch(/1\/2"/); });
  test('a typed radius belongs to one size', () => { const t = {ang: '90', rad: 'own', 'own@2': '3'}; expect(done('odd', t).main.v).toBe(3); expect(waits(run('odd', t, '3'))).toMatch(/3"/); });
  test('slope: 1/8 per ft over 40 ft = 5 in; 2 % of 50 ft = 12 in; 10 in over 40 ft = 1/4 per ft', () => { expect(done('slope', {run: "40'", ipf: '1/8'}).main.v).toBe(5); expect(done('slope', {run: "50'", by: 'pct', pct: '2'}).main.v).toBeCloseTo(12, 9); expect(row(done('slope', {run: "40'", by: 'tot', tot: '10'}), 'Drop per foot')).toBeCloseTo(.25, 9); });
  test('slope value typed another way is not reused', () => expect(waits(run('slope', {run: "40'", by: 'deg', ipf: '1/8'}))).toMatch(/degrees/));
});

describe('expansion', () => {
  test('100 ft, 70 to -40 °F: table −0.802 less 0', () => { const d = done('expansion', {run: "100'", t1: '70 F', t2: '-40 F'}); expect(d.main.v).toBeCloseTo(.802, 9); expect(d.main.label).toMatch(/shorter/); });
  test('250 ft, 70 to 50 °F: halfway between −0.214 and −0.066 is −0.140; × 2.5', () => expect(done('expansion', {run: "250'", t1: '70 F', t2: '50 F'}).main.v).toBeCloseTo(.35, 9));
  test('typed in °C: 0 to -20 °C is 32 to -4 °F: −0.284 to −0.543 = 0.259 per 100 ft', () => expect(done('expansion', {run: "100'", t1: '0 C', t2: '-20 C'}).main.v).toBeCloseTo(.259, 9));
  test('outside the table is refused, and a temperature with no unit is not used', () => { expect(refused(run('expansion', {run: "100'", t1: '70 F', t2: '-61 F'}))).toMatch(/-60 to 300/); expect(waits(run('expansion', {run: "100'", t1: '70', t2: '-40 F'}))).toMatch(/installed/); });
});

describe('support spacing', () => {
  const groups = (size: string) => { const r = run('support', {}, size); if (!('groups' in r)) throw new Error(JSON.stringify(r)); return r; };
  const list = (size: string) => groups(size).groups.map(x => [x.table.id, x.row.S]), from = (size: string) => { const r = groups(size); return [r.tightest, r.from.map(x => x.table.id)]; };
  test('6": each document has its own number and its own note', () => { const g = groups('6').groups; expect(list('6')).toEqual([['iiar2-2014', 17], ['b311-water', 17], ['b311-gas', 21]]);
    expect(g[0].table.note).toMatch(/2014 edition/); expect(g[1].table.note).toMatch(/Pipe full of water/); expect(g[2].table.note).toMatch(/Dry gas only/); expect(g.map(x => x.block)).toEqual(['table-supports-iiar2-2014.values', 'table-supports-b311-water.values', 'table-supports-b311-gas.values']); });
  test('10": Anvil 19 ft liquid is tightest, not the 22, 24 or 26 ft', () => { expect(list('10')).toEqual([['anvil-b311-water', 19], ['trade-water', 22], ['anvil-b311-gas', 24], ['trade-gas', 26]]); expect(from('10')).toEqual([19, ['anvil-b311-water']]); });
  test('1-1/2": Anvil 7 ft liquid beats IIAR 9 ft', () => expect(from('1-1/2')).toEqual([7, ['anvil-b311-water']]));
  test('2-1/2": three documents share the tightest span and all are named', () => expect(from('2-1/2')).toEqual([11, ['iiar2', 'trade-water', 'anvil-b311-water']]));
  test('3-1/2" now has 13 ft liquid and 15 ft gas', () => { expect(list('3-1/2')).toEqual([['anvil-b311-water', 13], ['anvil-b311-gas', 15]]); expect(from('3-1/2')).toEqual([13, ['anvil-b311-water']]); });
  test('a blank span is left out: 5" gas', () => { expect(SETS.supports.tables.find(t => t.id === 'anvil-b311-gas')!.rows['5'].S).toBeNull(); expect(list('5')).toEqual([['iiar2-2014', 16], ['anvil-b311-water', 16]]); });
  test('never the longest, at any size', () => { for (const s of SIZES) { const r = groups(s); for (const g of r.groups) expect(r.tightest).toBeLessThanOrEqual(g.row.S!); } });
  test('the ASHRAE warning appears once a span is over 8 ft', () => { expect(groups('1/2').overAshrae).toBe(false); expect(groups('1').overAshrae).toBe(true); });
  test('ASHRAE leads only when every table is longer than 8 ft', () => { expect([groups('1').tightest, groups('1').ashraeLeads]).toEqual([7, false]); expect([groups('8').tightest, groups('8').ashraeLeads]).toEqual([19, true]); });
  test('18" rod size is blank in the 2014 copy', () => expect(groups('18').groups.find(g => g.table.id === 'iiar2-2014')!.row.ROD).toBeNull());
});

describe('a reading keeps the unit it was typed in', () => {
  test('25 psig stays 25 psig when the screen changes to kPa', () => { const r = readReading(packReading('25', 'psig'), 'press')!; expect(r.base).toBe(25); expect(readingIn(r, 'kPa')).toBe('172.4'); expect(readingIn(r, 'psig')).toBe('25'); });
  test('100 kPa is 14.504 psig', () => expect(readReading('100 kPa', 'press')!.base).toBeCloseTo(14.5038, 4));
  test('-5 °C is 23 °F', () => expect(readReading('-5 C', 'temp')!.base).toBeCloseTo(23, 9));
  test('no unit, the wrong kind, or half a number is not a reading', () => { for (const s of ['25', '25 F', '- psig', '', undefined]) expect(readReading(s, 'press')).toBeNull(); expect(packReading('', 'psig')).toBe(''); });
});
