/**
 * Makers, models, documents and their revisions.
 *
 * Rules kept here, whatever screen is asking:
 *   - A file is saved and proved readable BEFORE any row points at it. If anything fails, nothing is left behind.
 *   - A document has exactly one current revision. Replacing it marks the old one superseded; it is never removed on its own.
 *   - Makers never mix: a document can only be linked to models of its own maker.
 *   - Content shipped with the app cannot be edited or deleted here, because an update would bring it back.
 * A stored file's name on disk is its stored_file.id.
 */
import {all, one, tx, files, now, uid, type Stmt} from './client';
import {DOC_TYPES, type DocType} from './types';
import {changed} from './repo';
import {reindexDocument} from './search';
import {FileProblem, MAX_BYTES, MIMES, openDoc, plain, sniff, type OpenDoc} from '../domain/pdf';

export type DocInput = {title: string; type: DocType; maker: string | null; equipmentType: string | null; models: string[]; docNumber: string};
export type RevInput = {revision: string; pubDate: string};
export type ImportOpts = {onStep?: (what: string) => void; signal?: AbortSignal; /** tests pass their own reader */ open?: (f: Blob, mime: string) => Promise<OpenDoc>};
export type DocFilter = {maker?: string; equipmentType?: string; model?: string; type?: string; words?: string};
export type DocRow = {id: string; title: string; doc_type: DocType; doc_number: string; manufacturer_id: string | null; maker: string | null; equipment_type_id: string | null; equipment_type: string | null; origin: 'pack' | 'user'; is_sample: number; updated_at: string; revision: string; pub_date: string; text_state: 'none' | 'indexed' | 'no-text'; revisions: number};
export type RevRow = {id: string; document_id: string; revision: string; pub_date: string; state: 'current' | 'superseded'; file_id: string | null; asset_url: string | null; pages: number | null; text_state: 'none' | 'indexed' | 'no-text'; added_at: string; mime: string; size: number | null; file_name: string | null; text_pages: number};
export type MakerRow = {id: string; name: string; note: string; origin: 'pack' | 'user'; is_sample: number; models: number; documents: number};
export type ModelRow = {id: string; manufacturer_id: string; maker: string; equipment_type_id: string; equipment_type: string; series: string; model: string; note: string; origin: 'pack' | 'user'; is_sample: number; documents: number};
export type SpecRow = {id: string; name: string; value: string; unit: string; conditions: string; locator: string; status: string; check_lapsed: number; source: string; publisher: string; doc_number: string; source_revision: string; pub_date: string; document_id: string | null};
/** One line for the search index. The first row describes the document; the rest are one per page of the current revision. */
export type SearchRow = {ref: string; grp: 'document'; route: string; sub: string; title: string; keywords: string; body: string; page: number | null};

const rule = (m: string) => new FileProblem('rule', m);
const need = (v: string, m: string) => { const t = v.trim(); if (!t) throw rule(m); return t; };
export const revName = (r: string) => !r ? 'No revision marked' : /^(rev|edition|issue|version)/i.test(r) ? r : 'Rev ' + r;
export const docRoute = (id: string, rev?: string, page?: number) => { const q = new URLSearchParams(); if (rev) q.set('rev', rev); if (page) q.set('page', String(page)); const s = q.toString(); return `#/doc/${encodeURIComponent(id)}${s ? '?' + s : ''}`; };

/** One change at a time, so clearing up after one import can never remove the file another is saving. */
let last: Promise<unknown> = Promise.resolve();
const lock = <T>(f: () => Promise<T>): Promise<T> => { const p = last.then(f, f); last = p.catch(() => {}); return p; };
/** Removes any stored file no row points at. */
const sweep = async () => { const keep = await all<{id: string}>('SELECT id FROM stored_file'); await files.dropAllExcept(keep.map(r => r.id)); };

// ---- reading
const DOC = `SELECT d.*, m.name AS maker, t.name AS equipment_type, r.revision, r.pub_date, r.text_state, (SELECT count(*) FROM document_revision x WHERE x.document_id = d.id) AS revisions
  FROM document d LEFT JOIN manufacturer m ON m.id = d.manufacturer_id LEFT JOIN equipment_type t ON t.id = d.equipment_type_id LEFT JOIN document_revision r ON r.document_id = d.id AND r.state = 'current'`;
/** All filters apply together. Words must all appear in the title or document number. */
export function listDocuments(f: DocFilter = {}): Promise<DocRow[]> {
  const w: string[] = [], p: string[] = [];
  if (f.maker) { w.push('d.manufacturer_id = ?'); p.push(f.maker); }
  if (f.equipmentType) { w.push('(d.equipment_type_id = ? OR EXISTS(SELECT 1 FROM document_model x JOIN equipment_model e ON e.id = x.model_id WHERE x.document_id = d.id AND e.equipment_type_id = ?))'); p.push(f.equipmentType, f.equipmentType); }
  if (f.model) { w.push('EXISTS(SELECT 1 FROM document_model x WHERE x.document_id = d.id AND x.model_id = ?)'); p.push(f.model); }
  if (f.type) { w.push('d.doc_type = ?'); p.push(f.type); }
  for (const word of (f.words ?? '').trim().split(/\s+/).filter(Boolean)) { w.push(`(d.title || ' ' || d.doc_number) LIKE ? ESCAPE '\\'`); p.push('%' + word.replace(/[\\%_]/g, '\\$&') + '%'); }
  return all(`${DOC} ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY d.is_sample, d.title COLLATE NOCASE`, p);
}
export const getDocument = (id: string) => one<DocRow>(`${DOC} WHERE d.id = ?`, [id]);
export const documentModels = (id: string) => all<ModelRow>(`${MODEL} WHERE e.id IN (SELECT model_id FROM document_model WHERE document_id = ?) ORDER BY e.model COLLATE NOCASE`, [id]);
/** Current first, then the most recently added. */
export const listRevisions = (documentId: string) => all<RevRow>(`SELECT r.*, coalesce(f.mime, 'application/pdf') AS mime, f.size, f.name AS file_name, (SELECT count(*) FROM document_page p WHERE p.revision_id = r.id AND length(trim(p.body)) > 0) AS text_pages
  FROM document_revision r LEFT JOIN stored_file f ON f.id = r.file_id WHERE r.document_id = ? ORDER BY r.state = 'current' DESC, r.pub_date DESC, r.added_at DESC`, [documentId]);
export async function revisionFile(r: Pick<RevRow, 'file_id' | 'asset_url'>): Promise<Blob> {
  try {
    if (r.file_id) return await files.get(r.file_id);
    const res = await fetch(new URL(r.asset_url!, document.baseURI)); if (!res.ok) throw new Error(); return await res.blob();
  } catch { throw new FileProblem('missing', r.file_id ? 'The file for this document is no longer on this phone. Its details are still here. Add the file again as a new revision, or restore a backup.' : 'This sample is not stored on this phone yet. Open the app once with internet, then try again.'); }
}
const MAKER = `SELECT m.*, (SELECT count(*) FROM equipment_model e WHERE e.manufacturer_id = m.id) AS models, (SELECT count(*) FROM document d WHERE d.manufacturer_id = m.id) AS documents FROM manufacturer m`;
export const listMakers = () => all<MakerRow>(`${MAKER} ORDER BY m.is_sample, m.name COLLATE NOCASE`);
export const getMaker = (id: string) => one<MakerRow>(`${MAKER} WHERE m.id = ?`, [id]);
const MODEL = `SELECT e.*, m.name AS maker, t.name AS equipment_type, (SELECT count(*) FROM document_model x WHERE x.model_id = e.id) AS documents FROM equipment_model e JOIN manufacturer m ON m.id = e.manufacturer_id JOIN equipment_type t ON t.id = e.equipment_type_id`;
export const listModels = (maker?: string) => all<ModelRow>(`${MODEL} ${maker ? 'WHERE e.manufacturer_id = ?' : ''} ORDER BY t.sort, t.name, e.series COLLATE NOCASE, e.model COLLATE NOCASE`, maker ? [maker] : []);
export const getModel = (id: string) => one<ModelRow>(`${MODEL} WHERE e.id = ?`, [id]);
export const listEquipmentTypes = () => all<{id: string; name: string}>('SELECT id, name FROM equipment_type ORDER BY sort, name');
/** Published values for ONE model. Never merged with another maker's or another model's. */
export const listSpecs = (model: string) => all<SpecRow>(`SELECT s.id, s.name, s.value, s.unit, s.conditions, s.locator, CASE WHEN v.content_hash = s.content_hash THEN v.status ELSE s.base_status END AS status,
  CASE WHEN v.id IS NOT NULL AND v.content_hash <> s.content_hash THEN 1 ELSE 0 END AS check_lapsed, o.title AS source, o.publisher, o.doc_number, o.revision AS source_revision, o.pub_date, o.document_id
  FROM spec_value s JOIN source o ON o.id = s.source_id LEFT JOIN verification v ON v.id = (SELECT id FROM verification WHERE target = 'spec:' || s.id ORDER BY created_at DESC, rowid DESC LIMIT 1) WHERE s.model_id = ? ORDER BY s.name COLLATE NOCASE`, [model]);

// ---- search
export async function documentSearchRows(documentId: string): Promise<SearchRow[]> {
  const d = await getDocument(documentId); if (!d) return [];
  const models = await documentModels(documentId), r = await one<{id: string; revision: string}>(`SELECT id, revision FROM document_revision WHERE document_id = ? AND state = 'current'`, [documentId]);
  const ref = 'doc:' + d.id, sub = [DOC_TYPES[d.doc_type], d.maker, r && r.revision ? revName(r.revision) : '', d.is_sample ? 'Sample' : ''].filter(Boolean).join(' · ');
  const rows: SearchRow[] = [{ref, grp: 'document', route: docRoute(d.id), sub, title: d.title, keywords: [d.doc_number, d.maker, d.equipment_type, DOC_TYPES[d.doc_type], ...models.flatMap(m => [m.series, m.model])].filter(Boolean).join(' '), body: '', page: null}];
  // Only the current revision's words are searchable, so a search never lands on out-of-date instructions.
  if (r) for (const p of await all<{page: number; body: string}>('SELECT page, body FROM document_page WHERE revision_id = ? AND length(trim(body)) > 0 ORDER BY page', [r.id])) rows.push({ref, grp: 'document', route: docRoute(d.id, r.id, p.page), sub: `Page ${p.page} · ${sub}`, title: d.title, keywords: '', body: p.body, page: p.page});
  return rows;
}
/** Called once a revision's text is saved. The document is already safe by then, so a search problem is not allowed to undo it. */
export async function onDocumentIndexed(revisionId: string) {
  const r = await one<{document_id: string}>('SELECT document_id FROM document_revision WHERE id = ?', [revisionId]); if (r) await refresh(r.document_id);
}
const refresh = async (documentId: string) => { try { await reindexDocument(documentId); } catch (e) { console.error('Search index not updated', e); } changed(); };

// ---- adding
const hex = async (b: ArrayBuffer) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
/** Real words, not the odd stray letter a scanner leaves behind. */
const hasWords = (t: string[]) => t.some(s => /\p{L}{3,}/u.test(s));

type Checked = {rows: (revisionId: string) => Stmt[]; textState: 'indexed' | 'no-text'; fileId: string; pages: number};
/** Save the file, prove it reads back and opens, take its words, then hand over to `write` for a single all-or-nothing change. */
async function importFile(file: Blob & {name?: string}, o: ImportOpts, write: (c: Checked) => Promise<Stmt[]>) {
  const step = o.onStep ?? (() => {}), stop = () => { if (o.signal?.aborted) throw new FileProblem('cancelled', 'Stopped. Nothing was saved.'); };
  if (!file.size) throw new FileProblem('damaged', 'That file is empty. If it is kept in iCloud, open it once in the Files app so it downloads, then try again.');
  if (file.size > MAX_BYTES) throw new FileProblem('too-big', `That file is ${Math.round(file.size / 1e6)} MB. The most this app can take is ${MAX_BYTES / 1e6} MB, because larger files can shut the app down. Split it into parts, or save only the chapters you need.`);
  step('Reading the file'); let mime: string, sha: string; let put = false; const id = uid(), name = file.name || 'document', size = file.size;
  try {
    const bytes = await file.arrayBuffer(), kind = sniff(new Uint8Array(bytes, 0, Math.min(1024, bytes.byteLength)));
    if (kind === 'image/heic') throw new FileProblem('wrong-type', 'That is an iPhone HEIC photo, which cannot be stored here. Take a screenshot of it and add that, or in Settings › Camera › Formats choose Most Compatible and take it again.');
    if (!kind) throw new FileProblem('wrong-type', 'That is not a PDF, PNG or JPG file. Save or print it to PDF first, then add that.');
    mime = kind; sha = await hex(bytes);
    const twin = await one<{title: string; revision: string}>('SELECT d.title, r.revision FROM stored_file f JOIN document_revision r ON r.file_id = f.id JOIN document d ON d.id = r.document_id WHERE f.sha256 = ?', [sha]);
    if (twin) throw rule(`This exact file is already in your library as “${twin.title}” (${revName(twin.revision)}).`);
    stop(); step('Saving the file'); put = true; await files.put(id, bytes);
    const saved = await files.get(id); if (saved.size !== size || await hex(await saved.arrayBuffer()) !== sha) throw new FileProblem('storage', 'The file did not save correctly. Free up some space on the phone and try again.');
    stop(); step('Checking that it opens'); const doc = await (o.open ?? openDoc)(saved, mime), text: string[] = [];
    try { for (let n = 1; n <= doc.pages; n++) { stop(); if (mime === MIMES.pdf) step(`Reading page ${n} of ${doc.pages}`); let t = ''; try { t = await doc.text(n); } catch { /* one unreadable page must not lose the whole manual; it just cannot be searched */ } text.push(t); } } finally { doc.close(); }
    stop(); step('Finishing'); const words = hasWords(text), pages = doc.pages;
    await tx(await write({fileId: id, pages, textState: words ? 'indexed' : 'no-text', rows: rev => words ? text.flatMap((t, i): Stmt[] => t ? [['INSERT INTO document_page(revision_id,page,body) VALUES(?,?,?)', [rev, i + 1, t]]] : []) : []})
      .then(s => [['INSERT INTO stored_file(id,name,mime,size,sha256,added_at) VALUES(?,?,?,?,?,?)', [id, name, mime, size, sha, now()]] as Stmt, ...s]));
  } catch (e) { if (put) await sweep().catch(() => {}); throw plain(e); }
}
function checkRev(r: RevInput): RevInput {
  const pubDate = r.pubDate.trim(), m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(pubDate), mo = m?.[2] ? +m[2] : 1, day = m?.[3] ? +m[3] : 1;
  if (pubDate && (!m || mo < 1 || mo > 12 || day < 1 || day > new Date(Date.UTC(+m[1], mo, 0)).getUTCDate())) throw rule('Write the publication date as a year, year-month or full date, like 2019, 2019-06 or 2019-06-15.');
  return {revision: r.revision.trim().replace(/^rev(ision)?[.:\s]+/i, ''), pubDate};
}
async function checkDoc(d: DocInput): Promise<DocInput> {
  const title = need(d.title, 'Give the document a title.'); if (!(d.type in DOC_TYPES)) throw rule('Choose what type of document this is.');
  const models = [...new Set(d.models)];
  if (models.length) { const ok = await all<{id: string}>(`SELECT id FROM equipment_model WHERE manufacturer_id = ? AND id IN (${models.map(() => '?').join()})`, [d.maker, ...models]); if (ok.length !== models.length) throw rule('A document can only be linked to models from its own maker.'); }
  return {...d, title, models, maker: d.maker || null, equipmentType: d.equipmentType || null, docNumber: d.docNumber.trim()};
}
const link = (id: string, models: string[]): Stmt[] => models.map(m => ['INSERT INTO document_model(document_id,model_id) VALUES(?,?)', [id, m]]);
const insertRev = (id: string, doc: string, r: RevInput, state: 'current' | 'superseded', c: Checked): Stmt[] => [['INSERT INTO document_revision(id,document_id,revision,pub_date,state,file_id,pages,text_state,added_at) VALUES(?,?,?,?,?,?,?,?,?)', [id, doc, r.revision, r.pubDate, state, c.fileId, c.pages, c.textState, now()]], ...c.rows(id)];

/** The first file of a new document is always its current revision. */
export const addDocument = (input: DocInput, r: RevInput, file: Blob & {name?: string}, o: ImportOpts = {}) => lock(async () => {
  const d = await checkDoc(input), rev = checkRev(r), id = uid(), revId = uid();
  await importFile(file, o, async c => [['INSERT INTO document(id,title,doc_type,manufacturer_id,equipment_type_id,doc_number,origin,updated_at) VALUES(?,?,?,?,?,?,?,?)', [id, d.title, d.type, d.maker, d.equipmentType, d.docNumber, 'user', now()]], ...link(id, d.models), ...insertRev(revId, id, rev, 'current', c)]);
  await onDocumentIndexed(revId); return {documentId: id, revisionId: revId};
});
async function own(id: string) { const d = await getDocument(id); if (!d) throw rule('That document is no longer in the library.'); if (d.origin !== 'user') throw rule('This is a sample that comes with the app, so it cannot be changed. Add your own document instead.'); return d; }
async function freeName(doc: string, revision: string, except = '') { if (await one('SELECT 1 FROM document_revision WHERE document_id = ? AND id <> ? AND lower(revision) = lower(?)', [doc, except, revision])) throw rule(revision ? `${revName(revision)} is already saved for this document.` : 'This document already has a file with no revision marked. Enter a revision letter, number or date so the two can be told apart.'); }
/** `older`: file it as superseded and leave the current revision alone. Otherwise it takes over and the old one is kept as superseded. */
export const addRevision = (documentId: string, r: RevInput, file: Blob & {name?: string}, older: boolean, o: ImportOpts = {}) => lock(async () => {
  await own(documentId); const rev = checkRev(r), id = uid(); await freeName(documentId, rev.revision);
  await importFile(file, o, async c => {
    const cur = await one(`SELECT 1 FROM document_revision WHERE document_id = ? AND state = 'current'`, [documentId]), state = older && cur ? 'superseded' : 'current';
    return [...(state === 'current' ? [retire(documentId)] : []), ...insertRev(id, documentId, rev, state, c), touch(documentId)];
  });
  await onDocumentIndexed(id); return {documentId, revisionId: id};
});
const retire = (doc: string): Stmt => [`UPDATE document_revision SET state = 'superseded' WHERE document_id = ? AND state = 'current'`, [doc]]; // always before the new current row: the database allows only one
const touch = (doc: string): Stmt => ['UPDATE document SET updated_at = ? WHERE id = ?', [now(), doc]];

// ---- changing
export const editDocument = (id: string, input: DocInput, revs: ({id: string} & RevInput)[] = []) => lock(async () => {
  await own(id); const d = await checkDoc(input), fix = revs.map(r => ({id: r.id, ...checkRev(r)})), names = fix.map(r => r.revision.toLowerCase());
  if (new Set(names).size !== names.length) throw rule('Two revisions have the same name. Give each one its own.');
  const ids = fix.map(r => r.id), rest = await all<{id: string; revision: string}>('SELECT id, revision FROM document_revision WHERE document_id = ?', [id]);
  for (const r of rest) if (!ids.includes(r.id) && names.includes(r.revision.toLowerCase())) throw rule(`${revName(r.revision)} is already saved for this document.`);
  await tx([['UPDATE document SET title = ?, doc_type = ?, manufacturer_id = ?, equipment_type_id = ?, doc_number = ?, updated_at = ? WHERE id = ?', [d.title, d.type, d.maker, d.equipmentType, d.docNumber, now(), id]], ['DELETE FROM document_model WHERE document_id = ?', [id]], ...link(id, d.models),
    ...fix.map((r): Stmt => ['UPDATE document_revision SET revision = ? WHERE id = ? AND document_id = ?', ['~' + r.id, r.id, id]]), // stepping aside first lets two revisions swap names
    ...fix.map((r): Stmt => ['UPDATE document_revision SET revision = ?, pub_date = ? WHERE id = ? AND document_id = ?', [r.revision, r.pubDate, r.id, id]])]);
  await refresh(id);
});
/** For when the wrong file was marked current. */
export const makeCurrent = (documentId: string, revisionId: string) => lock(async () => {
  await own(documentId); if (!await one('SELECT 1 FROM document_revision WHERE id = ? AND document_id = ?', [revisionId, documentId])) throw rule('That revision is no longer in the library.');
  await tx([retire(documentId), [`UPDATE document_revision SET state = 'current' WHERE id = ?`, [revisionId]], touch(documentId)]); await refresh(documentId);
});
/** Removes the document, every revision and their files. Checks you recorded against it stay, with the title and page you wrote. Your notes stay as loose notes. */
export const deleteDocument = (id: string) => lock(async () => {
  const d = await own(id), ref = 'doc:' + id, f = await all<{file_id: string}>('SELECT file_id FROM document_revision WHERE document_id = ? AND file_id IS NOT NULL', [id]);
  await tx([['UPDATE note SET ref = ?, body = ? || body, updated_at = ? WHERE ref = ?', ['', `About “${d.title}” (deleted): `, now(), ref]], ['DELETE FROM favourite WHERE ref = ?', [ref]], ['DELETE FROM recent WHERE ref = ?', [ref]], ['DELETE FROM search_index WHERE ref = ?', [ref]],
    ['DELETE FROM document WHERE id = ?', [id]], ...f.map((x): Stmt => ['DELETE FROM stored_file WHERE id = ?', [x.file_id]])]);
  await sweep().catch(() => {}); // the rows are gone; a file that would not delete is cleared next time
  await refresh(id);
});

// ---- makers and models
export async function addMaker(name: string, note = '') {
  const n = need(name, 'Enter the maker’s name.'), id = uid(); if (await one('SELECT 1 FROM manufacturer WHERE name = ?', [n])) throw rule(`${n} is already in the list.`);
  await tx([['INSERT INTO manufacturer(id,name,note,origin,updated_at) VALUES(?,?,?,?,?)', [id, n, note.trim(), 'user', now()]]]); changed(); return id;
}
export type ModelInput = {maker: string; equipmentType: string; series: string; model: string; note: string};
export async function addModel(m: ModelInput) {
  const model = need(m.model, 'Enter the model exactly as it is on the nameplate.'), id = uid(); if (!m.equipmentType) throw rule('Choose what type of equipment it is.');
  if (await one('SELECT 1 FROM equipment_model WHERE manufacturer_id = ? AND lower(model) = lower(?)', [m.maker, model])) throw rule(`${model} is already in the list for this maker.`);
  await tx([['INSERT INTO equipment_model(id,manufacturer_id,equipment_type_id,series,model,note,origin,updated_at) VALUES(?,?,?,?,?,?,?,?)', [id, m.maker, m.equipmentType, m.series.trim(), model, m.note.trim(), 'user', now()]]]); changed(); return id;
}
const forget = (ref: string): Stmt[] => [['DELETE FROM favourite WHERE ref = ?', [ref]], ['DELETE FROM recent WHERE ref = ?', [ref]], ['UPDATE note SET ref = ? WHERE ref = ?', ['', ref]]];
/** For a maker added by mistake. Refused while anything is filed under it. */
export async function deleteMaker(id: string) {
  const m = await getMaker(id); if (!m || m.origin !== 'user') throw rule('Only makers you added can be removed.'); if (m.models || m.documents) throw rule('Remove or move this maker’s models and documents first.');
  await tx([...forget('maker:' + id), ['DELETE FROM manufacturer WHERE id = ?', [id]]]); changed();
}
export async function deleteModel(id: string) {
  const m = await getModel(id); if (!m || m.origin !== 'user') throw rule('Only models you added can be removed.');
  const docs = await all<{document_id: string}>('SELECT document_id FROM document_model WHERE model_id = ?', [id]);
  await tx([...forget('model:' + id), ['DELETE FROM equipment_model WHERE id = ?', [id]]]); for (const d of docs) await refresh(d.document_id); changed();
}
