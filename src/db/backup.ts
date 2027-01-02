/**
 * Backup and restore. One .zip: `data.json` holds only what the person made, `files/<id>` the documents they added.
 * Restore reads and checks the whole file first, then swaps the person's data in one transaction. If anything is wrong, nothing changes.
 */
import {strFromU8, strToU8, Zip, ZipPassThrough} from 'fflate';
import {all, files, now, one, today, tx, uid, type Stmt} from './client';
import {clearUnsettled, exclusive, settle, unsettle} from './files';
import {MIGRATIONS} from './schema';
import {changed, checkProblem} from './repo';
import {rebuildIndex} from './search';
import {refile, soundSpecs} from './specs';
import {dropSteps} from './drawings';
import {dropAll, storeFirst} from './unsaved';
import {openZip, type Entry} from './zip';
import {check} from '../domain/iso/edit';

const APP = 'refrigeration-field-reference', FORMAT = 1;
type Row = Record<string, string | number | null>;
const TABLES = ['manufacturer', 'equipment_model', 'stored_file', 'document', 'document_model', 'document_revision', 'document_page', 'source', 'spec_value', 'verification', 'favourite', 'recent', 'note', 'setting', 'job', 'drawing'] as const; // parents first
/** Tables the app did not always have. A backup from before then is whole without them. */
const SINCE: Partial<Record<Table, number>> = {source: 4, spec_value: 4, job: 4, drawing: 4};
/** A drawing the app can open, and of the kind its row says. */
const drawable = (r: Row) => check(String(r.body))?.kind === r.kind;
type Table = (typeof TABLES)[number]; type Data = Record<Table, Row[]>;
/** Which rows belong to the person. Content that ships with the app is never put in a backup. */
const MINE: Record<Table, string> = {
  manufacturer: "origin='user'", equipment_model: "origin='user'", stored_file: '1', document: "origin='user'",
  document_model: "document_id IN (SELECT id FROM document WHERE origin='user') OR model_id IN (SELECT id FROM equipment_model WHERE origin='user')",
  document_revision: 'file_id IS NOT NULL', document_page: 'revision_id IN (SELECT id FROM document_revision WHERE file_id IS NOT NULL)', source: "origin='user'", spec_value: "source_id IN (SELECT id FROM source WHERE origin='user')", verification: '1', favourite: '1', recent: '1', note: '1', setting: '1', job: '1', drawing: '1'};
/** App content the person's rows point at, in case a later version of the app no longer has it. */
const WITH_SPECS = "(SELECT x.model_id FROM spec_value x JOIN source o ON o.id=x.source_id WHERE o.origin='user')";
const AROUND = {
  equipment_type: "id IN (SELECT equipment_type_id FROM equipment_model WHERE origin='user') OR id IN (SELECT equipment_type_id FROM equipment_model WHERE id IN " + WITH_SPECS + ") OR id IN (SELECT equipment_type_id FROM document WHERE origin='user')",
  manufacturer: "origin='pack' AND (id IN (SELECT manufacturer_id FROM equipment_model WHERE origin='user') OR id IN (SELECT manufacturer_id FROM equipment_model WHERE id IN " + WITH_SPECS + ") OR id IN (SELECT manufacturer_id FROM document WHERE origin='user'))",
  equipment_model: "origin='pack' AND id IN " + WITH_SPECS} as const;
export type Counts = {notes: number; favourites: number; checks: number; makers: number; models: number; documents: number; files: number; /** left out when there are none */ jobs?: number; drawings?: number; specs?: number};
type Backup = {app: string; format: number; schema: number; created: string; withFiles: boolean; data: Data; around: Record<keyof typeof AROUND, Row[]>};
const count = (d: Data): Counts => ({notes: d.note.length, favourites: d.favourite.length, checks: d.verification.length, makers: d.manufacturer.length, models: d.equipment_model.length, documents: d.document.length, files: d.stored_file.length, jobs: d.job.length || undefined, drawings: d.drawing.length || undefined, specs: d.spec_value.length || undefined});
const hex = async (b: Uint8Array | ArrayBuffer) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b as BufferSource))].map(x => x.toString(16).padStart(2, '0')).join('');

export async function myCounts(): Promise<Counts & {bytes: number}> { return (await one(`SELECT (SELECT count(*) FROM note) AS notes,(SELECT count(*) FROM favourite) AS favourites,(SELECT count(*) FROM verification) AS checks,(SELECT count(*) FROM manufacturer WHERE origin='user') AS makers,(SELECT count(*) FROM equipment_model WHERE origin='user') AS models,(SELECT count(*) FROM document WHERE origin='user') AS documents,(SELECT count(*) FROM stored_file) AS files,(SELECT count(*) FROM job) AS jobs,(SELECT count(*) FROM drawing) AS drawings,(SELECT count(*) FROM spec_value x JOIN source o ON o.id=x.source_id WHERE o.origin='user') AS specs,(SELECT coalesce(sum(size),0) FROM stored_file) AS bytes`))!; }

// ---- making one
export async function makeBackup(withFiles: boolean, onStep: (s: string) => void = () => {}): Promise<{file: File; counts: Counts; /** documents whose file could not be read, so it is not in the backup */ missing: string[]}> {
  await storeFirst('No backup was made.'); const read = async (t: string, w: string) => all<Row>(`SELECT * FROM ${t} WHERE ${w} ORDER BY rowid`), data = {} as Data, around = {} as Backup['around'];
  for (const t of TABLES) data[t] = await read(t, MINE[t]); for (const t of ['equipment_type', 'manufacturer', 'equipment_model'] as const) around[t] = await read(t, AROUND[t]);
  const unread = data.drawing.filter(r => !drawable(r)); data.drawing = data.drawing.filter(r => !unread.includes(r)); // one that cannot be read would make the whole backup impossible to restore
  const parts: BlobPart[] = [], missing: string[] = unread.map(r => `drawing “${r.title}”`), head: Backup = {app: APP, format: FORMAT, schema: MIGRATIONS.length, created: now(), withFiles, data, around};
  let fail: Error | null = null, same: {bytes: Uint8Array; disk: Blob} | null = null;
  // A stored file goes into the zip unchanged, so the copy on disk is handed on and its bytes can be let go. Otherwise every manual would be in memory at once.
  const zip = new Zip((e, chunk) => { if (e) fail = e; else parts.push(same && chunk === same.bytes ? same.disk : chunk.slice() as unknown as BlobPart); });
  const put = (name: string, bytes: Uint8Array, disk?: Blob) => { same = disk ? {bytes, disk} : null; const f = new ZipPassThrough(name); zip.add(f); f.push(bytes, true); if (fail) throw fail; };
  put('data.json', strToU8(JSON.stringify(head)));
  if (withFiles) for (const [i, f] of data.stored_file.entries()) { onStep(`Adding file ${i + 1} of ${data.stored_file.length}`); // one at a time, so a big library does not fill the phone's memory
    try { const disk = await files.get(String(f.id)), b = new Uint8Array(await disk.arrayBuffer()); if (b.length !== f.size) throw new Error(); put(`files/${f.id}`, b, disk); } catch (e) { if (fail) throw e; missing.push(String(f.name)); } }
  zip.end(); if (fail) throw fail;
  return {file: new File(parts, `refrigeration-backup-${head.created.slice(0, 10)}.zip`, {type: 'application/zip'}), counts: count(data), missing};
}

const KINDS: [keyof Counts, string, string][] = [['drawings', 'drawing', 'drawings'], ['jobs', 'job', 'jobs'], ['notes', 'note', 'notes'], ['documents', 'document', 'documents'], ['specs', 'spec', 'specs'], ['models', 'model you added', 'models you added'], ['makers', 'maker you added', 'makers you added'], ['checks', 'check', 'checks'], ['favourites', 'favourite', 'favourites']];
/** What a restore would take away with nothing in the backup to put in its place, said in words. */
export const willGo = (backup: Counts, phone: Counts): string[] => KINDS.filter(([k]) => phone[k] && !backup[k]).map(([k, one, more]) => `This backup has no ${more}. The ${phone[k] === 1 ? one : `${phone[k]} ${more}`} on this phone will be removed.`);

// ---- reading one
export class BackupProblem extends Error {}
const no = (m: string): never => { throw new BackupProblem(m); };
const BROKEN = 'This backup is damaged or did not finish downloading. Nothing on this phone was changed.';
export type Opened = {created: string; counts: Counts; withFiles: boolean; /** files listed but not in the backup and not on this phone */ missing: number; apply: (onStep?: (s: string) => void) => Promise<void>};

/** Reads and checks a backup without changing anything. `apply` then does the restore. */
export async function openBackup(file: Blob): Promise<Opened> {
  const FOREIGN = 'That is not a backup from this app. Choose the .zip file this app made.';
  if (!file.size) no('That file is empty.'); if (file.size > 2e9) no('That file is too big for this phone to open.');
  const first = new Uint8Array(await file.slice(0, 2).arrayBuffer()); if (first[0] !== 0x50 || first[1] !== 0x4b) no(FOREIGN);
  let zip: Map<string, Entry>; try { zip = await openZip(file); } catch { return no(BROKEN); }
  const pull = async (name: string, most: number): Promise<Uint8Array | undefined> => { const e = zip.get(name); if (!e) return undefined; if (e.size > most) no(BROKEN); try { return await e.read(); } catch { return no(BROKEN); } };
  const raw = await pull('data.json', 5e8); if (!raw) return no(FOREIGN);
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
  const d = {} as Data; for (const t of TABLES) d[t] = rows(t, b.data?.[t] ?? (b.schema < (SINCE[t] ?? 0) ? [] : undefined));
  const around = {equipment_type: rows('equipment_type', b.around?.equipment_type), manufacturer: rows('manufacturer', b.around?.manufacturer), equipment_model: rows('equipment_model', b.around?.equipment_model ?? (b.schema < 4 ? [] : undefined))};
  if ([...d.manufacturer, ...d.equipment_model, ...d.document].some(r => r.origin !== 'user') || d.document_revision.some(r => r.file_id == null || r.asset_url != null)) no(BROKEN); // app content can never come in through a backup
  if (d.drawing.some(r => !drawable(r))) no(BROKEN);
  if (around.equipment_model.some(m => m.origin !== 'pack') || !soundSpecs(d as any, [...around.equipment_model, ...await all("SELECT id,manufacturer_id FROM equipment_model WHERE origin='pack'")] as any)) no(BROKEN);
  if (d.stored_file.some(f => !/^[\w-]{1,80}$/.test(String(f.id)))) no(BROKEN);
  if (typeof b.created !== 'string' || Number.isNaN(Date.parse(b.created))) no(BROKEN);

  // A check counts only if the app itself would have accepted it. A day's grace covers a phone in another time zone.
  const soon = new Date(Date.parse(today()) + 864e5).toISOString().slice(0, 10), latest = now();
  for (const v of d.verification) { const date = String(v.verified_on); if (checkProblem({status: v.status as 'verified', title: String(v.source_title ?? ''), locator: String(v.locator ?? ''), date: date === soon ? today() : date}) || Number.isNaN(Date.parse(String(v.created_at)))) no(BROKEN); if (String(v.created_at) > latest) v.created_at = latest; }

  // every file, against the fingerprint taken when it was added
  let missing = 0; const inside: string[] = [];
  for (const f of d.stored_file) { const name = `files/${f.id}`;
    if (zip.has(name)) { const bytes = await pull(name, Number(f.size)); if (!bytes || bytes.length !== f.size || await hex(bytes) !== f.sha256) no(BROKEN); inside.push(String(f.id)); }
    else { try { if ((await files.get(String(f.id))).size !== f.size) missing++; } catch { missing++; } } }

  const apply: Opened['apply'] = async (onStep = () => {}) => { await storeFirst('Nothing was restored, and nothing was changed.'); await exclusive(async () => { // never while a document is being added: the two would undo each other
    const fresh: string[] = [], rename = new Map<string, string>();
    try {
      const had = (await all<{id: string}>('SELECT id FROM stored_file')).map(x => x.id), old = new Set(had);
      for (const [i, id] of inside.entries()) { onStep(`Copying file ${i + 1} of ${inside.length}`); const x = (await pull(`files/${id}`, 2e9))!; if (old.has(id) && await same(id, x)) continue; // files first, rows second: a row never points at a file that is not there
        const at = old.has(id) ? uid() : id; if (at !== id) rename.set(id, at); // never write over a file this phone already has: if the restore fails, it must still be there
        fresh.push(at); await tx(unsettle([at])); await files.put(at, x.slice().buffer as ArrayBuffer); }
      const r = (v: string | number | null) => rename.get(String(v)) ?? v, mapped: Data = {...d, stored_file: d.stored_file.map(f => ({...f, id: r(f.id)})), document_revision: d.document_revision.map(x => ({...x, file_id: r(x.file_id)}))};
      const stmts = await statements(mapped, around), ids = mapped.stored_file.map(f => String(f.id)), going = had.filter(id => !ids.includes(id));
      onStep('Saving'); await tx([...stmts, ...settle(fresh), ...unsettle(going), dropSteps]);
    } catch (e) { await clearUnsettled().catch(() => {}); console.warn('restore', e); const m = String((e as Error)?.message ?? e);
      throw new BackupProblem(/not saving anything/.test(m) ? m : /storage|quota|space/i.test(m) ? 'There is not enough free space on this phone. Nothing was changed.' : 'This backup does not fit together, so it was not used. Nothing on this phone was changed.'); }
    dropAll(); await clearUnsettled().catch(() => {}); changed();
  }); };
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
  const shipped = new Set(models.map(m => m.id)), extraModels = around.equipment_model.filter(m => !shipped.has(String(m.id))).map(m => ({...m, manufacturer_id: M(m.manufacturer_id)}) as Row).filter(m => { const t = byModel.get(key(m.manufacturer_id, m.model)); if (t) md.set(String(m.id), t); return !t; }); // a model the app has dropped since, still needed by a spec
  const ref = (r: string) => { const [k, ...x] = r.split(':'), id = x.join(':'); return k === 'maker' && mk.has(id) ? `maker:${mk.get(id)}` : k === 'model' && md.has(id) ? `model:${md.get(id)}` : r; };
  for (const t of ['verification', 'favourite', 'recent', 'note', 'setting', 'drawing', 'job']) s.push([`DELETE FROM ${t}`]);
  s.push(["DELETE FROM spec_value WHERE source_id IN (SELECT id FROM source WHERE origin='user')"], ["DELETE FROM source WHERE origin='user'"]);
  s.push(["DELETE FROM document WHERE origin='user'"], ['DELETE FROM document_revision WHERE file_id IS NOT NULL'], ['DELETE FROM stored_file'], ["DELETE FROM equipment_model WHERE origin='user'"], ["DELETE FROM manufacturer WHERE origin='user'"]);
  for (const t of around.equipment_type) s.push(put('equipment_type', t, 'OR IGNORE')); for (const m of [...extra, ...own]) s.push(put('manufacturer', m)); for (const m of [...extraModels, ...ownModels]) s.push(put('equipment_model', m));
  for (const f of d.stored_file) s.push(put('stored_file', f)); for (const x of d.document) s.push(put('document', {...x, manufacturer_id: M(x.manufacturer_id)}));
  for (const x of d.document_model) { const m = md.get(String(x.model_id)) ?? x.model_id; s.push([`INSERT OR IGNORE INTO document_model(document_id,model_id) SELECT ?1,?2 WHERE EXISTS(SELECT 1 FROM document WHERE id=?1) AND EXISTS(SELECT 1 FROM equipment_model WHERE id=?2)`, [x.document_id, m]]); }
  for (const x of d.document_revision) s.push(put('document_revision', x)); for (const x of d.document_page) s.push(put('document_page', x));
  const docs = new Set([...d.document.map(x => x.id), ...(await all<{id: string}>("SELECT id FROM document WHERE origin='pack'")).map(x => x.id)]);
  const checks = d.verification.map(x => ({...x})), from = new Map(d.source.map(x => [x.id, x]));
  for (const x of d.source) s.push(put('source', {...x, document_id: docs.has(x.document_id ?? '') ? x.document_id : null}));
  for (const x of d.spec_value) s.push(put('spec_value', refile(x, from.get(x.source_id)!, md.get(String(x.model_id)) ?? String(x.model_id), checks)));
  for (const x of checks) s.push(put('verification', {...x, document_id: docs.has(x.document_id ?? '') ? x.document_id : null}));
  for (const t of ['favourite', 'recent'] as const) for (const x of d[t]) s.push(put(t, {...x, ref: ref(String(x.ref))}, 'OR IGNORE'));
  for (const x of d.note) s.push(put('note', {...x, ref: ref(String(x.ref ?? ''))})); for (const x of d.setting) s.push(put('setting', x));
  for (const t of ['job', 'drawing'] as const) for (const x of d[t]) s.push(put(t, x));
  s.push(["DELETE FROM verification WHERE target LIKE 'spec:%' AND substr(target,6) NOT IN (SELECT id FROM spec_value)"]);
  return [...s, ...rebuildIndex()];
}

/** Hands the file to the phone: the share sheet where there is one (Save to Files, AirDrop, Mail), otherwise a download. Must run straight from a tap. */
export async function handOver(file: File): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (navigator.canShare?.({files: [file]})) { try { await navigator.share({files: [file]}); return 'shared'; } catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled'; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return 'downloaded';
}
