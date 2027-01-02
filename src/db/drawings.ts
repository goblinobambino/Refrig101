/** Jobs and the person's own drawings. A drawing is stored whole, as JSON, after every change. */
import {all, now, one, run, tx, uid, type Stmt} from './client';
import {changed, stateStmt} from './repo';
import {check} from '../domain/iso/edit';
import type {Drawing} from '../domain/iso/types';

export type Job = {id: string; name: string; note: string; created_at: string; updated_at: string};
export type JobRow = Job & {drawings: number; /** last time anything in the job changed */ touched: string};
export type DrawingRow = {id: string; job_id: string; title: string; kind: 'iso' | 'sketch'; created_at: string; updated_at: string};
const COLS = 'id,job_id,title,kind,created_at,updated_at';

const named = (s: string, what: string) => { const t = s.trim().slice(0, 120); if (!t) throw new Error(`Give the ${what} a name.`); return t; };
/** What the person wrote about something outlives it: a note moves to the loose notes, saying what it was about. */
const forget = (ref: string, name: string): Stmt[] => [['DELETE FROM favourite WHERE ref=?', [ref]], ['DELETE FROM recent WHERE ref=?', [ref]], ['UPDATE note SET ref=?, body=? || body, updated_at=? WHERE ref=?', ['', `About “${name}” (deleted): `, now(), ref]]];

// ---- jobs
export const jobs = () => all<JobRow>('SELECT j.*, count(d.id) AS drawings, max(j.updated_at, coalesce(max(d.updated_at),\'\')) AS touched FROM job j LEFT JOIN drawing d ON d.job_id=j.id GROUP BY j.id ORDER BY touched DESC, j.rowid DESC');
export const job = async (id: string) => await one<Job>('SELECT * FROM job WHERE id=?', [id]) ?? null;
export async function addJob(name: string, note = ''): Promise<string> { const id = uid(), t = now(); await run('INSERT INTO job(id,name,note,created_at,updated_at) VALUES(?,?,?,?,?)', [id, named(name, 'job'), note.trim(), t, t]); changed(); return id; }
export async function editJob(id: string, name: string, note: string) { await run('UPDATE job SET name=?, note=?, updated_at=? WHERE id=?', [named(name, 'job'), note.trim(), now(), id]); changed(); }
export async function deleteJob(id: string) {
  const j = await job(id); if (!j) return; const list = await drawingsIn(id);
  await tx([...list.flatMap(d => forget('drawing:' + d.id, d.title)), ...forget('job:' + id, j.name), ['DELETE FROM drawing WHERE job_id=?', [id]], ['DELETE FROM job WHERE id=?', [id]]]); changed();
}

// ---- drawings
export const drawingsIn = (jobId: string) => all<DrawingRow>(`SELECT ${COLS} FROM drawing WHERE job_id=? ORDER BY updated_at DESC, rowid DESC`, [jobId]);
export const latestDrawings = (n: number) => all<DrawingRow & {job: string}>('SELECT d.id,d.job_id,d.title,d.kind,d.created_at,d.updated_at,j.name AS job FROM drawing d JOIN job j ON j.id=d.job_id ORDER BY d.updated_at DESC, d.rowid DESC LIMIT ?', [n]);
export type Loaded = {row: DrawingRow; job: string; body: string; /** null when what is stored cannot be read. It is then left exactly as it is */ drawing: Drawing | null};
export async function loadDrawing(id: string): Promise<Loaded | null> {
  const r = await one<DrawingRow & {body: string; job: string}>('SELECT d.*, j.name AS job FROM drawing d JOIN job j ON j.id=d.job_id WHERE d.id=?', [id]); if (!r) return null;
  const {body, job: name, ...row} = r, d = check(body); return {row, job: name, body, drawing: d && d.kind === row.kind ? d : null};
}
const insert = (id: string, jobId: string, title: string, d: Drawing): Stmt => { const t = now(); return ['INSERT INTO drawing(id,job_id,title,kind,body,created_at,updated_at) VALUES(?,?,?,?,?,?,?)', [id, jobId, title, d.kind, JSON.stringify(d), t, t]]; };
export async function addDrawing(jobId: string, title: string, d: Drawing): Promise<string> { const id = uid(); await tx([insert(id, jobId, named(title, 'drawing'), d)]); changed(); return id; }
/** The name in the title block follows the name of the drawing for as long as the two are the same. One the person made different is left alone. */
export const retitled = <T extends Drawing>(d: T, from: string, to: string): T => d.title.drawing.trim() === from.trim() ? {...d, title: {...d.title, drawing: to}} : d;
export async function renameDrawing(id: string, title: string) {
  const to = named(title, 'drawing'), o = await loadDrawing(id); if (!o) return; const d = o.drawing && retitled(o.drawing, o.row.title, to);
  await run('UPDATE drawing SET title=?, body=?, updated_at=? WHERE id=?', [to, d && d !== o.drawing ? JSON.stringify(d) : o.body, now(), id]); changed();
}
export async function duplicateDrawing(id: string): Promise<string> {
  const o = await loadDrawing(id); if (!o?.drawing) throw new Error('That drawing could not be read, so it was not copied.');
  const names = new Set((await drawingsIn(o.row.job_id)).map(d => d.title)), base = o.row.title.replace(/ copy( \d+)?$/, ''); let title = `${base} copy`; for (let n = 2; names.has(title); n++) title = `${base} copy ${n}`;
  const to = uid(); await tx([insert(to, o.row.job_id, title, retitled(o.drawing, o.row.title, title))]); changed(); return to;
}
export async function deleteDrawing(id: string) { const r = await one<DrawingRow>(`SELECT ${COLS} FROM drawing WHERE id=?`, [id]); if (!r) return; await tx([...forget('drawing:' + id, r.title), ['DELETE FROM drawing WHERE id=?', [id]]]); changed(); }

// ---- saving while drawing
/**
 * Writes every change at once, one write at a time. If changes come faster than the phone can store them, the newest wins,
 * so what is stored is always a whole drawing. `onState` hears when a save fails and when one works again. A failed save is tried again by itself, less and less often.
 */
export function saver(id: string, onState: (s: 'saving' | 'saved' | 'failed') => void, write = (body: string) => run('UPDATE drawing SET body=?, updated_at=? WHERE id=?', [body, now(), id]), wait = (n: number) => Math.min(60_000, 2000 * 2 ** n)) {
  let next: string | null = null, busy: Promise<void> | null = null, fails = 0, timer: ReturnType<typeof setTimeout> | undefined, off = false;
  const go = async () => { try { while (next !== null) { const body: string = next; next = null; try { await write(body); } catch { if (off) return; if (next === null) { next = body; timer = setTimeout(() => void start(), wait(fails++)); onState('failed'); return; } continue; } fails = 0; if (next === null && !off) onState('saved'); } } finally { busy = null; } };
  const start = (): Promise<void> => { clearTimeout(timer); return busy ?? (next === null ? Promise.resolve() : busy = go()); };
  return {save: (d: Drawing) => { if (off) return Promise.resolve(); next = JSON.stringify(d); if (!fails) onState('saving'); return start(); }, /** tries again after a failure */ retry: () => { if (next !== null) onState('saving'); return start(); }, pending: () => next !== null || busy !== null,
    /** tries now and says whether everything is stored */ flush: async () => { do await start(); while (busy); return next === null; }, /** writes nothing more, ever */ stop: () => { off = true; next = null; clearTimeout(timer); }};
}

// ---- undo steps of the drawing last worked on, so they are still there after the phone has closed the app
const KEY = 'drawing-undo', MOST = 3_000_000;
export const dropSteps: Stmt = ['DELETE FROM app_state WHERE key=?', [KEY]];
export const keepSteps = async (id: string, steps: string) => { await tx([steps.length > MOST ? ['DELETE FROM app_state WHERE key=?', [KEY]] : stateStmt(KEY, JSON.stringify({id, steps}))]); };
export async function keptSteps(id: string): Promise<string | null> {
  const r = await one<{value: string}>('SELECT value FROM app_state WHERE key=?', [KEY]); if (!r) return null;
  try { const k = JSON.parse(r.value); return k.id === id && typeof k.steps === 'string' ? k.steps : null; } catch { return null; }
}
