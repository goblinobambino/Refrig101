/** The dimension tables, typed. Single place the rest of the app reads them from. */
import type {Dim, SatRow} from '../domain/engine';
import pipe_ from './tables/pipe.js'; import threaded from './tables/threaded.js'; import threads from './tables/threads.js'; import buttweld from './tables/buttweld.js'; import socketweld from './tables/socketweld.js';
import flanges from './tables/flanges.js'; import supports from './tables/supports.js'; import expansion from './tables/expansion.js'; import r717_ from './tables/r717.js';
export type TableSource = {title: string; publisher?: string; edition?: string; url?: string; how?: string};
export type Table = {id: string; name: string; std: string; cls?: string; drawing: string; dims: Dim[]; rows: Record<string, Record<string, number | null | undefined>>; sources: string[]; check: 'two-source' | 'one-source' | 'computed'; note?: string; /** warnings for one row, or `*` for all of them */ sizeNotes?: Record<string, string>};
export type TableSet = {id: string; sources: Record<string, TableSource>; gaps: string[]; confirm: string[]; tables: Table[]; gap?: {value: number; text: string}};
export type Wall = {sch: string[]; t: number}; export type PipeSize = {nps: string; od: number; walls: Wall[]};
export const PIPE = pipe_ as unknown as {sources: Record<string, TableSource>; gaps: string[]; confirm: string[]; std: string; sizes: PipeSize[]};
export const R717 = r717_ as unknown as {sources: Record<string, TableSource>; gaps: string[]; confirm: string[]; sat: SatRow[]; checks: {tF: number; published: number; unit: string; ours: number; url: string}[]};
export type FamilyId = 'threaded' | 'buttweld' | 'socketweld' | 'flanges';
export const SETS = {threaded, threads, buttweld, socketweld, flanges, supports, expansion} as unknown as Record<FamilyId | 'threads' | 'supports' | 'expansion', TableSet>;
export const FAMILIES: {id: FamilyId; name: string}[] = [{id: 'threaded', name: 'Threaded'}, {id: 'buttweld', name: 'Butt weld'}, {id: 'socketweld', name: 'Socket weld'}, {id: 'flanges', name: 'Flanges'}];
export const FITTINGS = FAMILIES.flatMap(f => SETS[f.id].tables.map(t => ({...t, fam: f.id})));
export type Fitting = (typeof FITTINGS)[number];
export const SIZES = PIPE.sizes.map(s => s.nps);
export const DN: Record<string, number> = {'1/8':6,'1/4':8,'3/8':10,'1/2':15,'3/4':20,'1':25,'1-1/4':32,'1-1/2':40,'2':50,'2-1/2':65,'3':80,'3-1/2':90,'4':100,'5':125,'6':150,'8':200,'10':250,'12':300,'14':350,'16':400,'18':450,'20':500,'24':600};
export const pipeOf = (n: string) => PIPE.sizes.find(s => s.nps === n)!;
export const wallOf = (n: string, sch: string) => { const p = pipeOf(n); return p.walls.find(w => w.sch.includes(sch)) ?? p.walls.find(w => w.sch.includes('STD')) ?? p.walls[0]; };
export const schName = (w: Wall) => w.sch.map(s => /^\d/.test(s) ? 'Sch ' + s : s).join(' / ');
export const fittingTitle = (t: Table) => t.name + (t.cls ? `, Class ${t.cls}` : '');
/** Rows for a pipe size: the size itself, or every reducer that starts with it ("2x1-1/2"). */
export const rowsFor = (t: Table, size: string) => Object.keys(t.rows).filter(k => k === size || k.startsWith(size + 'x'));
/** Entry id used for a table in the database, so favourites, search and verification all point at the same thing. */
export const tableEntryId = (setId: string, tableId: string) => `table-${setId}-${tableId}`;

/** The warning that belongs to this row of a table, if there is one. Shown above the figures, never only below. */
export const sizeNote = (t: Table, row: string): string | null => t.sizeNotes?.[row] ?? t.sizeNotes?.['*'] ?? null;
