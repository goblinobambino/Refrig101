/**
 * Scenes to files: SVG for the screen, finished sheets with border and title block, PNG, and a vector PDF written by hand.
 * A sheet is itself a Scene measured in points (72 to the inch), so the picture, the print and the PDF are the same list of lines.
 * Nothing here calculates a length. It prints what `engine.ts` worked out, or says why there is none.
 */
import {calc} from '../engine';
import {nameOf, partName, valveLengthLabel} from './engine';
import type {Drawing, Ink, Iso, Item, Node, Part, Prim, Run, Scene, TitleBlock, Worked} from './types';
import {STEP, type Pt} from './project';
import {inchMark, NOT_PICKED, NOT_SHOWN, renderIso, renderSketch, settled, shift, TEXT, textBox, textWidth, type Hide, type RenderOpts, upAndDown} from './render';
import {renderOrtho, type OrthoScene, type OrthoView} from './ortho';

export const FOOTER = 'Check all dimensions and materials against the job spec before cutting';
const n2 = (v: number) => String(+v.toFixed(2)), esc = (s: string) => s.replace(/[\x00-\x08\x0b-\x1f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const FONT = "Helvetica,'Helvetica Neue',Arial,'Liberation Sans',sans-serif";

// ---------- SVG ----------
/** Problem is magenta, because green, amber, red and grey are kept for verification status in this app. */
const SCREEN: Record<Ink | 'paper', string> = {ink: 'var(--ink,#000)', pipe: 'var(--ink,#000)', thin: 'var(--muted,#555)', dim: 'var(--muted,#444)', text: 'var(--ink,#000)', select: 'var(--act,#0a4f86)', problem: 'var(--problem,#d0359b)', grid: 'var(--line,#ccc)', paper: 'var(--paper,#fff)'};
const PRINT: Record<Ink | 'paper', string> = {ink: '#000000', pipe: '#000000', thin: '#555555', dim: '#333333', text: '#000000', select: '#0a4f86', problem: '#b0107a', grid: '#cccccc', paper: '#ffffff'};
/** The drawing without the <svg> round it, for a screen that does its own zooming. Every part that came from the drawing carries data-id. */
export function svgInner(scene: Scene, paper = false): string {
  const C = paper ? PRINT : SCREEN;
  return scene.prims.map(p => {
    const id = p.id ? ` data-id="${esc(p.id)}"` : '', glow = (p.t === 'line' || p.t === 'circle') && (p.ink === 'select' || p.ink === 'problem') && (p.w ?? 0) > 3.9 ? ' stroke-opacity=".45"' : p.t !== 'text' && p.ink === 'grid' ? ' stroke-opacity=".55"' : '';
    const paint = (fill?: Ink | 'paper', ink?: Ink, w?: number) => ` fill="${fill ? C[fill] : 'none'}"${ink ? ` stroke="${C[ink]}" stroke-width="${n2(w ?? 1)}"` : ''}${glow}${id}`;
    if (p.t === 'line') return `<path d="M${n2(p.a[0])} ${n2(p.a[1])}L${n2(p.b[0])} ${n2(p.b[1])}"${paint(undefined, p.ink, p.w)}${p.dash ? ` stroke-dasharray="${p.dash.map(n2).join(' ')}"` : ''}/>`;
    if (p.t === 'circle') return `<circle cx="${n2(p.c[0])}" cy="${n2(p.c[1])}" r="${n2(p.r)}"${paint(p.fill, p.ink, p.w)}/>`;
    if (p.t === 'poly') return `<path d="M${p.pts.map(q => `${n2(q[0])} ${n2(q[1])}`).join('L')}${p.close ? 'Z' : ''}"${paint(p.fill, p.ink, p.w)}/>`;
    return `<text x="${n2(p.at[0])}" y="${n2(p.at[1])}" font-size="${n2(p.size)}"${p.bold ? ' font-weight="700"' : ' font-weight="400"'}${p.anchor && p.anchor !== 'start' ? ` text-anchor="${p.anchor}"` : ''} fill="${C[p.ink]}"${p.angle ? ` transform="rotate(${n2(p.angle)} ${n2(p.at[0])} ${n2(p.at[1])})"` : ''}${p.halo ? ` stroke="${C.paper}" stroke-width="${n2(p.size * 0.24)}" paint-order="stroke"` : ''}${id}>${esc(p.s)}</text>`;
  }).join('');
}
export function toSvg(scene: Scene, o: {title?: string; paper?: boolean} = {}): string {
  const b = scene.box, t = esc(o.title ?? 'Pipe drawing');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${[b.x, b.y, b.w, b.h].map(n2).join(' ')}" width="100%" role="img" aria-label="${t}" font-family="${FONT}" stroke-linejoin="round" stroke-linecap="butt"><title>${t}</title>${o.paper ? `<rect x="${n2(b.x)}" y="${n2(b.y)}" width="${n2(b.w)}" height="${n2(b.h)}" fill="#fff"/>` : ''}${svgInner(scene, o.paper)}</svg>`;
}

// ---------- sheets ----------
export type PageSize = 'letter' | 'tabloid';
export type SheetView = 'iso' | OrthoView;
export type SheetOpts = {/** leave out to let the drawing decide: letter when it can be read on letter, otherwise tabloid */ page?: PageSize; views?: SheetView[]; /** cut list, material list and what is still open */ lists?: boolean};
const PAGES: Record<PageSize, [number, number]> = {letter: [792, 612], tabloid: [1224, 792]};
const MARGIN = 24, CELL = 25;
/** What can be read on paper held at arm's length: words in points, aimed for and at the least, and how big the smallest symbol is against its size on the screen (a valve is then 8 points long) */
const WORDS = 7.5, LEAST = 7, SYMBOL = 0.3;
/** points of paper to one real inch */
const SCALES: [number, string][] = [[72, 'Full size'], [36, '6" = 1\'-0"'], [18, '3" = 1\'-0"'], [9, '1-1/2" = 1\'-0"'], [6, '1" = 1\'-0"'], [4.5, '3/4" = 1\'-0"'], [3, '1/2" = 1\'-0"'], [2.25, '3/8" = 1\'-0"'], [1.5, '1/4" = 1\'-0"'], [1.125, '3/16" = 1\'-0"'], [0.75, '1/8" = 1\'-0"'], [0.5625, '3/32" = 1\'-0"'], [0.375, '1/16" = 1\'-0"'], [0.1875, '1/32" = 1\'-0"'], [0.09375, '1/64" = 1\'-0"']];

type Page = {body: Prim[]; name: string; scale: string};
const txt = (x: number, y: number, s: string, size: number, o: {bold?: boolean; anchor?: 'start' | 'middle' | 'end'; ink?: Ink} = {}): Prim => ({t: 'text', at: [x, y], s, size, ink: o.ink ?? 'text', bold: o.bold, anchor: o.anchor});
const rule = (x0: number, y0: number, x1: number, y1: number, w = 0.6): Prim => ({t: 'line', a: [x0, y0], b: [x1, y1], ink: 'ink', w});
const rect = (x: number, y: number, w: number, h: number, lw: number): Prim => ({t: 'poly', pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], close: true, ink: 'ink', w: lw});
/** Breaks words to a width in points. A word too long for the line is cut, never dropped. */
export function fold(s: string, width: number, size: number, bold = false): string[] {
  const out: string[] = [], fits = (t: string) => textWidth(t, size, bold) <= width;
  for (const para of s.split(/\r?\n/)) { let cur = ''; for (let w of para.split(/\s+/)) { if (cur && fits(cur + ' ' + w)) { cur += ' ' + w; continue; } if (cur) out.push(cur); while (!fits(w) && w.length > 1) { let i = w.length - 1; while (i > 1 && !fits(w.slice(0, i))) i--; out.push(w.slice(0, i)); w = w.slice(i); } cur = w; } out.push(cur); }
  return out;
}
function oneLine(s: string, width: number, size: number, bold: boolean): {s: string; size: number} {
  s = s.replace(/\s+/g, ' ').trim(); while (size > LEAST && textWidth(s, size, bold) > width) size -= 0.5;
  if (textWidth(s, size, bold) > width) { while (s && textWidth(s + '...', size, bold) > width) s = s.slice(0, -1); s += '...'; }
  return {s, size};
}

export type Sheets = {pages: Scene[]; page: PageSize; /** false when some words or symbols are small even on this paper */ clear: boolean; /** one or two sentences for the person, saying which paper this is for and why */ why: string};
const PAPER: Record<PageSize, string> = {letter: '8-1/2 × 11', tabloid: '11 × 17'};
function* decide(d: Drawing, worked: Worked | null, o: SheetOpts): Generator<void, Sheets> {
  if (o.page) { const s = yield* build(d, worked, o, o.page, false); return {...s!, page: o.page, why: `This is set up for ${PAPER[o.page]} paper.${s!.clear ? '' : o.page === 'letter' ? ' Parts of it are too small to read easily. Use 11 × 17 paper.' : SPLIT}`}; }
  const small = yield* build(d, worked, o, 'letter', true); if (small) return {...small, page: 'letter', why: `This is set up for ${PAPER.letter} paper.`};
  const big = yield* build(d, worked, o, 'tabloid', false); return {...big!, page: 'tabloid', why: `This is set up for ${PAPER.tabloid} paper, because the drawing would be too small to read on ${PAPER.letter}. Print it full size.${big!.clear ? '' : SPLIT}`};
}
const SPLIT = ' Parts of it are still small. Zoom in on the screen, or split the line into two drawings.';
/** Finished sheets for printing or sending: one for each view, then the lists. */
export function sheets(d: Drawing, worked: Worked | null, o: SheetOpts = {}): Scene[] { const g = decide(d, worked, o); for (;;) { const r = g.next(); if (r.done) return r.value.pages; } }
/** The same sheets, with the paper they came out for. Lets go of the screen between steps, so that a long drawing does not freeze the phone. */
export async function makeSheets(d: Drawing, worked: Worked | null, o: SheetOpts = {}, pause: () => Promise<unknown> = () => new Promise(r => setTimeout(r))): Promise<Sheets> { const g = decide(d, worked, o); for (;;) { const r = g.next(); if (r.done) return r.value; await pause(); } }

/** With `fussy`, gives up as soon as one view cannot be read at this size of paper. */
function* build(d: Drawing, worked: Worked | null, o: SheetOpts, paper: PageSize, fussy: boolean): Generator<void, {pages: Scene[]; clear: boolean} | null> {
  const [W, Ht] = PAGES[paper], x0 = MARGIN, x1 = W - MARGIN, top = MARGIN, bottom = Ht - 32, strip = bottom - 2 * CELL, pages: Page[] = [], width = x1 - x0;
  const notes = notesFor(d), NS = 8, colN = width * 0.4, folded = notes.flatMap(s => fold(s, colN - 16, NS));
  // ---- drawing sheets
  const views: SheetView[] = d.kind === 'sketch' ? ['iso'] : o.views ?? ['iso'];
  let overflow = false, clear = true;
  for (const [i, v] of views.entries()) {
    const body: Prim[] = [], key = d.kind === 'iso' ? legend(d, v !== 'iso', width - colN - 12) : null;
    const room = Math.floor((0.3 * Ht) / 10), lines = i ? [] : folded.slice(0, room); if (!i && folded.length > room) { overflow = true; lines[room - 1] = 'More on the notes sheet.'; }
    const low = lines.length || key?.h ? Math.max(lines.length ? lines.length * 10 + 20 : 0, key?.h ?? 0) : 0, y = strip - low;
    if (low) { body.push(rule(x0, y, x1, y)); if (lines.length) { body.push(txt(x0 + 8, y + 12, 'NOTES', 7, {bold: true})); lines.forEach((s, j) => body.push(txt(x0 + 8, y + 23 + j * 10, s, NS))); } if (key) body.push(...key.prims.map(p => shift(p, [x0 + colN + 6, y + 2]))); }
    const area = {w: width - 16, h: y - top - 16};
    const make = (text: number, hide?: Hide[], more: RenderOpts = {}): OrthoScene => d.kind === 'sketch' ? renderSketch(d, {text}) : v === 'iso' ? renderIso(d, worked, {text, hide, ...more}) : renderOrtho(d, worked, v, {text, hide, ...more});
    const fit = (s: OrthoScene) => { const k = Math.min(area.w / s.box.w, area.h / s.box.h, 1.15), best = s.perInch && SCALES.find(([pt]) => pt / s.perInch! <= k); return best ? {k: best[0] / s.perInch!, name: best[1]} : {k, name: 'Not to scale'}; };
    // A long line shrinks a lot on a small sheet. Words and symbols are drawn bigger to make up for it, so they still read on paper. The first guess comes from the bare pipe, which is quick to draw.
    const few = d.kind === 'iso' ? Math.max(1, Math.round(d.runs.length * 0.05)) : 0, full = (s: OrthoScene) => (s.tight ?? 0) > few, asked = {patience: few};
    let text = Math.max(TEXT, WORDS * 1.12 / fit(make(TEXT, ['dims', 'marks', 'sizes', 'tags', 'notes', 'north'])).k), s = make(text, undefined, asked), f = fit(s);
    for (let j = 0; j < 4 && !full(s) && (text * f.k < WORDS - 0.05 || text > TEXT && text * f.k > WORDS * 1.3); j++) { yield; const next = Math.max(TEXT, WORDS / f.k * 1.04), t = make(next, undefined, asked), g = fit(t); if (next > text && next * g.k < text * f.k + 0.1) break; text = next; s = t; f = g; }
    if (full(s) || fussy && (s.tight || (s.far ?? 0) > few * 2) || text * f.k < LEAST || (s.least ?? 1) * f.k < SYMBOL) { if (fussy) return null; clear = false; }
    // More words than the paper has room for. Words on top of each other could be misread however far you zoom in, so they are made smaller until each one stands clear, and `why` says so.
    while (full(s) || s.tight && text * f.k > 6) { yield; text *= 0.85; const last = text * f.k < 3; s = make(text, undefined, {...(last ? {} : asked), arrow: WORDS / f.k}); f = fit(s); if (last) break; }
    if (text * f.k < LEAST) clear = false;
    const by: Pt = [x0 + 8 + (area.w - s.box.w * f.k) / 2 - s.box.x * f.k, top + 8 + (area.h - s.box.h * f.k) / 2 - s.box.y * f.k];
    body.push(...s.prims.map(p => shift(p, by, f.k)));
    pages.push({body, scale: f.name, name: v === 'iso' ? (d.kind === 'sketch' ? {plan: 'Plan', front: 'Front view', side: 'Side view', detail: 'Detail'}[d.view] : 'Isometric') : {plan: 'Plan', front: 'Front view', side: 'Side view'}[v]});
    yield;
  }
  // ---- lists
  const flow = (() => {
    let y = Infinity, page: Page | null = null; const end = strip - 6;
    const fresh = (name: string) => { page = {body: [], name, scale: '—'}; pages.push(page); y = top + 8; };
    const head = (t: string, cont: boolean, need: number, name: string) => { if (!page || y + need > end) fresh(name); page!.body.push(txt(x0 + 10, y + 12, t + (cont ? ', continued' : ''), 12, {bold: true})); y += 20; };
    return {
      table(title: string, cols: {h: string; w: number; right?: boolean; bold?: boolean; tick?: boolean}[], rows: string[][], intro = '') {
        const sum = cols.reduce((a, c) => a + c.w, 0), full = width - 20, xs = [x0 + 10]; for (const c of cols) xs.push(xs.at(-1)! + c.w / sum * full);
        const S = 8.5, LH = 10.5, cells = rows.map(r => r.map((s, i) => fold(s, xs[i + 1] - xs[i] - 8, S, cols[i].bold)));
        const bar = () => { const p = page!; p.body.push(rule(xs[0], y, xs.at(-1)!, y, 1)); cols.forEach((c, i) => p.body.push(txt(c.right ? xs[i + 1] - 4 : xs[i] + 4, y + 11, c.h, 8, {bold: true, anchor: c.right ? 'end' : 'start'}))); y += 16; p.body.push(rule(xs[0], y, xs.at(-1)!, y, 1)); };
        const ih = intro ? fold(intro, full, S) : []; { const had = page; head(title, false, 60 + ih.length * LH, title); if (had && had === page) page!.name = 'Lists'; } for (const s of ih) { page!.body.push(txt(x0 + 10, y + 8, s, S)); y += LH; } if (ih.length) y += 4; bar();
        cells.forEach(r => { let from = 0; const most = Math.max(...r.map(c => c.length));
          while (from < most) { // a row taller than what is left moves to the next sheet; one taller than a sheet is carried over
            let n = most - from; const fitsOn = Math.floor((end - y - 6) / LH); if (n > fitsOn) { if (from === 0 && n * LH + 6 < end - top - 60 || fitsOn < 2) { fresh(title); head(title, true, 0, title); bar(); } n = Math.min(n, Math.floor((end - y - 6) / LH)); }
            const p = page!; r.forEach((c, i) => c.slice(from, from + n).forEach((s, j) => { if (s) p.body.push(txt(cols[i].right ? xs[i + 1] - 4 : xs[i] + 4, y + 10 + j * LH, s, S, {bold: cols[i].bold, anchor: cols[i].right ? 'end' : 'start'})); if (cols[i].tick && !j && !from) p.body.push(rect(xs[i] + 6, y + 3.5, 8, 8, 0.8)); }));
            y += n * LH + 5; from += n; p.body.push(rule(xs[0], y, xs.at(-1)!, y, 0.35));
          } });
        y += 16;
      },
    };
  })();
  if (o.lists && d.kind === 'iso' && worked) lists(d, worked, flow.table);
  if (overflow) flow.table('Notes', [{h: 'Note', w: 1}], notes.map(s => [s]));
  // ---- border, title block, sheet numbers
  return {clear, pages: pages.map((p, i) => ({box: {x: 0, y: 0, w: W, h: Ht}, prims: [...p.body, rect(x0, top, width, bottom - top, 1.6), ...titleBlock(d.title, p, i + 1, pages.length, [x0, strip, width]), txt(W / 2, Ht - 19, FOOTER, 8, {bold: true, anchor: 'middle'})]}))};
}

function titleBlock(t: TitleBlock, p: Page, no: number, of: number, [x, y, w]: [number, number, number]): Prim[] {
  const rows: [string, string, number][][] = [[['JOB', t.job, 30], ['DRAWING', t.drawing, 32], ['LINE', t.line, 19], ['SERVICE', t.service, 19]], [['THIS SHEET', p.name, 20], ['DRAWN BY', t.by, 20], ['DATE', t.date, 15], ['REV', t.rev, 8], ['SCALE', p.scale, 24], ['SHEET', `${no} of ${of}`, 13]]];
  const out: Prim[] = [rule(x, y, x + w, y, 1.6), rule(x, y + CELL, x + w, y + CELL)];
  rows.forEach((r, j) => { let cx = x; const sum = r.reduce((a, c) => a + c[2], 0); r.forEach(([k, v, s], i) => { const cw = s / sum * w, f = oneLine(v, cw - 10, 10, true); if (i) out.push(rule(cx, y + j * CELL, cx, y + (j + 1) * CELL)); out.push(txt(cx + 5, y + j * CELL + 8.5, k, 7)); if (f.s) out.push(txt(cx + 5, y + j * CELL + 20.5, f.s, f.size, {bold: true})); cx += cw; }); });
  return out;
}
function notesFor(d: Drawing): string[] {
  const own = d.title.notes.split(/\r?\n/).map(s => s.trim()).filter(Boolean); if (d.kind === 'sketch') return own;
  const has = (f: (p: Part, r: Run[]) => boolean) => d.nodes.some(n => f(n.part, d.runs.filter(r => r.a === n.id || r.b === n.id))), say = (k: string, v?: string) => `${k}: ${v?.trim() ? inchMark(v) : 'not entered'}`, gaps: string[] = [];
  if (d.runs.some(r => r.joint === 'bw') || d.gaps.bw.trim()) gaps.push(say('Root gap', d.gaps.bw));
  if (d.runs.some(r => r.joint === 'sw') || d.gaps.sw.trim()) gaps.push(say('Socket gap', d.gaps.sw));
  if (has(p => p.kind === 'flange' || (p.kind === 'valve' && p.ends === 'flanged')) || d.gaps.gasket?.trim()) gaps.push(say('Gasket thickness', d.gaps.gasket));
  return [...own, ...gaps, `Dimensions are centre to centre as typed${d.runs.some(r => r.direct) ? ', or worked out where a fitting is welded to a fitting' : ''}. "?" means not measured yet.`, ...ends(d)];
}

/** Where a length stops when there is no corner to measure to. One line for each kind on this drawing. */
function ends(d: Iso): string[] {
  const out = new Set<string>();
  for (const {id, part: p} of settled(d).nodes) { const rs = d.runs.filter(r => r.a === id || r.b === id); if (p.kind === 'joint') { if (rs.length && rs.every(r => r.joint !== 'bw')) out.add('coupling'); } else out.add(p.kind === 'flange' ? (p.pair ? 'pair' : 'single') : p.kind); }
  return Object.entries(STOPS).filter(([k]) => out.has(k)).map(([, s]) => s);
}
const STOPS: Record<string, string> = {reducer: 'At a reducer the length goes to the middle of the fitting.', coupling: 'At a coupling the length goes to the middle of the fitting.', union: 'At a union the length goes to the middle of the fitting.',
  pair: 'At bolted flanges the length goes to the middle of the gasket.', single: 'At a single flange the length goes to the gasket face.', cap: 'At a cap the length goes to its outside end.'};

const mm = (v: number) => `${Math.round(v * 25.4)} mm`;
/** As typed, with the unit, then the same in the other unit: 14" (356 mm), 350 mm (13-3/4"). */
const both = (typed: string) => { const t = inchMark(typed), v = calc.parseLen(typed); return v == null ? t : `${t} (${/m$/i.test(t) ? inches(v) : mm(v)})`; };
const inches = (v: number | null) => v === null ? '—' : Math.abs(v) < 12 ? calc.fmtFrac(v, 16) : calc.fmtFtIn(v, 16), sch = (s: string) => /^\d/.test(s) ? `Sch ${s}` : s;
/** The two end points of one pipe drawn as several runs in order. */
function tips(line: Run[]): [string?, string?] { const f = line[0], l = line.at(-1)!; if (!f) return []; if (f === l) return [f.a, f.b]; const n = line[1], m = line.at(-2)!; return [f.a === n.a || f.a === n.b ? f.b : f.a, l.a === m.a || l.a === m.b ? l.b : l.a]; }
type Table = (title: string, cols: {h: string; w: number; right?: boolean; bold?: boolean; tick?: boolean}[], rows: string[][], intro?: string) => void;
const KINDS: Item['kind'][] = ['pipe', 'fitting', 'flange', 'bolts', 'gasket', 'valve', 'weld', 'other'];
function lists(iso: Iso, w: Worked, table: Table) {
  const runs = new Map(iso.runs.map(r => [r.id, r])), named = (id?: string) => id ? w.fitted.get(id)?.name || nameOf(iso, id) : '', marks = new Map(w.pieces.flatMap(p => (p.runs ?? [p.run]).map(r => [r, p.mark] as const)));
  if (w.pieces.length) { const none = w.pieces.filter(p => p.cut === null).length;
    table('Cut list', [{h: 'Mark', w: 5, bold: true}, {h: 'Pipe', w: 10}, {h: 'Centre to centre', w: 11, right: true}, {h: 'Take off, end A', w: 17}, {h: 'Take off, end B', w: 17}, {h: 'Cut length', w: 11, right: true, bold: true}, {h: 'Cut', w: 4, tick: true}, {h: 'Notes', w: 25}],
      w.pieces.map(p => { const r = runs.get(p.run), line = (p.runs ?? [p.run]).map(x => runs.get(x)!).filter(Boolean), [from, to] = tips(line), end = (v: number | null, id?: string) => `${inches(v)}\n${named(id)}`; return [p.mark, `${inchMark(p.size)} ${sch(p.sch)}`, line.length > 1 ? (p.centre === null ? 'Not measured' : `${inches(p.centre)}\n${mm(p.centre)}\n${line.length} lengths added`) : r?.length.trim() ? both(r.length).replace(/ \((.*)\)$/, '\n$1') : 'Not measured', end(p.takeA, from), end(p.takeB, to), p.cut === null ? '—' : `${inches(p.cut)}\n${mm(p.cut)}`, '', [...(p.cut === null ? [p.why || 'Not worked out'] : []), ...p.warnings].join('\n')]; }),
      `${none ? `${none} of ${w.pieces.length} pieces ${none === 1 ? 'has' : 'have'} no cut length yet. ` : ''}Lengths are rounded to the nearest 1/16" and the nearest millimetre.`); }
  /** the lengths typed for these valves and unions, because the cut lengths rely on them */
  const typedAt = (m: Item): string[] => [...new Set((m.nodes ?? []).map(id => iso.nodes.find(n => n.id === id)?.part).map(p => p && (m.kind === 'valve' && p.kind === 'valve' || m.kind === 'fitting' && p.kind === 'union') && p.length?.trim() ? `${both(p.length)}${p.kind === 'valve' ? `, ${valveLengthLabel(p)}` : ''}` : '').filter(Boolean))];
  const items = [...w.items].sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
  if (items.length) table('Material list', [{h: 'Item', w: 5, right: true}, {h: 'Quantity', w: 11, right: true, bold: true}, {h: 'Size', w: 11}, {h: 'Description', w: 42}, {h: 'Marks', w: 12}, {h: 'Notes', w: 24}],
    items.map((m, i) => [String(i + 1), m.unit === 'in' ? (m.incomplete && !m.qty ? 'Not known' : inches(m.qty)) : String(m.qty), /\dx\d/.test(m.size) ? m.size.split('x').map(inchMark).join(' × ') : m.size ? inchMark(m.size) : '', m.name, m.kind === 'pipe' ? [...new Set((m.runs ?? []).map(r => marks.get(r)).filter(Boolean))].join(', ') : '', [m.incomplete, ...typedAt(m)].filter(Boolean).join('\n')]), 'Pipe is the total of the cut lengths, with nothing added for waste.');
  const open = [...new Map(w.problems.map(p => [p.text + (p.run ?? p.node ?? ''), p])).values()];
  if (open.length) table('Still to settle', [{h: 'Where', w: 22}, {h: 'What', w: 78}], open.map(p => [p.run ? `Pipe ${marks.get(p.run) ?? ''}`.trim() : p.node ? named(p.node) || 'Point' : 'Drawing', p.text]));
}

// ---------- key to symbols ----------
/** Only the symbols this drawing uses. Makers and shops draw some valves differently, so every sheet says what its own mean. */
function legend(given: Iso, ortho: boolean, width: number): {prims: Prim[]; h: number} | null {
  const iso = settled(given);
  const list: {name: string; part: Part; joint: Run['joint']; weld?: Run['weld']; broken?: boolean; legs?: 1; branch?: true}[] = [], seen = new Set<string>(), put = (x: (typeof list)[number]) => { if (!seen.has(x.name)) { seen.add(x.name); list.push(x); } };
  const touch = new Map(iso.nodes.map(n => [n.id, iso.runs.filter(r => r.a === n.id || r.b === n.id)]));
  const loose = iso.runs.some(r => r.joint === 'bw' && !r.weld);
  for (const r of iso.runs) if (r.joint === 'bw') put(r.weld === 'field' ? {name: 'Butt weld, field', part: {kind: 'joint'}, joint: 'bw', weld: 'field'} : {name: !loose ? 'Butt weld, shop' : iso.runs.some(x => x.weld === 'shop' && x.joint === 'bw') ? 'Butt weld, shop or not picked' : 'Butt weld, shop or field not picked', part: {kind: 'joint'}, joint: 'bw'}); else if (r.joint === 'sw') put({name: r.weld === 'field' ? 'Socket weld, field' : 'Socket weld', part: {kind: 'joint'}, joint: 'sw', weld: r.weld}); else put({name: 'Threaded', part: {kind: 'joint'}, joint: 'thd'});
  for (const n of iso.nodes) { const p = n.part, j = touch.get(n.id)![0]?.joint ?? 'bw'; if (p.kind === 'valve') put({name: partName({...p, ends: 'bw'}).split(',')[0], part: {...p, ends: 'bw', table: undefined}, joint: 'bw'}); else if (p.kind === 'flange' || p.kind === 'reducer' || p.kind === 'union') { const r = touch.get(n.id)![0], end = (id?: string) => iso.nodes.find(x => x.id === id)?.at ?? [0, 0, 0], a = end(r?.a), b = end(r?.b), lost = p.kind === 'reducer' && p.shape === 'ecc' && (!p.flat ? NOT_PICKED : upAndDown([b[0] - a[0], b[1] - a[1], b[2] - a[2]]) ? NOT_SHOWN : ''); put(lost ? {name: lost, part: {kind: 'reducer', shape: 'ecc'}, joint: j} : {name: partName(p), part: p, joint: j}); } else if (p.kind === 'outlet') { const all = touch.get(n.id)!, small = [...all].sort((a, b) => (calc.parseLen(a.size) ?? 0) - (calc.parseLen(b.size) ?? 0))[0]; put({name: partName(p), part: p, joint: small?.joint ?? 'bw', branch: true}); } else if (p.kind === 'cap') put({name: partName(p), part: p, joint: j, legs: 1}); }
  if (iso.runs.some(r => r.broken)) put({name: 'Pipe broken, drawn short', part: {kind: 'auto'}, joint: 'bw', broken: true});
  const prims: Prim[] = [], cols = Math.max(2, Math.floor(width / 108)), cw = width / cols, rh = 25, cells = list.length + (ortho ? 3 : 0); if (!cells) return null;
  const words = (i: number, s: string) => { const x = (i % cols) * cw + 50, y = Math.floor(i / cols) * rh + 14, f = fold(s, cw - 54, 7); f.slice(0, 3).forEach((t, j) => prims.push(txt(x, y + 2.5 + (j - (Math.min(3, f.length) - 1) / 2) * 7.6, t, 7))); };
  list.forEach((x, i) => {
    const two = iso.nodes.find(n => n.part.kind === 'reducer') && x.part.kind === 'reducer', run = (id: string, a: string, b: string, size: string): Run => ({id, a, b, size, sch: '', joint: x.joint, length: '', weld: x.weld, broken: x.broken});
    const nodes: Node[] = [{id: 'a', at: [-1, 0, 0], part: {kind: 'auto'}}, {id: 'm', at: [0, 0, 0], part: x.part}, {id: 'b', at: x.part.kind === 'valve' && (x.part.valve === 'angle') ? [0, 0, 0.75] : [1, 0, 0], part: {kind: 'auto'}}];
    if (x.broken) nodes.splice(1, 1); if (x.branch) nodes.push({id: 'c', at: [0, 0, 0.85], part: {kind: 'auto'}});
    const mini: Iso = {...iso, north: 0, nodes: x.legs ? nodes.slice(0, 2) : nodes, notes: [], runs: x.branch ? [{...run('r', 'a', 'm', '4'), joint: 'bw'}, {...run('s', 'm', 'b', '4'), joint: 'bw'}, run('t', 'm', 'c', '2')] : x.broken ? [run('r', 'a', 'b', '2')] : x.legs ? [run('r', 'a', 'm', '2')] : [run('r', 'a', 'm', two ? '4' : '2'), run('s', 'm', 'b', '2')]};
    const s = renderOrtho(mini, null, 'front', {hide: ['dims', 'marks', 'sizes', 'tags', 'notes', 'north']}), k = Math.min(0.52, 23 / (STEP * 1)), ys = s.prims.filter(p => p.id !== 'title'), lift = x.branch ? 7 : x.part.kind === 'valve' && x.part.valve !== 'other' ? (x.part.valve === 'angle' ? 6 : 5) : 0;
    prims.push(...ys.map(p => ({...shift(p, [(i % cols) * cw + 23, Math.floor(i / cols) * rh + 14 + lift], k * 0.8), id: undefined})));
    words(i, x.name);
  });
  if (ortho) [['Pipe coming at you', true], ['Pipe going away', false]].forEach(([s, dot], j) => { const i = list.length + j, c: Pt = [(i % cols) * cw + 23, Math.floor(i / cols) * rh + 14]; prims.push({t: 'line', a: [c[0] - 19, c[1]], b: [c[0] - 5, c[1]], ink: 'pipe', w: 1.5}, {t: 'circle', c, r: 5, ink: 'pipe', w: 0.9}); if (dot) prims.push({t: 'circle', c, r: 1.7, fill: 'pipe'}); words(i, s as string); });
  if (ortho) { const i = list.length + 2, x = (i % cols) * cw + 4, y = Math.floor(i / cols) * rh + 14; prims.push({t: 'line', a: [x, y], b: [x + 38, y], ink: 'pipe', w: 1, dash: [4, 2.4]}); words(i, 'Pipe hidden behind another'); }
  return {prims, h: Math.ceil(cells / cols) * rh + 4};
}

// ---------- PDF ----------
const CP: Record<number, number> = {0x20ac: 128, 0x201a: 130, 0x192: 131, 0x201e: 132, 0x2026: 133, 0x2020: 134, 0x2021: 135, 0x2c6: 136, 0x2030: 137, 0x160: 138, 0x2039: 139, 0x152: 140, 0x17d: 142, 0x2018: 145, 0x2019: 146, 0x201c: 147, 0x201d: 148, 0x2022: 149, 0x2013: 150, 0x2014: 151, 0x2dc: 152, 0x2122: 153, 0x161: 154, 0x203a: 155, 0x153: 156, 0x17e: 158, 0x178: 159};
const SWAP: Record<string, string> = {'″': '"', '′': "'", '⌀': 'Ø', '−': '-', '‐': '-', '‑': '-', '‒': '-', '⁄': '/', '≤': '<=', '≥': '>=', '→': '->', '←': '<-', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8', '⅓': '1/3', '⅔': '2/3', '\u2009': ' ', '\u202f': ' ', '\u200b': '', '\ufe0f': ''};
/** Text as WinAnsi bytes, the encoding of the PDF's own fonts. What it has no letter for is written the nearest way, or as a box-like mark, never dropped without a trace. */
export function winAnsi(s: string): number[] {
  const out: number[] = [], one = (c: number) => c >= 32 && c < 127 || c >= 160 && c < 256 ? c : CP[c];
  let prev = '';
  for (const ch of s) { const c = one(ch.codePointAt(0)!);
    if (c !== undefined) out.push(c); else if (ch in SWAP) { if (/\d$/.test(prev) && /^\d/.test(SWAP[ch])) out.push(45); for (const x of SWAP[ch]) out.push(one(x.charCodeAt(0))!); } else if (/\s/.test(ch)) out.push(32); else { const base = [...ch.normalize('NFKD')].map(x => one(x.codePointAt(0)!)).filter(x => x !== undefined); out.push(...(base.length ? base : /\p{M}|\p{C}/u.test(ch) ? [] : [164])); } prev = ch; }
  return out;
}
const rgb = (h: string) => [1, 3, 5].map(i => +(parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');
function content(s: Scene): string {
  const H = s.box.h, X = (x: number) => n3(x - s.box.x), Y = (y: number) => n3(H - (y - s.box.y)), out: string[] = ['1 j 0 J']; let st = '', fl = '', lw = '';
  const stroke = (i: Ink, w: number) => { if (st !== i) out.push(`${rgb(PRINT[i])} RG`); st = i; const k = n3(w); if (k !== lw) out.push(`${k} w`); lw = k; }, fill = (i: Ink | 'paper') => { if (fl !== i) out.push(`${rgb(PRINT[i])} rg`); fl = i; };
  for (const p of s.prims) {
    if (p.t === 'line') { stroke(p.ink, p.w); const d = p.dash ? `[${p.dash.map(n3).join(' ')}] 0 d ` : ''; out.push(`${d}${X(p.a[0])} ${Y(p.a[1])} m ${X(p.b[0])} ${Y(p.b[1])} l S${p.dash ? ' [] 0 d' : ''}`); continue; }
    if (p.t === 'text') {
      const w = textWidth(p.s, p.size, p.bold), g = -(p.angle ?? 0) * Math.PI / 180, c = Math.cos(g), q = Math.sin(g), dx = p.anchor === 'middle' ? -w / 2 : p.anchor === 'end' ? -w : 0, x = p.at[0] - s.box.x + dx * c, y = H - (p.at[1] - s.box.y) + dx * q;
      if (p.halo) { const b = textBox(p), a = (p.angle ?? 0) * Math.PI / 180; fill('paper'); out.push([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j], n) => { const u = i * (b.hw + 1), v = j * b.hh; return `${X(b.c[0] + u * Math.cos(a) - v * Math.sin(a))} ${Y(b.c[1] + u * Math.sin(a) + v * Math.cos(a))} ${n ? 'l' : 'm'}`; }).join(' ') + ' h f'); }
      fill(p.ink); out.push(`BT /F${p.bold ? 2 : 1} ${n3(p.size)} Tf ${n3(c, 5)} ${n3(q, 5)} ${n3(-q, 5)} ${n3(c, 5)} ${n3(x)} ${n3(y)} Tm (${winAnsi(p.s).map(b => b === 40 || b === 41 || b === 92 ? '\\' + String.fromCharCode(b) : String.fromCharCode(b)).join('')}) Tj ET`); continue;
    }
    if (p.fill) fill(p.fill); if (p.ink) stroke(p.ink, p.w ?? 1); const how = p.fill && p.ink ? 'B' : p.fill ? 'f' : 'S';
    if (p.t === 'poly') out.push(p.pts.map((q, i) => `${X(q[0])} ${Y(q[1])} ${i ? 'l' : 'm'}`).join(' ') + (p.close ? ' h ' : ' ') + how);
    else { const k = 0.5523 * p.r, [cx, cy] = p.c, at = (a: number, b: number) => `${X(cx + a)} ${Y(cy + b)}`, r = p.r; out.push(`${at(r, 0)} m ${at(r, k)} ${at(k, r)} ${at(0, r)} c ${at(-k, r)} ${at(-r, k)} ${at(-r, 0)} c ${at(-r, -k)} ${at(-k, -r)} ${at(0, -r)} c ${at(k, -r)} ${at(r, -k)} ${at(r, 0)} c h ${how}`); }
  }
  return out.join('\n');
}
const n3 = (v: number, d = 3) => String(+v.toFixed(d) || 0);
/** Every scene becomes one page at its own size in points. */
export function toPdf(pages: Scene[], title = 'Pipe drawing'): Uint8Array {
  const objs: string[] = [], hex = '<FEFF' + Array.from({length: title.length}, (_, i) => title.charCodeAt(i).toString(16).padStart(4, '0')).join('').toUpperCase() + '>';
  objs[1] = '<</Type/Catalog/Pages 2 0 R/ViewerPreferences<</DisplayDocTitle true/PrintScaling/None>>>>'; objs[2] = `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${6 + i * 2} 0 R`).join(' ')}]>>`;
  ['Helvetica', 'Helvetica-Bold'].forEach((f, i) => { objs[3 + i] = `<</Type/Font/Subtype/Type1/BaseFont/${f}/Encoding/WinAnsiEncoding>>`; }); objs[5] = `<</Title${hex}/Producer(Field Reference)>>`;
  pages.forEach((p, i) => { const c = content(p); objs[6 + i * 2] = `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${n3(p.box.w)} ${n3(p.box.h)}]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>>>/Contents ${7 + i * 2} 0 R>>`; objs[7 + i * 2] = `<</Length ${c.length}>>\nstream\n${c}\nendstream`; });
  let s = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'; const at: number[] = [];
  for (let i = 1; i < objs.length; i++) { at[i] = s.length; s += `${i} 0 obj\n${objs[i]}\nendobj\n`; }
  const x = s.length; s += `xref\n0 ${objs.length}\n0000000000 65535 f \n${at.slice(1).map(v => String(v).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${objs.length}/Root 1 0 R/Info 5 0 R>>\nstartxref\n${x}\n%%EOF\n`;
  const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; // every character is one byte
}

// ---------- PNG ----------
/** iPhones refuse a canvas over 16.7 million pixels. A tabloid sheet at 300 dpi is just over, so it comes out at 299. */
const MAXPX = 16777216;
export async function toPng(page: Scene, dpi = 300): Promise<Blob> {
  const b = page.box, k = Math.min(dpi / 72, Math.sqrt(MAXPX / (b.w * b.h)) * 0.999), w = Math.floor(b.w * k), h = Math.floor(b.h * k), cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d'); if (!c) throw new Error('This phone could not make the picture.');
  c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.setTransform(k, 0, 0, k, -b.x * k, -b.y * k); c.lineJoin = 'round'; c.textBaseline = 'alphabetic';
  for (const p of page.prims) {
    if (p.t === 'text') { c.save(); c.translate(...p.at); c.rotate((p.angle ?? 0) * Math.PI / 180); c.font = `${p.bold ? 700 : 400} ${p.size}px ${FONT}`; c.textAlign = p.anchor === 'middle' ? 'center' : p.anchor === 'end' ? 'right' : 'left'; if (p.halo) { c.strokeStyle = PRINT.paper; c.lineWidth = p.size * 0.24; c.strokeText(p.s, 0, 0); } c.fillStyle = PRINT[p.ink]; c.fillText(p.s, 0, 0); c.restore(); continue; }
    c.beginPath(); if (p.t === 'line') { c.moveTo(...p.a); c.lineTo(...p.b); } else if (p.t === 'circle') c.arc(p.c[0], p.c[1], p.r, 0, 7); else { p.pts.forEach((q, i) => i ? c.lineTo(...q) : c.moveTo(...q)); if (p.close) c.closePath(); }
    if (p.t !== 'line' && p.fill) { c.fillStyle = PRINT[p.fill]; c.fill(); } if (p.ink) { c.setLineDash(p.t === 'line' && p.dash ? p.dash : []); c.strokeStyle = PRINT[p.ink]; c.lineWidth = p.w ?? 1; c.stroke(); }
  }
  const blob = await new Promise<Blob | null>(r => cv.toBlob(r, 'image/png')); cv.width = cv.height = 0; if (!blob) throw new Error('This phone could not make the picture.');
  return new Blob([withDpi(new Uint8Array(await blob.arrayBuffer()), k * 72) as BlobPart], {type: 'image/png'});
}
/** Writes the print size into a PNG, so it prints at the size of the sheet. */
export function withDpi(png: Uint8Array, dpi: number): Uint8Array {
  const c = new Uint8Array(21), v = new DataView(c.buffer), m = Math.round(dpi / 0.0254); v.setUint32(0, 9); c.set([112, 72, 89, 115], 4); v.setUint32(8, m); v.setUint32(12, m); c[16] = 1;
  let crc = -1; for (let i = 4; i < 17; i++) { crc ^= c[i]; for (let j = 0; j < 8; j++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1; } v.setUint32(17, ~crc >>> 0);
  const out = new Uint8Array(png.length + 21); out.set(png.subarray(0, 33)); out.set(c, 33); out.set(png.subarray(33), 54); return out; // 33 = signature and IHDR
}

/** A name any phone or computer accepts. */
export function fileName(t: TitleBlock, ext: string, extra = ''): string {
  const clean = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[½]/g, '1-2').replace(/[\/\\⁄:|]+/g, '-').replace(/[^A-Za-z0-9 ._-]+/g, '').replace(/\s+/g, ' ').trim();
  const base = [t.job, t.drawing || t.line, t.rev && `rev ${t.rev}`, extra].map(s => clean(s || '')).filter(Boolean).join(' - ').slice(0, 80).replace(/^[ .-]+|[ .-]+$/g, '');
  return `${!base || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(base) ? 'Pipe drawing' : base}.${ext.replace(/[^a-z0-9]/gi, '')}`;
}
