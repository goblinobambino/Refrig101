import {test} from 'vitest';
import assert from 'node:assert/strict';
import * as C from '../src/domain/calc.js';
import examples, { checkExample } from '../src/domain/examples.js';
import r717 from '../src/data/tables/r717.js';

for (const e of examples) {
  test(`${e.calc}: ${e.name}`, () => {
    const { pass, actual } = checkExample(e);
    assert.ok(pass, `expected ${JSON.stringify(e.expected)} ± ${JSON.stringify(e.tolerance)}, got ${JSON.stringify(actual)}`);
  });
}

test('every example is complete and every calculator has at least two', () => {
  for (const e of examples) assert.ok(e.name && e.basis && e.inputs !== undefined && e.expected !== undefined && e.tolerance !== undefined);
  for (const c of ['simpleOffset', 'rollingOffset', 'oddElbow', 'takeoffThreaded', 'takeoffSocket', 'takeoffButt', 'cutLength', 'slope', 'expansion',
    'atmPsia', 'satTemp', 'satPress', 'superheat', 'subcooling', 'pipeWeight', 'pipeVolume', 'parseLen', 'fmtFrac', 'fmtFtIn'])
    assert.ok(examples.filter((e) => e.calc === c && !(e.expected && e.expected.error)).length >= (c.startsWith('takeoff') ? 1 : 2), c);
});

test('checkExample fails a wrong answer', () => {
  assert.equal(checkExample({ run: () => 5, expected: 6, tolerance: 0.5 }).pass, false);
  assert.equal(checkExample({ run: () => ({ a: 1 }), expected: { a: 1, b: 2 }, tolerance: 1 }).pass, false);
  assert.equal(checkExample({ run: () => 5, expected: { error: true }, tolerance: 0 }).pass, false);
  assert.equal(checkExample({ run: () => { throw new Error('x'); }, expected: { error: true }, tolerance: 0 }).pass, false);
});

test('parseLen reads the ways a fitter types it', () => {
  const cases = { '12': 12, '12.5': 12.5, '.5': 0.5, '3/8': 0.375, '1-3/8': 1.375, '1 3/8"': 1.375, '3\'': 36, '3\'4': 40, '3\'-4 1/2"': 40.5,
    '3’ 4½”': 40.5, '3½': 3.5, '3 ft 4 in': 40, '3ft4in': 40, '12 in': 12, '3.5\'': 42, '3\' 3/8': 36.375, '254 mm': 10, '2.54cm': 1, '1m': 39.3700787,
    "3'4''": 40, '1–3/8': 1.375, '0': 0, '-1/4': -0.25, ' 7 ': 7, "0'-4 1/2\"": 4.5 };
  for (const [s, v] of Object.entries(cases)) {
    const got = C.parseLen(s);
    assert.ok(got !== null && Math.abs(got - v) < 1e-6, `${s} -> ${got}, want ${v}`);
  }
  for (const s of ['', ' ', '-', 'abc', '1/0', '3 4', '1-3', '1.5 3/8', '3/8/2', '3 4 1/2', '1e3', '1,5', "3'4'", '12 inmm', '4"3', "'", '"', '12 kg', NaN, Infinity, null, undefined, {}])
    assert.equal(C.parseLen(s), null, String(s));
});

test('parseLen refuses what a double tap makes, and never guesses', () => {
  for (const s of ["1/23' 6", '1/21/2', "3''6", "1/2 3'", '3/4/8', "3'6 1/2 1/2", "3''", "3'' 6", "1/2'", "3 1/2' 4", '½\' 4', '11/2', '33/4', '4/4', '1/22', '1/3', '1/02', '1/164', '1/88', '1 1/22', '1 11/2', '1//2', '1--1/2', "3'--6", "3'66", "3'12", "3'6'", '6""', "3'6\"\"", "3'\"6", '3..5', '1..5', '12 inin', '12 mmmm', '3 ft ft 4', '--4', '1/2 1/2', "3'4'''", '1-1/2-', '1/2/'])
    assert.equal(C.parseLen(s), null, s);
  for (const [s, v] of [['63/64', 63 / 64], ['31/32', 31 / 32], ["3'11 15/16", 47.9375], ["3.5'", 42], ["12'-0\"", 144], ["3' 4''", 40], ["3'4 1/2''", 40.5], ['11 1/2', 11.5], ['12.', 12]] as [string, number][]) assert.equal(C.parseLen(s), v, s);
});

test('print then read gives the same length, every 1/16 from 0 to 10 ft', () => {
  for (let i = 0; i <= 1920; i++) {
    assert.equal(C.parseLen(C.fmtFrac(i / 16)), i / 16);
    assert.equal(C.parseLen(C.fmtFtIn(i / 16)), i / 16);
  }
});

test('formatting edges', () => {
  assert.equal(C.fmtFrac(0), '0"');
  assert.equal(C.fmtFrac(-0.001), '0"');
  assert.equal(C.fmtFrac(-1.375), '-1-3/8"');
  assert.equal(C.fmtFrac(0.97), '1"');
  assert.equal(C.fmtFrac(1.03125), '1-1/16"');          // exactly halfway rounds up
  assert.equal(C.fmtFrac(1.03125, 32), '1-1/32"');
  assert.equal(C.fmtFtIn(11.99), '1\'-0"');
  assert.equal(C.fmtFtIn(12.25), '1\'-0 1/4"');
  for (const v of [null, undefined, NaN, Infinity]) assert.equal(C.fmtFrac(v), '—');
});

test('simple offset agrees with itself whichever two are given', () => {
  for (const angle of [11.25, 22.5, 30, 45, 60, 72]) {
    const a = C.simpleOffset({ set: 13.7, angle });
    for (const [p, q] of [['set', 'run'], ['set', 'travel'], ['run', 'travel'], ['run', 'angle'], ['travel', 'angle']]) {
      const b = C.simpleOffset({ [p]: a[p], [q]: a[q] });
      for (const k of ['set', 'run', 'travel', 'angle']) assert.ok(Math.abs(a[k] - b[k]) < 1e-8, `${angle} ${p}+${q} ${k}`);
    }
  }
  assert.equal(C.simpleOffset({ set: 10, angle: 90 }).run, 0);
  assert.ok(C.simpleOffset({ run: 10, angle: 90 }).error);
  assert.ok(C.simpleOffset({ set: 10 }).error);
  assert.ok(C.simpleOffset({ set: 3, run: 4, travel: 5 }).error);
});

test('rolling offset works from the run too', () => {
  const r = C.rollingOffset({ rise: 3, roll: 4, run: 5 });
  assert.ok(Math.abs(r.angle - 45) < 1e-9);
  assert.ok(C.rollingOffset({ rise: 0, roll: 4, angle: 45 }).trueOffset === 4);
});

test('ammonia table: every row comes back, both ways, and between rows stays between rows', () => {
  const t = r717.sat;
  for (let i = 0; i < t.length; i++) {
    assert.ok(Math.abs(C.satTemp(t[i].psia, t) - t[i].tF) < 1e-6);
    assert.ok(Math.abs(C.satPress(t[i].tF, t) / t[i].psia - 1) < 1e-9);
    if (i) {
      const mid = C.satPress((t[i].tF + t[i - 1].tF) / 2, t);
      assert.ok(mid > t[i - 1].psia && mid < t[i].psia);
    }
  }
  assert.equal(C.satTemp(50, r717), C.satTemp(50, t));   // whole module or just the array
  assert.ok(C.satTemp(50, null).error && C.satTemp(50, []).error);
});

test('negative superheat and subcooling come with a warning', () => {
  const s = C.superheat({ psig: 25, lineF: 0, elevFt: 3500 }, r717.sat);
  assert.ok(s.superheat < 0 && s.warning);
  const u = C.subcooling({ psig: 170, lineF: 100, elevFt: 3500 }, r717.sat);
  assert.ok(u.subcooling < 0 && u.warning);
  assert.equal(C.superheat({ psig: 25, lineF: 40, elevFt: 3500 }, r717.sat).warning, '');
});

test('no input of any kind gives NaN or Infinity', () => {
  const junk = [undefined, null, '', NaN, Infinity, -Infinity, 0, -1, 1e-300, 1e308, 45, 90, 180, 'abc', '12', {}, { error: 'x' }];
  const clean = (r, what) => {
    if (typeof r === 'number') assert.ok(Number.isFinite(r), what);
    else for (const v of Object.values(r)) if (typeof v === 'number') assert.ok(Number.isFinite(v), what);
  };
  const keys = { simpleOffset: ['set', 'run', 'travel', 'angle'], rollingOffset: ['rise', 'roll', 'angle', 'run'], oddElbow: ['angle', 'radius', 'od'],
    takeoffThreaded: ['centreToEnd', 'engagement'], takeoffSocket: ['centreToBottom', 'gap'], takeoffButt: ['centreToEnd', 'rootGap'],
    cutLength: ['centreToCentre', 'takeoffA', 'takeoffB', 'extra'], slope: ['run', 'inPerFt', 'percent', 'degrees', 'drop'],
    expansion: ['lengthFt', 'inPer100ftFrom', 'inPer100ftTo'], superheat: ['psig', 'lineF', 'elevFt'], subcooling: ['psig', 'lineF', 'elevFt'],
    pipeWeight: ['od', 'wall'], pipeVolume: ['od', 'wall'] };
  for (const [fn, ks] of Object.entries(keys)) {
    clean(C[fn](undefined, r717.sat), fn);
    const walk = (i, input) => {
      if (i === ks.length) return clean(C[fn](input, r717.sat), `${fn} ${JSON.stringify(input)}`);
      for (const j of junk) walk(i + 1, { ...input, [ks[i]]: j });
    };
    if (ks.length <= 4) walk(0, {});
    else for (const a of junk) for (const k of ks.slice(1)) for (const b of junk) clean(C[fn]({ run: a, [k]: b }), fn);
  }
  for (const j of junk) { clean(C.atmPsia(j), 'atm'); clean(C.satTemp(j, r717.sat), 'satTemp'); clean(C.satPress(j, r717.sat), 'satPress');
    for (const k of junk) { clean(C.psigToPsia(j, k), 'psigToPsia'); clean(C.psiaToPsig(j, k), 'psiaToPsig'); } }
});
