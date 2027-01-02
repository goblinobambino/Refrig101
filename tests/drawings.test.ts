import {beforeEach, describe, expect, test} from 'vitest';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {freshDb} from './db';
import {makeBackup, openBackup, myCounts, willGo} from '../src/db/backup';
import {addDrawing, addJob, deleteDrawing, deleteJob, drawingsIn, duplicateDrawing, editJob, job, jobs, keepSteps, keptSteps, latestDrawings, loadDrawing, renameDrawing, retitled, saver} from '../src/db/drawings';
import {favourites, notes, recents, resolve, saveNote, toggleFavourite, trackView} from '../src/db/repo';
import {rebuildIndex, search} from '../src/db/search';
import {tx} from '../src/db/client';
import {addNote, addRun, check, insertPart, newIso, setNode, setRun} from '../src/domain/iso/edit';
import {toScreen} from '../src/domain/iso/project';
import {work} from '../src/domain/iso/engine';
import type {Iso, Sketch} from '../src/domain/iso/types';
import {begin, change, every, pack, redo, STEPS, undo, unpack} from '../src/screens/drawing/history';
import {dropAll, forget, lookAgain, NotStored, storeFirst, unsaved, watchOpen} from '../src/db/unsaved';
import {splitQuestion} from '../src/screens/drawing/words';
import {understood} from '../src/ui/kit';
import {idle, SLOP, touch, type Act, type Touch} from '../src/screens/drawing/gesture';
import {fit, fromView, pinch, reveal, toView, zoomAt} from '../src/screens/drawing/view';
import {firstPen, onLevel, onRun, reverseFlow, shapeAt} from '../src/screens/drawing/iso';
import {direction, measureTo, runName, trouble} from '../src/screens/drawing/words';
import {listText} from '../src/screens/drawing/listText';
import * as S from '../src/screens/drawing/sketch';

const P = {size: '4', sch: '40', joint: 'bw'} as const, BLOCK = {job: '', drawing: '', line: '', service: '', by: '', date: '', rev: '', notes: ''};
/** down, along, up: three runs */
const U = (): Iso => { let d = newIso(); d = addRun(d, [0, 0, 3], [0, 0, 0], P).iso; d = addRun(d, [0, 0, 0], [4, 0, 0], P).iso; return addRun(d, [4, 0, 0], [4, 0, 3], P).iso; };
const sketch = (): Sketch => S.addText(S.addLine(S.newSketch('plan', {...BLOCK}), [0, 0], [4, 0], 'pipe'), [1, 1], 'persimmon pad');

describe('fingers', () => {
  const play = (...ts: Touch[]) => { let f = idle(); const out: Act[] = []; for (const t of ts) { const [n, a] = touch(f, t); f = n; if (a.do !== 'none') out.push(a); } return {f, out, does: out.map(a => a.do)}; }, t = (type: Touch['type'], id: number, x: number, y: number): Touch => ({type, id, at: [x, y]});
  test('a shaky tap is a tap, never a line', () => expect(play(t('down', 1, 50, 50), t('move', 1, 50 + SLOP, 50), t('up', 1, 58, 50)).does).toEqual(['tap']));
  test('a drag starts, moves and drops', () => expect(play(t('down', 1, 0, 0), t('move', 1, 40, 0), t('move', 1, 80, 0), t('up', 1, 90, 0)).out).toEqual([{do: 'start', from: [0, 0], at: [40, 0]}, {do: 'drag', from: [0, 0], at: [80, 0]}, {do: 'drop', from: [0, 0], at: [90, 0]}]));
  test('a second finger drops the line being drawn and pans instead', () => { const r = play(t('down', 1, 0, 0), t('move', 1, 40, 0), t('down', 2, 100, 0), t('move', 2, 120, 0), t('up', 1, 40, 0), t('move', 2, 300, 0), t('up', 2, 300, 0)); expect(r.does).toEqual(['start', 'cancel', 'pinch']); expect(r.f.state).toBe('idle'); });
  test('two fingers that hardly move do nothing at all', () => expect(play(t('down', 1, 0, 0), t('down', 2, 90, 0), t('up', 2, 90, 0), t('up', 1, 0, 0)).does).toEqual([]));
  test('the finger left after a pinch does not draw, and neither does a third one', () => expect(play(t('down', 1, 0, 0), t('down', 2, 90, 0), t('up', 2, 90, 0), t('down', 3, 50, 50), t('move', 3, 150, 50), t('move', 1, 200, 200), t('up', 3, 150, 50), t('up', 1, 200, 200)).does).toEqual([]));
  test('a touch the phone takes away is dropped', () => expect(play(t('down', 1, 0, 0), t('move', 1, 40, 0), t('lost', 1, 40, 0)).does).toEqual(['start', 'cancel']));
  test('a finger nobody saw come down is ignored', () => expect(play(t('move', 9, 0, 0), t('up', 9, 0, 0)).does).toEqual([]));
});
describe('the view', () => {
  const near = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6)), v = {k: 1.5, x: 20, y: -30};
  test('there and back', () => near(fromView(v, toView(v, [12, 34])), [12, 34]));
  test('pinching keeps what is under both fingers under them', () => { const a = fromView(v, [100, 100]), b = fromView(v, [200, 100]), n = pinch(v, [[100, 100], [200, 100]], [[50, 150], [250, 150]]); near(toView(n, a), [50, 150]); near(toView(n, b), [250, 150]); });
  test('zoom stops at its ends without drifting', () => { const n = zoomAt({k: 5, x: 3, y: 4}, [10, 10], 9); expect(n).toEqual({k: 5, x: 3, y: 4}); });
  test('fit shows all of it and does not blow up something small', () => { const f = fit({x: -10, y: 50, w: 900, h: 100}, 300, 400, 20); near(toView(f, [-10, 50]), [20, 400 / 2 - 50 * f.k]); expect(fit({x: 0, y: 0, w: 5, h: 5}, 300, 400).k).toBe(1.4); });
  test('reveal only moves when it must', () => { const w = {k: 1, x: 0, y: 0}; expect(reveal(w, [150, 150], 300, 300)).toBe(w); expect(reveal(w, [400, 150], 300, 300).x).toBe(-170); });
});
describe('undo', () => {
  test('goes back and forward through more than 100 steps, and a new change ends redo', () => { let h = begin({n: 0}); for (let i = 1; i <= 150; i++) h = change(h, {n: i}); for (let i = 0; i < 150; i++) h = undo(h); expect(h.now.n).toBe(0); expect(undo(h)).toBe(h); h = redo(redo(h)); expect(h.now.n).toBe(2); h = change(h, {n: 99}); expect(h.next).toEqual([]); expect(redo(h)).toBe(h); });
  test('the same drawing back is not a step, and the list has an end', () => { const a = {n: 0}, h = begin(a); expect(change(h, a)).toBe(h); let g = h; for (let i = 1; i < STEPS + 50; i++) g = change(g, {n: i}); expect(g.past.length).toBe(STEPS); });
  test('steps survive being written down, and bad ones are dropped', () => { let h = begin<Iso>(newIso()), d = newIso(); for (let i = 0; i < 120; i++) { d = addRun(d, [i, 0, 0], [i + 1, 0, 0], P).iso; h = change(h, d); } h = undo(h); const s = pack(h); expect(unpack(s, v => check(v) as Iso | null)).toEqual(h); expect(s.length).toBeLessThan(150_000); expect(unpack('{', v => v)).toBeNull(); expect(unpack(s.replace('\\"4\\"', '\\"9\\"'), v => check(v))).toBeNull(); });
});
describe('the isometric', () => {
  test('a place on the page goes to the grid point under it', () => { for (const p of [[3, -2, 0], [0, 0, 4], [-5, 1, 2]] as [number, number, number][]) expect(onLevel(toScreen(p), p[2])).toEqual(p); });
  test('a branch point is inside the run, and a run one square long has none', () => { const d = U(), r = d.runs[1]; expect(onRun(d, r, 0)).toEqual([1, 0, 0]); expect(onRun(d, r, .6)).toEqual([2, 0, 0]); expect(onRun(d, r, 1)).toEqual([3, 0, 0]); expect(onRun(addRun(newIso(), [0, 0, 0], [1, 0, 0], P).iso, addRun(newIso(), [0, 0, 0], [1, 0, 0], P).iso.runs[0], .5)).toBeNull(); });
  test('directions are said the way the north arrow points', () => { expect(direction([0, 2, 2], 0)).toBe('North, up'); expect(direction([0, 2, 0], 1)).toBe('West'); expect(direction([1, 0, 0], 1)).toBe('North'); expect(direction([1, 1, 0], 0)).toBe('North, east'); expect(direction([0, 0, -1], 3)).toBe('Down'); });
  test('the count says what is missing, then what else', () => { let d = U(); expect(trouble(d, work(d)).short).toMatch(/^3 lengths missing, \d+ more$/); expect(trouble(d, work(d)).problems.slice(0, 3).map(p => p.run)).toEqual(d.runs.map(r => r.id)); d = setRun(d, d.runs[0].id, {length: `2'`}); expect(trouble(d, work(d)).short).toMatch(/^2 lengths missing/); expect(trouble(newIso(), work(newIso())).short).toBe('Nothing drawn yet'); });
  test('the shape decides what can go there', () => { const d = U(); expect(d.nodes.map(n => shapeAt(d, n.id))).toEqual(['end', 'bend', 'bend', 'end']); const e = insertPart(d, d.runs[1].id, {kind: 'valve', valve: 'globe', ends: 'bw', length: ''}); expect(shapeAt(e.iso, e.node!)).toBe('straight'); });
  test('turning the flow round changes nothing that is measured', () => { const e = insertPart(setRun(U(), 'r1', {length: '24'}), U().runs[1].id, {kind: 'valve', valve: 'check', ends: 'bw', length: '10'}), f = reverseFlow(e.iso, e.node!); expect(f).not.toEqual(e.iso); expect(reverseFlow(f, e.node!)).toEqual(e.iso); expect(work(f).pieces.map(p => [p.run, p.centre, p.cut])).toEqual(work(e.iso).pieces.map(p => [p.run, p.centre, p.cut])); });
  test('new pipe carries on with the last pipe', () => { expect(firstPen(newIso(), '2', '80')).toEqual({size: '2', sch: '80', joint: 'bw'}); expect(firstPen(U(), '2', '80')).toEqual(P); });
  test('a pipe through a branch outlet is measured in parts, and each part hears only about its own end', () => {
    let d = addRun(newIso(), [0, 0, 0], [6, 0, 0], P).iso; d = addRun(d, [2, 0, 0], [2, 0, 3], P).iso; const at = (x: number) => d.nodes.find(n => n.at[0] === x && !n.at[2])!.id;
    d = setNode(d, at(2), {part: {kind: 'outlet', style: 'olet', take: '4'}}); d = setNode(d, at(6), {part: {kind: 'cap'}}); const w = work(d), g = w.pieces.find(p => p.runs && p.runs.length > 1)!;
    expect(g.runs!.map(r => runName(w, r))).toEqual([`Run ${g.mark}, part 1 of 2`, `Run ${g.mark}, part 2 of 2`]); const said = g.runs!.map(r => measureTo(d, w, r)); expect(said.filter(s => s.length)).toHaveLength(1); expect(said.flat()[0]).toMatch(/outside end of the cap/);
  });
  test('the copied list never leaves a blank unexplained', () => { const d = setRun(U(), U().runs[1].id, {length: '60'}), w = work(d), s = listText({title: 'L-1', job: 'Plant', iso: d, worked: w, trouble: trouble(d, w).short}, v => `${v}"`); expect(s).toContain('Piece 1: 4" Sch 40, NO CUT LENGTH\n   Enter the centre to centre length'); expect(s).toContain('Still open: 2 lengths missing'); expect(s).not.toMatch(/null|undefined|NaN/); });
});
describe('the sketch', () => {
  test('a nearly straight line comes out straight', () => { expect(S.end([0, 0], [6.2, .9])).toEqual([6, 0]); expect(S.end([0, 0], [.6, -5.1])).toEqual([0, -5]); expect(S.end([0, 0], [4, 3])).toEqual([4, 3]); });
  test('add, pick, move, edit and remove', () => { let s = sketch(); expect(S.addLine(s, [1, 1], [1, 1], 'pipe')).toBe(s); s = S.addDim(S.addCircle(s, [9, 9], 2), [0, 5], [4, 5], `4'`); expect(check(s)).toBe(s); expect(S.pick(s, [2, .2], .6)?.kind).toBe('line'); expect(S.pick(s, [11.1, 9], .6)?.kind).toBe('circle'); expect(S.pick(s, [30, 30], .6)).toBeNull(); const d = S.pick(s, [2, 5], .6)!; expect(d.kind).toBe('dim'); expect(S.move(s, d, [0, 0])).toBe(s); expect(S.move(s, d, [1, 2]).dims[0]).toMatchObject({a: [1, 7], b: [5, 7]}); expect(S.setText(s, d, '').dims).toEqual([]); s = S.remove(s, {kind: 'circle', id: s.circles[0].id}); expect(s.circles).toEqual([]); });
});

describe('stored on the phone', () => {
  let d: Awaited<ReturnType<typeof freshDb>>; beforeEach(async () => { d = await freshDb(); });
  test('jobs: add, edit, list and delete, with everything filed under them', async () => {
    await expect(addJob('  ')).rejects.toThrow('Give the job a name.'); const a = await addJob(' Plant 2 '), b = await addJob('Shop'), i = await addDrawing(a, 'L-100', U()), s = await addDrawing(a, 'Pad', sketch()); await editJob(a, 'Plant two', 'west door'); expect((await jobs()).find(j => j.id === a)).toMatchObject({name: 'Plant two', note: 'west door', drawings: 2});
    await toggleFavourite('drawing:' + i); await trackView('job:' + a); await saveNote({ref: 'drawing:' + i, body: 'check hanger'}); expect((await favourites())[0]).toMatchObject({title: 'L-100', sub: 'Isometric · Plant two', route: '#/draw/' + i}); expect((await recents())[0]).toMatchObject({title: 'Plant two', sub: 'Job · 2 drawings'}); expect((await latestDrawings(5)).map(x => x.id).sort()).toEqual([i, s].sort());
    await deleteJob(a); expect((await jobs()).map(j => j.id)).toEqual([b]); expect(d.rows('SELECT * FROM drawing')).toEqual([]); expect(await favourites()).toEqual([]); expect(await recents()).toEqual([]); expect((await notes())[0]).toMatchObject({ref: '', body: 'About “L-100” (deleted): check hanger'}); expect((await resolve(['job:' + a]))[0].missing).toBe(true); expect(await job(a)).toBeNull();
  });
  test('a copy is its own drawing', async () => { const j = await addJob('J'), i = await addDrawing(j, 'L-1', U()), c = await duplicateDrawing(i); await duplicateDrawing(c); expect((await drawingsIn(j)).map(x => x.title).sort()).toEqual(['L-1', 'L-1 copy', 'L-1 copy 2']); await renameDrawing(c, 'L-2'); await deleteDrawing(i); expect((await loadDrawing(c))?.drawing).toEqual(U()); expect(await loadDrawing(i)).toBeNull(); });
  test('a drawing that cannot be read is said to be, and left alone', async () => { const j = await addJob('J'), i = await addDrawing(j, 'L-1', U()); d.exec(`UPDATE drawing SET body='{"v":9}'`); expect((await loadDrawing(i))?.drawing).toBeNull(); await expect(duplicateDrawing(i)).rejects.toThrow(/not copied/); expect(d.rows('SELECT body FROM drawing')).toEqual([{body: '{"v":9}'}]); });
  test('search finds a job by name and a drawing by the words on it', async () => {
    const j = await addJob('Quillfish cold storage'); let iso = U(); iso = setNode(iso, iso.nodes[3].id, {tag: 'HV-2207', part: {kind: 'equipment', name: 'Evaporator nine'}}); iso = {...addNote(iso, [1, 1, 0], 'core hole by column'), title: {...BLOCK, line: 'HSD-44'}}; const i = await addDrawing(j, 'Header run', iso), s = await addDrawing(j, 'Pad', sketch());
    const refs = async (q: string) => (await search(q)).groups.flatMap(g => g.hits.map(h => h.ref)); expect((await refs('quillfish')).sort()).toEqual(['job:' + j, 'drawing:' + i, 'drawing:' + s].sort()); for (const q of ['2207', 'evaporator nine', 'core hole', 'hsd', 'header']) expect(await refs(q), q).toContain('drawing:' + i); expect(await refs('persimmon')).toEqual(['drawing:' + s]);
    expect((await search('quillfish')).groups[0].name).toBe('Your jobs and drawings'); await editJob(j, 'Marrowbone', ''); expect(await refs('quillfish')).toEqual([]); expect((await refs('marrowbone')).length).toBe(3); await renameDrawing(i, 'Riser'); expect(await refs('riser')).toContain('drawing:' + i); await tx(rebuildIndex()); expect((await refs('marrowbone')).length).toBe(3);
    d.exec(`UPDATE drawing SET body='not json'`); expect(await refs('riser')).toContain('drawing:' + i); await deleteJob(j); expect(await refs('marrowbone')).toEqual([]);
  });
  test('saving: one write at a time, the newest wins, and a failure is kept and tried again', async () => {
    const wrote: string[] = [], said: string[] = []; let fail = false, free: () => void = () => {}; const s = saver('x', x => said.push(x), async b => { await new Promise<void>(r => { free = r; }); if (fail) throw new Error('full'); wrote.push(b); }), n = (k: number) => ({...newIso(), north: k} as Iso), turn = () => new Promise(r => setTimeout(r));
    void s.save(n(0)); void s.save(n(1)); void s.save(n(2)); free(); await turn(); free(); await turn(); expect(wrote.map(w => JSON.parse(w).north)).toEqual([0, 2]); expect(said.at(-1)).toBe('saved'); expect(s.pending()).toBe(false);
    fail = true; void s.save(n(3)); free(); await turn(); expect(said.at(-1)).toBe('failed'); expect(s.pending()).toBe(true); fail = false; void s.retry(); free(); await turn(); expect(JSON.parse(wrote.at(-1)!).north).toBe(3); expect(said.at(-1)).toBe('saved');
  });
  test('undo steps come back only for the drawing they belong to', async () => { await keepSteps('a', 'steps'); expect(await keptSteps('a')).toBe('steps'); expect(await keptSteps('b')).toBeNull(); await keepSteps('a', 'x'.repeat(3_000_001)); expect(await keptSteps('a')).toBeNull(); });

  const open = async (f: File, edit: (j: any) => void = () => {}) => { const z = unzipSync(new Uint8Array(await f.arrayBuffer())), j = JSON.parse(strFromU8(z['data.json'])); edit(j); z['data.json'] = strToU8(JSON.stringify(j)); return openBackup(new Blob([zipSync(z) as BlobPart])); };
  test('a backup carries jobs and drawings to another phone', async () => {
    const j = await addJob('J'), i = await addDrawing(j, 'L-1', U()); await addDrawing(j, 'Pad', sketch()); await toggleFavourite('drawing:' + i); const {file, counts} = await makeBackup(true), was = d.rows('SELECT * FROM drawing ORDER BY id'); expect(counts).toMatchObject({jobs: 1, drawings: 2}); expect(await myCounts()).toMatchObject({jobs: 1, drawings: 2});
    d = await freshDb(); await addJob('gone after'); const o = await open(file); await o.apply(); expect(d.rows('SELECT * FROM drawing ORDER BY id')).toEqual(was); expect((await jobs()).map(x => x.name)).toEqual(['J']); expect((await favourites())[0].title).toBe('L-1'); expect((await search('pad')).count).toBeGreaterThan(0);
  });
  test('a backup from before there were drawings still restores', async () => { await saveNote({body: 'old note'}); const {file} = await makeBackup(true); await addJob('newer'); const o = await open(file, x => { x.schema = 3; delete x.data.job; delete x.data.drawing; }); await o.apply(); expect(await jobs()).toEqual([]); expect((await notes())[0].body).toBe('old note'); await expect(open(file, x => { delete x.data.drawing; })).rejects.toThrow(/damaged/); });
  test('a drawing the app could not open never comes in', async () => {
    const j = await addJob('J'); await addDrawing(j, 'L-1', U()); const {file} = await makeBackup(true), bad: [string, (r: any) => void][] = [['not json', r => { r.body = '{'; }], ['a run to nowhere', r => { const b = JSON.parse(r.body); b.runs[0].b = 'nobody'; r.body = JSON.stringify(b); }], ['the wrong kind', r => { r.kind = 'sketch'; }], ['a place that is not a number', r => { const b = JSON.parse(r.body); b.nodes[0].at[0] = null; r.body = JSON.stringify(b); }]];
    for (const [name, f] of bad) await expect(open(file, x => f(x.data.drawing[0])), name).rejects.toThrow(/Nothing on this phone was changed/); const o = await open(file, x => { x.data.drawing[0].job_id = 'nobody'; }); await expect(o.apply()).rejects.toThrow(/Nothing on this phone was changed/); expect((await jobs()).length).toBe(1);
  });
  test('one unreadable drawing does not spoil the backup, and is named', async () => { const j = await addJob('J'), i = await addDrawing(j, 'Bad one', U()); await addDrawing(j, 'Good one', U()); await tx([['UPDATE drawing SET body=? WHERE id=?', ['{', i]]]); const {file, missing, counts} = await makeBackup(true); expect(missing).toEqual(['drawing “Bad one”']); expect(counts.drawings).toBe(1); await (await openBackup(file)).apply(); expect((await drawingsIn(j)).map(x => x.title)).toEqual(['Good one']); });
});

describe('what a reviewer with real fingers broke', () => {
  const pipe = {size: '2', sch: '40', joint: 'bw'} as const, el = () => { let d = addRun(newIso(), [0, 0, 0], [0, 0, 3], pipe).iso; d = addRun(d, [0, 0, 3], [4, 0, 3], pipe).iso; return setRun(d, 'r1', {length: "6'"}); };
  test('asking for everything to be stored, with nothing waiting, answers at once', async () => {
    const s = saver('x', () => {}, async () => {}); expect(await s.flush()).toBe(true); await s.save(newIso()); expect(await s.flush()).toBe(true); expect(s.pending()).toBe(false);
  });
  test('a failed save tries again by itself, waiting longer each time, and stops for good when told', async () => {
    const waits: number[] = [], said: string[] = []; let fail = 3, n = 0; const s = saver('x', x => said.push(x), async () => { n++; if (fail-- > 0) throw new Error('full'); }, k => { waits.push(k); return 1; });
    await s.save(newIso()); expect(said.at(-1)).toBe('failed'); await new Promise(r => setTimeout(r, 60)); expect(waits).toEqual([0, 1, 2]); expect(said.at(-1)).toBe('saved'); expect(n).toBe(4);
    fail = 99; await s.save(newIso()); expect(await s.flush()).toBe(false); s.stop(); const at = n; await new Promise(r => setTimeout(r, 30)); expect(n).toBe(at); await s.save(newIso()); expect(n).toBe(at);
  });
  test('a backup and a restore refuse while a drawing is not stored, and a restore forgets what was open', async () => {
    await freshDb(); const j = await addJob('J'), id = await addDrawing(j, 'L-1', newIso()), zip = new Blob([(await makeBackup(false)).file]); let stored = false, dropped = 0;
    watchOpen(id, {name: () => 'L-1', failed: () => !stored, flush: async () => stored, drop: () => { dropped++; }}); lookAgain(); expect(unsaved()).toEqual([{id, name: 'L-1'}]);
    await expect(makeBackup(false)).rejects.toThrow(/“L-1”.*No backup was made\./); const o = await openBackup(zip); await expect(o.apply()).rejects.toThrow(/Nothing was restored/); await expect(storeFirst('x', 'other')).resolves.toBeUndefined(); await expect(storeFirst('x')).rejects.toBeInstanceOf(NotStored);
    stored = true; await o.apply(); expect(dropped).toBe(1); expect(unsaved()).toEqual([]); forget(id); dropAll();
  });
  test('a restore says what it would take away', () => {
    const none = {drawings: 0, jobs: 0, notes: 0, documents: 0, specs: 0, models: 0, makers: 0, checks: 0, favourites: 0}; expect(willGo(none, {...none, drawings: 4})).toEqual(['This backup has no drawings. The 4 drawings on this phone will be removed.']);
    expect(willGo(none, {...none, drawings: 1})).toEqual(['This backup has no drawings. The drawing on this phone will be removed.']); expect(willGo({...none, drawings: 1}, {...none, drawings: 4})).toEqual([]);
  });
  test('the title block follows a new name only when it had the old one', async () => {
    const d = {...newIso(), title: {...newIso().title, drawing: 'A'}}; expect(retitled(d, 'A', 'B').title.drawing).toBe('B'); expect(retitled({...d, title: {...d.title, drawing: 'P-100'}}, 'A', 'B').title.drawing).toBe('P-100');
    const h = every(change(begin(d), {...d, north: 1} as Iso), x => retitled(x, 'A', 'B')); expect(undo(h).now.title.drawing).toBe('B');
    await freshDb(); const j = await addJob('J'), id = await addDrawing(j, 'A', d); await renameDrawing(id, 'B'); expect((await loadDrawing(id))!.drawing!.title.drawing).toBe('B'); const c = (await loadDrawing(await duplicateDrawing(id)))!; expect(c.drawing!.title.drawing).toBe(c.row.title);
  });
  test('the keypad says what it understood', () => { expect(understood(42, false)).toBe('3\'-6" · 1066.8 mm'); expect(understood(8, false)).toBe('8" · 203.2 mm'); expect(understood(0.125, false)).toMatch(/^1\/8"/); expect(understood(500 / 25.4, true)).toMatch(/^500 mm · /); });
  test('a split run asks from an end that can be told from the other', () => {
    const e = insertPart(el(), 'r1', {kind: 'valve', valve: 'globe', ends: 'bw', length: ''}), q = splitQuestion(e.iso, work(e.iso), e.split!); expect(q).toMatch(/^How far from the (top|bottom) end.* to the middle of the 2" globe valve/); expect(e.iso.runs.filter(r => r.length).length).toBe(0);
    const b = addRun(el(), [0, 0, 1], [0, 3, 1], pipe); expect(splitQuestion(b.iso, work(b.iso), b.split!)).toMatch(/to the middle of the .*tee/i);
  });
});
