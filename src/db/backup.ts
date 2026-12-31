/**
 * Backup and restore. One .zip: `data.json` holds only what the person made, `files/<id>` the documents they added.
 * Restore reads and checks the whole file first, then swaps the person's data in one transaction. If anything is wrong, nothing changes.
 */
import {strFromU8, strToU8, unzipSync, Zip, ZipPassThrough, type UnzipFileInfo} from 'fflate';
import {all, files, now, one, tx, type Stmt} from './client';
import {MIGRATIONS} from './schema';
import {changed} from './repo';
import {rebuildIndex} from './search';

const APP = 'refrigeration-field-reference', FORMAT = 1;
type Row = Record<string, string | number | null>;
const TABLES = ['manufacturer', 'equipment_model', 'stored_file', 'document', 'document_model', 'document_revision', 'document_page', 'verification', 'favourite', 'recent', 'note', 'setting'] as const; // parents first
type Table = (typeof TABLES)[number]; type Data = Record<Table, Row[]>;
/** Which rows belong to the person. Content that ships with the app is never put in a backup. */
const MINE: Record<Table, string> = {
  manufacturer: "origin='user'", equipment_model: "origin='user'", stored_file: '1', document: "origin='user'",
  document_model: "document_id IN (SELECT id FROM document WHERE origin='user') OR model_id IN (SELECT id FROM equipment_model WHERE origin='user')",
  document_revision: 'file_id IS NOT NULL', document_page: 'revision_id IN (SELECT id FROM document_revision WHERE file_id IS NOT NULL)', verification: '1', favourite: '1', recent: '1', note: '1', setting: '1'};
/** App content the person's rows point at, in case a later version of the app no longer has it. */
const AROUND = {
  equipment_type: "id IN (SELECT equipment_type_id FROM equipment_model WHERE origin='user') OR id IN (SELECT equipment_type_id FROM document WHERE origin='user')",
  manufacturer: "origin='pack' AND (id IN (SELECT manufacturer_id FROM equipment_model WHERE origin='user') OR id IN (SELECT manufacturer_id FROM document WHERE origin='user'))"} as const;
export type Counts = {notes: number; favourites: number; checks: number; makers: number; models: number; documents: number; files: number};
type Backup = {app: string; format: number; schema: number; created: string; withFiles: boolean; data: Data; around: Record<keyof typeof AROUND, Row[]>};
const count = (d: Data): Counts => ({notes: d.note.length, favourites: d.favourite.length, checks: d.verification.length, makers: d.manufacturer.length, models: d.equipment_model.length, documents: d.document.length, files: d.stored_file.length});
const hex = async (b: Uint8Array | ArrayBuffer) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b as BufferSource))].map(x => x.toString(16).padStart(2, '0')).join('');

export async function myCounts(): Promise<Counts & {bytes: number}> { return (await one(`SELECT (SELECT count(*) FROM note) AS notes,(SELECT count(*) FROM favourite) AS favourites,(SELECT count(*) FROM verification) AS checks,(SELECT count(*) FROM manufacturer WHERE origin='user') AS makers,(SELECT count(*) FROM equipment_model WHERE origin='user') AS models,(SELECT count(*) FROM document WHERE origin='user') AS documents,(SELECT count(*) FROM stored_file) AS files,(SELECT coalesce(sum(size),0) FROM stored_file) AS bytes`))!; }

// ---- making one
export async function makeBackup(withFiles: boolean, onStep: (s: string) => void = () => {}): Promise<{file: File; counts: Counts; /** documents whose file could not be read, so it is not in the backup */ missing: string[]}> {
  const read = async (t: string, w: string) => all<Row>(`SELECT * FROM ${t} WHERE ${w} ORDER BY rowid`), data = {} as Data, around = {} as Backup['around'];
  for (const t of TABLES) data[t] = await read(t, MINE[t]); for (const t of ['equipment_type', 'manufacturer'] as const) around[t] = await read(t, AROUND[t]);
  const parts: BlobPart[] = [], missing: string[] = [], head: Backup = {app: APP, format: FORMAT, schema: MIGRATIONS.length, created: now(), withFiles, data, around};
  let fail: Error | null = null; const zip = new Zip((e, chunk) => { if (e) fail = e; else parts.push(chunk.slice() as unknown as BlobPart); });
  const put = (name: string, bytes: Uint8Array) => { const f = new ZipPassThrough(name); zip.add(f); f.push(bytes, true); if (fail) throw fail; };
  put('data.json', strToU8(JSON.stringify(head)));
  if (withFiles) for (const [i, f] of data.stored_file.entries()) { onStep(`Adding file ${i + 1} of ${data.stored_file.length}`); // one at a time, so a big library does not fill the phone's memory
    try { const b = new Uint8Array(await (await files.get(String(f.id))).arrayBuffer()); if (b.length !== f.size) throw new Error(); put(`files/${f.id}`, b); } catch (e) { if (fail) throw e; missing.push(String(f.name)); } }
  zip.end(); if (fail) throw fail;
  return {file: new File(parts, `refrigeration-backup-${head.created.slice(0, 10)}.zip`, {type: 'application/zip'}), counts: count(data), missing};
}

// ---- reading one
export class BackupProblem extends Error {}
const no = (m: string): never => { throw new BackupProblem(m); };
const BROKEN = 'This backup is damaged or did not finish downloading. Nothing on this phone was changed.';
export type Opened = {created: string; counts: Counts; withFiles: boolean; /** files listed but not in the backup and not on this phone */ missing: number; apply: (onStep?: (s: string) => void) => Promise<void>};

/** Reads and checks a backup without changing anything. `apply` then does the restore. */
export async function openBackup(file: Blob): Promise<Opened> {
  const FOREIGN = 'That is not a backup from this app. Choose the .zip file this app made.';
  if (!file.size) no('That file is empty.'); if (file.size > 2e9) no('That file is too big for this phone to open.');
  const zip = new Uint8Array(await file.arrayBuffer()); if (zip[0] !== 0x50 || zip[1] !== 0x4b) no(FOREIGN);
  const sizes = new Map<string, number>();
  const pull = (name: string): Uint8Array | undefined => { try { return unzipSync(zip, {filter: (f: UnzipFileInfo) => { sizes.set(f.name, f.originalSize); return f.name === name && f.originalSize <= 1e9; }})[name]; } catch { return no(BROKEN); } };
  const raw = pull('data.json'); if (!raw) return no(FOREIGN);
  let b: Backup; try { b = JSON.parse(strFromU8(raw)); } catch { return no(BROKEN); }
  if (!b || typeof b !== 'object' || b.app !== APP) no(FOREIGN);
  if (!Number.isInteger(b.format) || !Number.isInteger(b.schema)) no(BROKEN);
  if (b.format > FORMAT || b.schema > MIGRATIONS.length) no('This backup was made by a newer version of the app. Update the app on this phone first, then restore it.');

  // every table, column and value
  const cols: Record<string, Map<string, {type: string; must: boolean}>> = {};
  for (const t of [...TABLES, 'equipment_type']) cols[t] = new Map((await all<{name: string; type: string; notnull: number; dflt_value: string | null; pk: number}>(`SELECT name,type,"notnull",dflt_value,pk FROM pragma_table_info('${t}')`)).map(c => [c.name, {type: c.type, must: !!c.pk || (!!c.notnull && c.dflt_value == null)}]));
  const rows = (t: string, x: unknown): Row[] => { if (!Array.isArray(x)) return no(BROKEN);
    for (const r of x) { if (!r || typeof r !== 'object' || Array.isArray(r)) no(BROKEN); for (const [k, v] of Object.entries(r)) { const c = cols[t].get(k); if (!c || (v !== null && typeof v !== (c.type === 'INTEGER' ? 'number' : 'string')) || (typeof v === 'number' && !Number.isSafeInteger(v))) no(BROKEN); } for (const [k, c] of cols[t]) if (c.must && (r as Row)[k] == null) no(BROKEN); }
    return x as Row[]; };
  const d = {} as Data; for (const t of TABLES) d[t] = rows(t, b.data?.[t]);
  const around = {equipment_type: rows('equipment_type', b.around?.equipment_type), manufacturer: rows('manufacturer', b.around?.manufacturer)};
  if ([...d.manufacturer, ...d.equipment_model, ...d.document].some(r => r.origin !== 'user') || d.document_revision.some(r => r.file_id == null || r.asset_url != null)) no(BROKEN); // app content can never come in through a backup
  if (d.stored_file.some(f => !/^[\w-]{1,80}$/.test(String(f.id)))) no(BROKEN);
  if (typeof b.created !== 'string' || Number.isNaN(Date.parse(b.created))) no(BROKEN);

  // every file, against the fingerprint taken when it was added
  let missing = 0; const inside: string[] = [];
  for (const f of d.stored_file) { const name = `files/${f.id}`;
    if (sizes.has(name)) { const bytes = pull(name); if (!bytes || bytes.length !== f.size || await hex(bytes) !== f.sha256) no(BROKEN); inside.push(String(f.id)); }
    else { try { if ((await files.get(String(f.id))).size !== f.size) missing++; } catch { missing++; } } }

  const apply: Opened['apply'] = async (onStep = () => {}) => {
    const stmts = await statements(d, around), had = await all<{id: string}>('SELECT id FROM stored_file'), hadIds = new Set(had.map(x => x.id)); // files first, rows second: a row never points at a file that is not there
    try { for (const [i, id] of inside.entries()) { onStep(`Copying file ${i + 1} of ${inside.length}`); const x = pull(`files/${id}`)!; if (!hadIds.has(id) || !await same(id, x)) await files.put(id, x.slice().buffer as ArrayBuffer); } onStep('Saving'); await tx(stmts); }
    catch (e) { await files.dropAllExcept([...hadIds]).catch(() => {}); console.warn('restore', e); throw new BackupProblem(/storage|quota|space/i.test(String(e)) ? 'There is not enough free space on this phone. Nothing was changed.' : 'This backup does not fit together, so it was not used. Nothing on this phone was changed.'); }
    await files.dropAllExcept(d.stored_file.map(f => String(f.id))).catch(() => {}); changed();
  };
  return {created: b.created, counts: count(d), withFiles: b.withFiles === true, missing, apply};
}
async function same(id: string, x: Uint8Array) { try { const f = await files.get(id); return f.size === x.length && await hex(await f.arrayBuffer()) === await hex(x); } catch { return false; } }

/** Everything the person has now is replaced by what is in the backup. */
async function statements(d: Data, around: Backup['around']): Promise<Stmt[]> {
  const put = (t: string, r: Row, or = ''): Stmt => { const k = Object.keys(r); return [`INSERT ${or} INTO ${t}(${k}) VALUES(${k.map(() => '?')})`, Object.values(r)]; }, low = (s: unknown) => String(s).replace(/[A-Z]/g, c => c.toLowerCase());
  const makers = await all<{id: string; name: string}>("SELECT id,name FROM manufacturer WHERE origin='pack'"), models = await all<{id: string; manufacturer_id: string; model: string}>("SELECT id,manufacturer_id,model FROM equipment_model WHERE origin='pack'");
  // The app may ship today what the person had to add back then. Theirs is folded into it, and everything filed under theirs follows.
  const mk = new Map<string, string>(), md = new Map<string, string>(), byName = new Map(makers.map(m => [low(m.name), m.id])), ids = new Set(makers.map(m => m.id)), s: Stmt[] = [['PRAGMA defer_foreign_keys = ON']];
  const extra = around.manufacturer.filter(m => !ids.has(String(m.id)) && !(byName.has(low(m.name)) && mk.set(String(m.id), byName.get(low(m.name))!)));
  const own = d.manufacturer.filter(m => !(byName.has(low(m.name)) && mk.set(String(m.id), byName.get(low(m.name))!)));
  const M = (id: string | number | null) => id == null ? null : mk.get(String(id)) ?? id, key = (m: unknown, x: unknown) => m + '\u0000' + x, byModel = new Map(models.map(m => [key(m.manufacturer_id, m.model), m.id]));
  const ownModels = d.equipment_model.map(m => ({...m, manufacturer_id: M(m.manufacturer_id)})).filter(m => { const t = byModel.get(key(m.manufacturer_id, (m as Row).model)); if (t) md.set(String((m as Row).id), t); return !t; }) as Row[];
  const ref = (r: string) => { const [k, ...x] = r.split(':'), id = x.join(':'); return k === 'maker' && mk.has(id) ? `maker:${mk.get(id)}` : k === 'model' && md.has(id) ? `model:${md.get(id)}` : r; };
  for (const t of ['verification', 'favourite', 'recent', 'note', 'setting']) s.push([`DELETE FROM ${t}`]);
  s.push(["DELETE FROM document WHERE origin='user'"], ['DELETE FROM document_revision WHERE file_id IS NOT NULL'], ['DELETE FROM stored_file'], ["DELETE FROM equipment_model WHERE origin='user'"], ["DELETE FROM manufacturer WHERE origin='user'"]);
  for (const t of around.equipment_type) s.push(put('equipment_type', t, 'OR IGNORE')); for (const m of [...extra, ...own]) s.push(put('manufacturer', m)); for (const m of ownModels) s.push(put('equipment_model', m));
  for (const f of d.stored_file) s.push(put('stored_file', f)); for (const x of d.document) s.push(put('document', {...x, manufacturer_id: M(x.manufacturer_id)}));
  for (const x of d.document_model) { const m = md.get(String(x.model_id)) ?? x.model_id; s.push([`INSERT OR IGNORE INTO document_model(document_id,model_id) SELECT ?1,?2 WHERE EXISTS(SELECT 1 FROM document WHERE id=?1) AND EXISTS(SELECT 1 FROM equipment_model WHERE id=?2)`, [x.document_id, m]]); }
  for (const x of d.document_revision) s.push(put('document_revision', x)); for (const x of d.document_page) s.push(put('document_page', x));
  const docs = new Set([...d.document.map(x => x.id), ...(await all<{id: string}>("SELECT id FROM document WHERE origin='pack'")).map(x => x.id)]);
  for (const x of d.verification) s.push(put('verification', {...x, document_id: docs.has(x.document_id ?? '') ? x.document_id : null}));
  for (const t of ['favourite', 'recent'] as const) for (const x of d[t]) s.push(put(t, {...x, ref: ref(String(x.ref))}, 'OR IGNORE'));
  for (const x of d.note) s.push(put('note', {...x, ref: ref(String(x.ref ?? ''))})); for (const x of d.setting) s.push(put('setting', x));
  return [...s, ...rebuildIndex()];
}

/** Hands the file to the phone: the share sheet where there is one (Save to Files, AirDrop, Mail), otherwise a download. Must run straight from a tap. */
export async function handOver(file: File): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (navigator.canShare?.({files: [file]})) { try { await navigator.share({files: [file]}); return 'shared'; } catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled'; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return 'downloaded';
}
