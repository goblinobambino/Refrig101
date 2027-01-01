import {describe, expect, it} from 'vitest';
import type {Iso, Prim, Scene, Sketch, TitleBlock, V3} from '../src/domain/iso/types';
import {AXES, depth, DIAGONALS, hit, snap, STEP, toScreen, type Plane} from '../src/domain/iso/project';
import {boxesTouch, lineTouches, Placer, readAngle, renderIso, renderSketch, textBox, textWidth} from '../src/domain/iso/render';
import {renderOrtho} from '../src/domain/iso/ortho';
import {fileName, FOOTER, sheets, toPdf, toSvg, winAnsi, withDpi} from '../src/domain/iso/output';
import {work} from '../src/domain/iso/engine';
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

/** Words must be clear of steel and of each other. A label's own pointer may touch its circle, nothing else. */
function clashes(s: Scene): string[] {
  const ts = texts(s).filter(t => t.s !== 'S'), out: string[] = [];
  ts.forEach((a, i) => { const A = textBox(a); ts.slice(i + 1).forEach(b => { if (boxesTouch(A, textBox(b))) out.push(`"${a.s}" on "${b.s}"`); });
    for (const p of s.prims) {
      if (p.t === 'line' && p.ink === 'pipe' && lineTouches(A, p.a, p.b, p.w / 2)) out.push(`"${a.s}" on pipe`);
      if (p.t === 'circle' && p.ink !== 'dim' && p.r > 2 && lineTouches(A, p.c, p.c, p.r)) out.push(`"${a.s}" on a symbol`);
      if (p.t === 'poly' && p.ink === 'pipe') for (let j = 1; j < p.pts.length; j++) if (lineTouches(A, p.pts[j - 1], p.pts[j], 1)) { out.push(`"${a.s}" on a symbol`); break; }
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
