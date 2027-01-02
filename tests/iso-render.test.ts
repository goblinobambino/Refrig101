import {describe, expect, it} from 'vitest';
import type {Iso, Prim, Scene, Sketch, TitleBlock, V3} from '../src/domain/iso/types';
import {AXES, depth, DIAGONALS, hit, snap, STEP, toScreen, type Plane} from '../src/domain/iso/project';
import {boxesTouch, lineTouches, NOT_PICKED, NOT_SHOWN, Placer, readAngle, renderIso, renderSketch, textBox, textWidth} from '../src/domain/iso/render';
import {renderOrtho} from '../src/domain/iso/ortho';
import {fileName, FOOTER, makeSheets, sheets, toPdf, toSvg, winAnsi, withDpi} from '../src/domain/iso/output';
import {work} from '../src/domain/iso/engine';
import {moveNode} from '../src/domain/iso/edit';
import {crossSample, lineSample, maker, SAMPLES, scaleSample} from './iso-render-samples';

const texts = (s: Scene) => s.prims.filter((p): p is Extract<Prim, {t: 'text'}> => p.t === 'text'), says = (s: Scene) => texts(s).map(t => t.s);
const t0: TitleBlock = {job: '', drawing: '', line: '', service: '', by: '', date: '', rev: '', notes: ''};

describe('projection', () => {
  it('goes right and down for east, right and up for north, straight up for up', () => {
    const [e, n, u] = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as V3[]).map(toScreen), deg = (p: number[]) => Math.atan2(-p[1], p[0]) * 180 / Math.PI;
    expect(deg(e)).toBeCloseTo(-30); expect(deg(n)).toBeCloseTo(30); expect(deg(u)).toBeCloseTo(90); for (const p of [e, n, u]) expect(Math.hypot(...p)).toBeCloseTo(STEP);
  });
  it('snaps a shaky drag to the right grid point, every direction, from anywhere', () => {
    for (const from of [[0, 0, 0], [3, -2, 5]] as V3[]) for (const plane of [undefined, 'flat', 'north-up', 'east-up'] as (Plane | undefined)[]) for (const d of plane ? DIAGONALS[plane] : AXES) for (const k of [1, 2, 7]) {
      const to = from.map((v, i) => v + d[i] * k) as V3, a = toScreen(from), b = toScreen(to);
      for (const [jx, jy] of [[0, 0], [9, -8], [-9, 9], [8, 8]]) expect(snap(from, b[0] - a[0] + jx, b[1] - a[1] + jy, plane)).toEqual(to);
    }
    expect(snap([1, 2, 3], 5, 5)).toEqual([1, 2, 3]); expect(snap([1, 2, 3], 3, -9, 'flat')).toEqual([1, 2, 3]);
  });
  it('finds points before pipe, the nearer of two, and the one in front', () => {
    const {iso, run} = maker('hit'); run([0, 0, 0], [4, 0, 0]); run([2, -2, 2], [2, 2, 2]);
    const at = (v: V3, dx = 0, dy = 0): [number, number] => { const p = toScreen(v); return [p[0] + dx, p[1] + dy]; };
    expect(hit(iso, at([4, 0, 0], 6, 4), 20)).toMatchObject({kind: 'node', id: 'n2'}); const h = hit(iso, at([1, 0, 0], 2, 3), 12); expect(h).toMatchObject({kind: 'run', id: 'r1'}); expect(h!.t).toBeCloseTo(0.25, 1); expect(hit(iso, [900, 900], 20)).toBeNull();
    const {iso: two, run: r2} = maker('same spot'); r2([-2, 0, 0], [2, 0, 0]); r2([1, -3, 1], [1, 1, 1]); expect(toScreen([1, -1, 1])).toEqual(toScreen([0, 0, 0])); expect(depth([1, -1, 1])).toBeGreaterThan(depth([0, 0, 0]));
    expect(hit(two, toScreen([0, 0, 0]), 10)).toMatchObject({kind: 'run', id: 'r2'});
  });
});
describe('tapping', () => {
  const at = (v: V3, dx = 0, dy = 0): [number, number] => { const p = toScreen(v); return [p[0] + dx, p[1] + dy]; };
  it('picks a short run when the tap is nearer its middle than its ends, and its ends near the ends', () => {
    const {iso, run} = maker('short'); run([0, 0, 0], [1, 0, 0]); run([1, 0, 0], [1, 3, 0]); const reach = 80; // the whole drawing on the screen: a finger covers more than the run
    for (const k of [0.3, 0.5, 0.7]) expect(hit(iso, at([k, 0, 0], 2, 3), reach)).toMatchObject({kind: 'run', id: 'r1'});
    expect(hit(iso, at([0, 0, 0], -2, 1), reach)).toMatchObject({kind: 'node', id: 'n1'}); expect(hit(iso, at([1, 0, 0], 3, 2), reach)).toMatchObject({kind: 'node', id: 'n2'});
  });
  it('finds only points when asked, for moving them', () => { const {iso, run} = maker('m'); run([0, 0, 0], [1, 0, 0]); expect(hit(iso, at([0.4, 0, 0]), 40, 'node')).toMatchObject({kind: 'node', id: 'n1'}); expect(hit(iso, at([9, 0, 0]), 40, 'node')).toBeNull(); });
  it('does not let a run take a tap meant for another point', () => { const {iso, run, node} = maker('o'); run([0, 0, 0], [4, 0, 0]); node([2, 1, 0], {kind: 'open'}); expect(hit(iso, at([2, 1, 0], 1, 1), 60)).toMatchObject({kind: 'node', id: 'n3'}); });
});

/** Words must be clear of steel and of each other. A label's own pointer may touch its circle, nothing else. */
function clashes(s: Scene): string[] {
  const ts = texts(s).filter(t => t.s !== 'S'), out: string[] = [];
  ts.forEach((a, i) => { const A = textBox(a); ts.slice(i + 1).forEach(b => { if (boxesTouch(A, textBox(b))) out.push(`"${a.s}" on "${b.s}"`); });
    for (const p of s.prims) {
      if (p.t === 'line' && p.ink === 'pipe' && lineTouches(A, p.a, p.b, p.w / 2)) out.push(`"${a.s}" on pipe`);
      if (p.t === 'circle' && p.ink !== 'dim' && p.r > 2 && lineTouches(A, p.c, p.c, p.r)) out.push(`"${a.s}" on a symbol`);
      if (p.t === 'poly' && p.ink === 'pipe') for (let j = 1; j < p.pts.length; j++) if (lineTouches(A, p.pts[j - 1], p.pts[j], (p.w ?? 1) / 2)) { out.push(`"${a.s}" on a symbol`); break; }
    } });
  return out;
}
describe('labels', () => {
  for (const [name, make] of Object.entries(SAMPLES)) it(`do not sit on pipe or on each other: ${name}`, () => {
    const iso = make(), w = work(iso); for (const s of [renderIso(iso, w), renderIso(iso, w, {text: 18}), ...(['plan', 'front', 'side'] as const).map(v => renderOrtho(iso, w, v))]) expect(clashes(s)).toEqual([]);
  });
  it('are never upside down', () => { for (let g = 0; g < 360; g += 5) { const a = readAngle([Math.cos(g * Math.PI / 180), Math.sin(g * Math.PI / 180)]); expect(a).toBeGreaterThanOrEqual(-90.1); expect(a).toBeLessThan(90); } for (const f of Object.values(SAMPLES)) for (const t of texts(renderIso(f(), null))) expect(Math.abs(t.angle ?? 0)).toBeLessThan(90.1); });
  it('placer knows free space from steel and words', () => { const p = new Placer(), b = {c: [0, 0] as [number, number], hw: 20, hh: 6, angle: 30}; expect(p.cost(b)).toBe(0); p.addPrims([{t: 'line', a: [-50, 0], b: [50, 0], ink: 'pipe', w: 3}]); expect(p.cost(b)).toBeGreaterThanOrEqual(1000); expect(p.cost({...b, c: [0, 60]})).toBe(0); });
});

describe('isometric', () => {
  it('shows ? for a missing length and never a number', () => {
    const {iso, run} = maker('x'); run([0, 0, 0], [3, 0, 0], '4', 'bw', ''); const s = says(renderIso(iso, work(iso), {hide: ['sizes', 'marks', 'north']})); expect(s).toEqual(['?']);
  });
  it('prints lengths as typed, piece marks, tags, notes and sizes', () => {
    const iso = lineSample(), s = says(renderIso(iso, work(iso))); for (const x of ['12\' 3-5/8"', '9\' 0"', '?', '4"', '3/4"', '1', '13', '4" × 3/4" OUTLET', 'HGV-12', 'To condenser', 'Compressor C-1', 'N', '4" × 3" ECC FOB', 'Insulate after test']) expect(s).toContain(x);
    expect(says(renderIso(iso, null, {hide: ['dims', 'marks', 'sizes', 'tags', 'notes', 'north']}))).toEqual([]);
  });
  it('breaks the pipe behind, not the one in front', () => {
    const iso = crossSample(), lines = (id: string) => renderIso(iso, null).prims.filter(p => p.t === 'line' && p.ink === 'pipe' && p.id === id && p.w > 3).length; expect(lines('r1')).toBe(2); expect(lines('r2')).toBe(1);
  });
  it('turns the north arrow with the drawing', () => { const tip = (north: Iso['north']) => { const l = renderIso({...lineSample(), north}, null).prims.find(p => p.id === 'north' && p.t === 'line') as Extract<Prim, {t: 'line'}>; return Math.round(Math.atan2(l.a[1] - l.b[1], l.b[0] - l.a[0]) * 180 / Math.PI); }; expect([0, 1, 2, 3].map(n => tip(n as Iso['north']))).toEqual([30, -30, -150, 150]); });
  it('points a check valve the way the pipe was drawn, and turns it when the runs are turned', () => {
    const go = (flip: boolean) => { const {iso, run, node} = maker('c'); if (flip) { run([2, 0, 0], [1, 0, 0]); run([1, 0, 0], [0, 0, 0]); } else { run([0, 0, 0], [1, 0, 0]); run([1, 0, 0], [2, 0, 0]); } node([1, 0, 0], {kind: 'valve', valve: 'check', ends: 'bw', length: ''}); const id = iso.nodes.find(n => n.part.kind === 'valve')!.id, head = renderIso(iso, null).prims.filter(p => p.t === 'poly' && p.fill === 'pipe' && p.id === id)[0] as Extract<Prim, {t: 'poly'}>; return head.pts[0][0] - head.pts[1][0]; };
    expect(go(false)).toBeGreaterThan(0); expect(go(true)).toBeLessThan(0);
  });
  it('draws one weld and no mark for fitting to fitting, with the worked out length', () => {
    const iso = scaleSample(), w = work(iso), r = iso.runs.find(x => x.direct)!; expect(w.direct.has(r.id)).toBe(true);
    const mine = renderIso(iso, w).prims.filter(p => p.id === r.id); expect(mine.filter(p => p.t === 'circle')).toHaveLength(1); expect(mine.filter(p => p.t === 'text').map(p => p.t === 'text' && p.s)).toEqual(['1\'-0 1/8"']);
  });
  it('gives one pipe through an outlet one balloon and one cut list row, with no weld on the header', () => {
    const iso = lineSample(), w = work(iso), p = w.pieces.find(x => x.runs)!; expect(p.runs).toEqual(['r5', 'r6']); const s = renderIso(iso, w); expect(says(s).filter(x => x === p.mark)).toHaveLength(1);
    const node = iso.nodes.find(n => n.part.kind === 'outlet')!; expect(s.prims.filter(q => q.id === node.id && q.t === 'circle')).toHaveLength(0);
    const rows = says(sheets(iso, w, {views: [], lists: true}).at(0)!); expect(rows).toContain('2 lengths added'); expect(p.cut).not.toBeNull(); expect(w.pieces.filter(x => x.cut === null).length).toBe(1);
  });
  it('lands dimensions on the middle of a reducer', () => {
    const iso = lineSample(), w = work(iso), n = iso.nodes.find(x => x.part.kind === 'reducer')!, c = toScreen(n.at), from = renderIso(iso, w).prims.filter((p): p is Extract<Prim, {t: 'line'}> => p.t === 'line' && p.ink === 'dim' && Math.hypot(p.a[0] - c[0], p.a[1] - c[1]) < 0.01); expect(from.map(p => p.id).sort()).toEqual(['r11', 'r12']);
  });
  it('highlights without changing the size of the sheet', () => { const iso = lineSample(), w = work(iso), a = renderIso(iso, w), b = renderIso(iso, w, {selected: ['r1', 'n3', 't1'], problems: true, handles: true}); expect(b.box).toEqual(a.box); expect(b.prims.filter(p => p.t !== 'text' && p.ink === 'select').length).toBeGreaterThan(3); expect(b.prims.some(p => p.t !== 'text' && p.ink === 'problem')).toBe(true); });
  it('survives an empty drawing and a single point', () => { const {iso, node} = maker('e'); for (const f of [() => renderIso(iso, work(iso)), () => renderOrtho(iso, work(iso), 'plan')]) expect(Number.isFinite(f().box.w)).toBe(true); node([0, 0, 0]); expect(Number.isFinite(renderIso(iso, work(iso)).box.w)).toBe(true); });
});

describe('eccentric reducers', () => {
  const ecc = (to: V3, flat?: 'top' | 'bottom') => { const {iso, run, node} = maker('e'); iso.gaps.bw = '1/8'; run([0, 0, 0], to, '4', 'bw', '3\' 0'); node(to, {kind: 'reducer', shape: 'ecc', ...(flat ? {flat} : {})}); run(to, to.map(v => v * 2) as V3, '2', 'bw', '2\' 0'); return iso; };
  const body = (s: Scene) => s.prims.filter((p): p is Extract<Prim, {t: 'poly'}> => p.t === 'poly' && p.id === 'n2' && p.fill === 'paper')[0].pts, side = (p: [number, number][], i: number) => Math.hypot(p[i][0] - p[(i + 1) % 4][0], p[i][1] - p[(i + 1) % 4][1]);
  it('never draws a flat side nobody picked, on screen, in the views, in the PDF or in the key', () => {
    const iso = ecc([3, 0, 0]), w = work(iso); for (const s of [renderIso(iso, w), renderOrtho(iso, w, 'plan'), renderOrtho(iso, w, 'front')]) { expect(says(s)).toContain(NOT_PICKED); expect(says(s).join()).not.toMatch(/FOT|FOB/); const p = body(s); expect(side(p, 0)).toBeCloseTo(side(p, 2)); expect(side(p, 1)).toBeCloseTo(side(p, 3)); }
    expect(says(renderOrtho(iso, w, 'side'))).toContain(NOT_PICKED); const sheet = sheets(iso, w)[0], key = sheet.prims.filter(p => p.t === 'text' && !p.id).map(p => p.t === 'text' && p.s).join(' '); expect(key).toContain(NOT_PICKED); expect(says(sheet)).toContain(NOT_PICKED); expect(key).not.toContain('flat side up');
  });
  it('draws the picked side flat, also on a slope, and says so when up or down means nothing', () => {
    for (const flat of ['top', 'bottom'] as const) for (const to of [[3, 0, 0], [0, 3, 0], [0, 3, 3], [3, 0, 3], [3, 3, 3]] as V3[]) { const iso = ecc(to, flat), s = renderIso(iso, null), p = body(s), c = toScreen(to); expect(says(s).join()).toContain(flat === 'top' ? 'FOT' : 'FOB');
      // the two corners on the flat side lie the same way from the pipe as up (or down) does, square to the pipe
      const L = Math.hypot(...to), z = to[2] / L, up = toScreen([-z * to[0] / L, -z * to[1] / L, 1 - z * z]), u = toScreen(to), turn = (q: number[]) => Math.sign(u[0] * q[1] - u[1] * q[0]), off = p.map(q => Math.abs((q[0] - c[0]) * u[1] - (q[1] - c[1]) * u[0]) / Math.hypot(...u)), big = Math.max(...off);
      expect(off.filter(x => x > big - 0.01)).toHaveLength(3); const small = off.findIndex(x => x < big - 0.01); expect(turn([p[small][0] - c[0], p[small][1] - c[1]]) * turn(up), `${to} ${flat}`).toBe(flat === 'top' ? -1 : 1); }
    const up = ecc([0, 0, 3], 'top'), s = sheets(up, work(up), {views: ['iso', 'front']}); for (const p of s) { expect(says(p)).toContain(NOT_SHOWN); expect(says(p).join(' ')).not.toMatch(/FOT|flat side up/); }
  });
  it('shows the weld and the reducer the engine counts where nothing was picked', () => {
    const {iso, run} = maker('a'); run([0, 0, 0], [3, 0, 0]); run([3, 0, 0], [6, 0, 0]); run([6, 0, 0], [9, 0, 0], '2'); const s = renderIso(iso, work(iso)); expect(s.prims.filter(p => p.id === 'n2' && p.t === 'circle')).toHaveLength(1); expect(says(s)).toContain('4" × 2" CONC');
  });
});

/** A line that turns in every direction, with valves and flanges along it. */
function longLine(n: number): Iso {
  const {iso, run, node} = maker('Long'); iso.gaps = {bw: '1/8', sw: '', gasket: '1/16'}; let p: V3 = [0, 0, 0];
  for (let i = 0; i < n; i++) { const d = ([[2, 0, 0], [2, 0, 0], [0, 2, 0], [0, 0, 2], [0, 2, 0], [2, 0, 0], [0, 0, -2], [2, 0, 0]] as V3[])[i % 8], q = p.map((v, j) => v + d[j]) as V3; run(p, q, '4', 'bw', '4\' 3-1/2'); if (i % 8 === 1) node(p, {kind: 'valve', valve: 'globe', ends: 'flanged', cls: '300', length: '14'}, `HV-${i}`); p = q; }
  return iso;
}
describe('long lines', () => {
  const north = (s: Scene) => { const l = s.prims.find(p => p.id === 'north' && p.t === 'line') as Extract<Prim, {t: 'line'}>, h = s.prims.find(p => p.id === 'north' && p.t === 'poly') as Extract<Prim, {t: 'poly'}>; return Math.hypot(h.pts[0][0] - l.a[0], h.pts[0][1] - l.a[1]); };
  it('keeps words, symbols and the north arrow readable on paper at 15, 30 and 60 pieces', async () => {
    for (const n of [15, 30, 60]) { const iso = longLine(n), s = await makeSheets(iso, work(iso), {}, async () => {}), p = s.pages[0], own = texts(p).filter(t => t.id && t.id !== 'north' && t.s !== 'S');
      expect(Math.min(...own.map(t => t.size)), `${n}`).toBeGreaterThanOrEqual(7); expect(north(p)).toBeGreaterThan(18); expect(Math.min(...texts(p).map(t => t.size))).toBeGreaterThanOrEqual(7); expect(clashes({...p, prims: p.prims.filter(q => q.id)})).toEqual([]);
      const dots = p.prims.filter((q): q is Extract<Prim, {t: 'circle'}> => q.t === 'circle' && !!q.id && q.fill === 'pipe' && q.r > 1); expect(Math.min(...dots.map(q => q.r)) * 2).toBeGreaterThan(2.4); expect(s.clear).toBe(true); }
  });
  it('goes to bigger paper by itself and says why, but never against what was asked', async () => {
    const at = async (n: number, page?: 'letter') => { const iso = longLine(n); return makeSheets(iso, work(iso), {page}); };
    expect(await at(10)).toMatchObject({page: 'letter', clear: true, why: 'This is set up for 8-1/2 × 11 paper.'}); const big = await at(100); expect(big.page).toBe('tabloid'); expect(big.pages[0].box).toMatchObject({w: 1224, h: 792}); expect(big.why).toContain('11 × 17'); expect(big.why).toContain('too small to read');
    const held = await at(100, 'letter'); expect(held.page).toBe('letter'); expect(held.clear).toBe(false); expect(held.why).toContain('Use 11 × 17'); const iso = longLine(100); expect(sheets(iso, work(iso))[0]).toEqual(big.pages[0]);
  });
  it('lets go of the screen between steps and is quick at 300 pieces', async () => {
    const iso = longLine(300), w = work(iso); let n = 0, last = performance.now(), worst = 0; const t = last; const s = await makeSheets(iso, w, {views: ['iso', 'plan', 'front', 'side'], lists: true}, async () => { const x = performance.now(); worst = Math.max(worst, x - last); last = x; n++; });
    expect(s.pages.length).toBeGreaterThan(4); expect(n).toBeGreaterThanOrEqual(4); expect(performance.now() - t).toBeLessThan(6000); expect(worst).toBeLessThan(2000); // about 1.5 s and 0.3 s on the machine it was written on
  }, 20000);
  it('moves a point without moving the other labels, without overlaps, and quickly', () => {
    const iso = longLine(100), first = renderIso(iso, work(iso)); expect(clashes(first)).toEqual([]); expect(renderIso(iso, work(iso), {hold: first}).prims).toEqual(first.prims);
    let last = first; const times: number[] = []; for (const z of [1, 2, 3]) { const m = moveNode(iso, 'n51', iso.nodes[50].at.map((v, i) => i === 2 ? v + z : v) as V3).iso, w = work(m), t = performance.now(); last = renderIso(m, w, {hold: last}); times.push(performance.now() - t); expect(clashes(last)).toEqual([]); }
    const where = (s: Scene) => new Map(texts(s).filter(t => t.id === 'r5' || t.id === 'r90').map(t => [t.id + t.s, t.at])); expect(where(last)).toEqual(where(first)); expect(Math.min(...times)).toBeLessThan(50);
  });
});

describe('plan, front and side', () => {
  it('is to scale only when every position is known', () => {
    const iso = scaleSample(), s = renderOrtho(iso, work(iso), 'plan'); expect(s.perInch).toBeGreaterThan(0); expect(says(s)).toContain('Drawn to scale');
    const line = (id: string) => { const ls = s.prims.filter(p => p.t === 'text' && p.id === id); return ls; }; expect(line('r4').length).toBeGreaterThan(0);
    const dim = (id: string) => Math.max(...s.prims.filter((p): p is Extract<Prim, {t: 'line'}> => p.t === 'line' && p.ink === 'dim' && p.id === id).map(p => Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]))); expect(dim('r4') / dim('r1')).toBeCloseTo(5 / 3, 2); expect(dim('r4') / s.perInch!).toBeCloseTo(60, 1);
    iso.runs[2].length = ''; const n = renderOrtho(iso, work(iso), 'plan'); expect(n.perInch).toBeUndefined(); expect(says(n)).toContain('Not to scale');
  });
  it('draws small pipe straight past an eccentric reducer, and keeps its length in every view that shows it', () => {
    const {iso, run, node} = maker('ecc'); iso.gaps.bw = '1/8'; run([0, 0, 0], [3, 0, 0], '4', 'bw', '3\' 0'); node([3, 0, 0], {kind: 'reducer', shape: 'ecc', flat: 'bottom'}); run([3, 0, 0], [6, 0, 0], '2', 'bw', '2\' 0'); const w = work(iso);
    for (const v of ['plan', 'front'] as const) { const s = renderOrtho(iso, w, v); expect(s.perInch).toBeDefined(); expect(says(s)).toContain('2\' 0"'); for (const l of s.prims) if (l.t === 'line' && l.ink === 'pipe' && l.w > 3) expect(l.a[1]).toBeCloseTo(l.b[1], 3); }
  });
  it('shows pipe coming at you with a dot and pipe going away as an open ring', () => {
    const rings = (up: number) => { const {iso, run} = maker('r'); run([0, 0, 0], [3, 0, 0]); run([3, 0, 0], [3, 0, up]); return renderOrtho(iso, null, 'plan').prims.filter(p => p.t === 'circle' && p.c[0] === 3 * STEP && p.c[1] === 0 && p.r > 2); };
    expect(rings(2).length).toBe(2); expect(rings(-2).length).toBe(1);
  });
  it('dashes pipe hidden directly behind other pipe', () => { const {iso, run} = maker('h'); run([0, 0, 2], [4, 0, 2]); run([1, 0, 0], [3, 0, 0]); const dashed = renderOrtho(iso, null, 'plan').prims.filter(p => p.t === 'line' && p.dash); expect(dashed.map(p => p.id)).toEqual(['r2']); });
  it('names each view from north and keeps north at the top of the plan', () => {
    const {iso, run} = maker('n'); run([0, 0, 0], [4, 0, 0]); iso.north = 1; const s = renderOrtho(iso, null, 'plan'), l = s.prims.find(p => p.t === 'line' && p.ink === 'pipe') as Extract<Prim, {t: 'line'}>; expect(l.a[0]).toBeCloseTo(l.b[0]); expect(l.b[1]).toBeLessThan(l.a[1]);
    expect(says(renderOrtho(iso, null, 'front'))).toContain('Looking north'); expect(says(renderOrtho(iso, null, 'side'))).toContain('Looking west');
  });
});

describe('files', () => {
  it('reads back in pdf.js with the title, every mark, cut lengths and the footer', async () => {
    const iso = lineSample(); iso.gaps.gasket = ''; const w = work(iso); iso.title.notes += '\n½" × Ø 45° (test) \\ é'; const pages = sheets(iso, w, {views: ['iso', 'plan', 'front', 'side'], lists: true}), bytes = toPdf(pages, iso.title.drawing);
    const lib = await import('pdfjs-dist/legacy/build/pdf.mjs'), task = lib.getDocument({data: bytes, verbosity: 0}), doc = await task.promise; expect(doc.numPages).toBe(pages.length);
    const all: string[] = []; for (let i = 1; i <= doc.numPages; i++) { const p = await doc.getPage(i); expect(p.view).toEqual([0, 0, 792, 612]); const c = (await p.getTextContent()).items.map(x => 'str' in x ? x.str : ''); all.push(c.join('|')); expect(c).toContain(FOOTER); expect(c).toContain('Discharge to condenser'); expect(c).toContain(`${i} of ${doc.numPages}`); }
    for (const p of w.pieces) expect(all[0].split('|')).toContain(p.mark); expect(all[0]).toContain('½" × Ø 45° (test) \\ é'); expect(all[0]).toContain('Root gap: 1/8"'); expect(all[0]).toContain('Gasket thickness: not entered'); expect(all[0]).toContain('Plant 2 ammonia, “sample”');
    const rest = all.join('|'); expect(rest).toContain('Cut list'); expect(rest).toContain('Material list'); expect(rest).toContain('7\'-11 3/4"'); expect(((await doc.getMetadata()).info as {Title: string}).Title).toBe('Discharge to condenser'); await task.destroy();
  });
  it('keeps everything on the sheet and carries long lists over', () => {
    const {iso, run} = maker('long'); iso.title.job = 'A very long job name that will not fit in its box whatever happens '.repeat(3); iso.title.notes = 'word '.repeat(900); for (let i = 0; i < 60; i++) run([i, 0, 0], [i + 1, 0, 0], '2', 'bw', '2\' 0');
    for (const page of ['letter', 'tabloid'] as const) { const ps = sheets(iso, work(iso), {page, lists: true}); expect(ps.length).toBeGreaterThan(3); for (const p of ps) for (const t of texts(p)) { const b = textBox(t); expect(b.c[0] - b.hw * Math.abs(Math.cos((t.angle ?? 0) * Math.PI / 180))).toBeGreaterThan(20); expect(b.c[0] + b.hw * Math.abs(Math.cos((t.angle ?? 0) * Math.PI / 180))).toBeLessThan(p.box.w - 20); expect(b.c[1]).toBeLessThan(p.box.h - 15); }
      const marks = new Set(ps.slice(1).flatMap(says)); for (let i = 1; i <= 60; i++) expect(marks.has(String(i))).toBe(true); expect(ps.flatMap(says).filter(s => s.startsWith('word')).join(' ').split(' ').length).toBeGreaterThanOrEqual(900); }
  });
  it('says where each kind of length stops, only for kinds on the drawing', () => {
    const {iso, run, node} = maker('k'), at = (i: number): V3 => [i * 2, 0, 0], kinds: [string, () => void][] = [['At a reducer the length goes to the middle of the fitting.', () => node(at(1), {kind: 'reducer', shape: 'conc'})], ['At a union the length goes to the middle of the fitting.', () => node(at(1), {kind: 'union'})], ['At a coupling the length goes to the middle of the fitting.', () => { node(at(1), {kind: 'joint'}); iso.runs.forEach(r => { r.joint = 'sw'; }); }],
      ['At bolted flanges the length goes to the middle of the gasket.', () => node(at(1), {kind: 'flange', cls: '300', pair: true})], ['At a single flange the length goes to the gasket face.', () => node(at(2), {kind: 'flange', cls: '300', pair: false})], ['At a cap the length goes to its outside end.', () => node(at(2), {kind: 'cap'})]];
    run(at(0), at(1)); run(at(1), at(2)); const lines = () => says(sheets(iso, work(iso))[0]).filter(s => s.startsWith('At ')); expect(lines()).toEqual([]);
    for (const [line, set] of kinds) { iso.nodes.forEach(n => { n.part = {kind: 'auto'}; }); iso.runs.forEach(r => { r.joint = 'bw'; }); set(); expect(lines()).toEqual([line]); }
  });
  it('gives millimetres beside the inches in the cut list, and a unit on every gap and valve length', () => {
    const {iso, run, node} = maker('mm'); iso.gaps = {bw: '1/8', sw: '1.5 mm', gasket: '1/16'}; run([0, 0, 0], [3, 0, 0], '4', 'bw', '3\' 2-1/4'); run([3, 0, 0], [6, 0, 0], '4', 'bw', '610 mm'); node([3, 0, 0], {kind: 'valve', valve: 'globe', ends: 'bw', length: '14'});
    const w = work(iso), ps = sheets(iso, w, {lists: true}), s = ps.flatMap(says); for (const x of ['3\' 2-1/4"', '972 mm', '610 mm', '2\'-0"', `${Math.round(w.pieces[0].cut! * 25.4)} mm`, `${Math.round(w.pieces[1].cut! * 25.4)} mm`, 'Root gap: 1/8"', 'Socket gap: 1.5 mm', 'Gasket thickness: 1/16"']) expect(s).toContain(x); expect(s.join(' ')).toContain('14" (356 mm), weld end to weld end');
  });
  it('prints to a standard scale when it can', () => { const iso = scaleSample(), p = sheets(iso, work(iso), {views: ['plan']})[0]; expect(says(p).some(s => /= 1'-0"$/.test(s))).toBe(true); });
  it('encodes what the PDF font has and spells out what it has not', () => { const s = (x: string) => String.fromCharCode(...winAnsi(x)); expect(s('½°×Ø')).toBe('\xbd\xb0\xd7\xd8'); expect(s('3″ 1⅜ – ok')).toBe('3" 1-3/8 \x96 ok'); expect(s('Ł日')).toMatch(/¤$/); });
  it('makes safe SVG and safe names', () => {
    const {iso, run, note} = maker('s'); run([0, 0, 0], [2, 0, 0], '4', 'bw', '<b>&"'); note([0, 3, 0], '</text><script>'); const svg = toSvg(renderIso(iso, null), {title: 'a<b'}); expect(svg).not.toContain('<script'); expect(svg).toContain('var(--ink'); expect(svg).not.toMatch(/NaN|undefined/);
    expect(fileName({...t0, job: 'Plant/2: "north"', drawing: '1-1/2" drain é', rev: 'A'}, 'pdf')).toBe('Plant-2- north - 1-1-2 drain e - rev A.pdf'); expect(fileName(t0, 'png')).toBe('Pipe drawing.png'); expect(fileName({...t0, drawing: '../..'}, 'pdf')).not.toMatch(/\.\.|\//); expect(fileName({...t0, job: 'x'.repeat(400)}, 'pdf').length).toBeLessThan(90);
  });
  it('writes the print size into a PNG', () => { const png = new Uint8Array(60).map((_, i) => i), o = withDpi(png, 300), v = new DataView(o.buffer); expect(o.length).toBe(81); expect(String.fromCharCode(...o.slice(37, 41))).toBe('pHYs'); expect(v.getUint32(41)).toBe(11811); expect([...o.slice(54)]).toEqual([...png.slice(33)]); });
  it('draws a hand-made plan, with ? for an empty dimension', () => {
    const sk: Sketch = {v: 1, kind: 'sketch', view: 'plan', lines: [{id: 'a', pts: [[0, 0], [6, 0], [6, 4]], style: 'pipe'}, {id: 'b', pts: [[0, 2], [5, 2]], style: 'hidden'}], circles: [{id: 'c', at: [6, 4], r: 0.5}], dims: [{id: 'd', a: [0, 0], b: [6, 0], text: '12\' 3'}, {id: 'e', a: [6, 0], b: [6, 4], text: ''}], texts: [{id: 'f', at: [1, 4], text: 'Pump skid'}], title: {...t0, drawing: 'Skid'}};
    const s = renderSketch(sk, {selected: 'f'}); expect(says(s).sort()).toEqual(['12\' 3"', '?', 'Pump skid']); expect(clashes(s)).toEqual([]); expect(says(sheets(sk, null)[0])).toContain('Skid');
  });
  it('measures Helvetica', () => { expect(textWidth('Hi', 1000)).toBe(944); expect(textWidth('4"', 1000, true)).toBe(1030); });
});
