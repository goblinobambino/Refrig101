/**
 * Spec values the person copies out of a maker's document.
 *
 * Rules kept here, whatever screen is asking:
 *   - A value belongs to one model and one source, for good. It is never moved, merged, averaged or copied to another model or maker.
 *   - It is stored as the text that was typed. Nothing reads it as a number, changes its unit or rounds it.
 *   - Nothing typed is Verified on saving. Only a check made afterwards does that, and it lapses when the value, unit, conditions or source changes.
 *   - A value from a revision that has been replaced is out of date, whatever was checked before.
 * A source that is a document on this phone has the id `rev:<revision id>`, so it always means that one file. Its details are kept as text too, for when the document is deleted.
 */
import {all, hash, now, one, tx, uid, type Stmt} from './client';
import {exclusive as lock} from './files';
import {changed, revName, type Block, type BlockSource, type Item} from './repo';
import {specIndex} from './search';
import type {Status} from './types';
import {FileProblem} from '../domain/pdf';

const rule = (m: string) => new FileProblem('rule', m), text = (v?: string) => v?.trim() ?? '', need = (v: string, m: string) => { if (!text(v)) throw rule(m); return v.trim(); };
const REV = 'rev:', revisionOf = (sourceId: string) => sourceId.startsWith(REV) ? sourceId.slice(REV.length) : null;
/** Counted in the file itself, because the number printed on a page is often a different one. */
const pageText = (n: number) => `Page ${n} of the file`, pageOf = (locator: string) => +(/^Page ([1-9]\d*) of the file$/.exec(locator)?.[1] ?? 0);
/** Same words, whatever the capitals and spacing. */
const fold = (s: string) => s.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

type Words = {title: string; publisher: string; doc_number: string; revision: string; pub_date: string};
type Values = {model_id: string; name: string; value: string; unit: string; conditions: string; locator: string};
/** What a check is tied to. A document on this phone is known by its file, number and revision, so mending its title does not undo a check. A typed source is known only by its words. */
export const specHash = (s: Values, o: Words & {id: string}) => hash([s.model_id, s.name, s.value, s.unit, s.conditions, s.locator, ...(revisionOf(o.id) ? [o.id, o.doc_number, o.revision] : [o.title, o.publisher, o.doc_number, o.revision, o.pub_date])].join('\u0000'));

// ---- reading
export type SpecRow = Values & {id: string; model: string; maker: string; manufacturer_id: string; status: Status; check_lapsed: number; content_hash: string;
  source_id: string; source: string; publisher: string; doc_number: string; source_revision: string; pub_date: string; document_id: string | null;
  /** the revision it came from, while that is still on this phone */ revision_id: string | null; /** page in the file, when it came from a document here */ page: number;
  /** a newer revision has taken over */ stale: number; current_id: string | null; current_revision: string | null; /** it came from a document here that has since been deleted */ gone: number};
const VIEW = `SELECT s.id, s.model_id, s.name, s.value, s.unit, s.conditions, s.locator, s.content_hash, x.model, x.manufacturer_id, x.is_sample AS sample, m.name AS maker, s.source_id, o.title AS source, o.publisher, o.doc_number, o.revision AS source_revision, o.pub_date, o.document_id,
  r.id AS revision_id, c.id AS current_id, c.revision AS current_revision, CASE WHEN c.id IS NOT NULL AND '${REV}'||c.id <> o.id THEN 1 ELSE 0 END AS stale, CASE WHEN o.document_id IS NULL AND substr(o.id,1,${REV.length})='${REV}' THEN 1 ELSE 0 END AS gone,
  CASE WHEN c.id IS NOT NULL AND '${REV}'||c.id <> o.id THEN 'outdated' WHEN v.content_hash = s.content_hash THEN v.status ELSE s.base_status END AS status, CASE WHEN v.id IS NOT NULL AND v.content_hash <> s.content_hash THEN 1 ELSE 0 END AS check_lapsed,
  v.id AS verification_id, v.status AS v_status, v.verified_on, v.source_title AS v_title, v.publisher AS v_publisher, v.doc_number AS v_doc, v.revision AS v_rev, v.locator AS v_locator, v.applies_to AS v_applies, v.note AS v_note, s.base_status
  FROM spec_value s JOIN source o ON o.id = s.source_id JOIN equipment_model x ON x.id = s.model_id JOIN manufacturer m ON m.id = x.manufacturer_id
  LEFT JOIN document_revision c ON c.document_id = o.document_id AND c.state = 'current' AND substr(o.id,1,${REV.length}) = '${REV}' LEFT JOIN document_revision r ON r.id = substr(o.id,${REV.length + 1}) AND r.document_id = o.document_id
  LEFT JOIN verification v ON v.id = (SELECT id FROM verification WHERE target = 'spec:' || s.id ORDER BY created_at DESC, rowid DESC LIMIT 1)`;
const page = <T extends {locator: string}>(r: T) => ({...r, page: pageOf(r.locator)});
/** The values for ONE model, exactly as entered. */
export const listSpecs = async (model: string): Promise<SpecRow[]> => (await all<SpecRow>(`${VIEW} WHERE s.model_id = ? ORDER BY s.name COLLATE NOCASE, stale, s.rowid`, [model])).map(page);
/** Everything entered from one document, whichever revision. */
export const specsFrom = async (documentId: string): Promise<SpecRow[]> => (await all<SpecRow>(`${VIEW} WHERE o.document_id = ? ORDER BY m.name COLLATE NOCASE, x.model COLLATE NOCASE, s.name COLLATE NOCASE, s.rowid`, [documentId])).map(page);
export const getSpec = async (id: string): Promise<SpecRow | undefined> => { const r = await one<SpecRow>(`${VIEW} WHERE s.id = ?`, [id]); return r && page(r); };
/** For lists of saved and found things. */
export const specRows = (marks: string) => `${VIEW} WHERE s.id IN (${marks})`;
/** A value is never shown without what it applies to and where it came from. */
export const specItem = (r: any): Omit<Item, 'ref' | 'sample'> => ({title: r.name, status: r.status, route: `#/model/${encodeURIComponent(r.model_id)}?spec=${encodeURIComponent(r.id)}`,
  sub: [`${r.maker} ${r.model}`, [r.value, r.unit].filter(Boolean).join(' ') + (r.conditions ? ` (${r.conditions.replace(/\s+/g, ' ')})` : ''), r.source, r.source_revision && revName(r.source_revision), r.locator].filter(Boolean).join(' · ')});

export type SpecGroup = {name: string; rows: SpecRow[]; /** different sources, different figures. `conditions`: they may differ only because the conditions do */ clash: '' | 'sources' | 'conditions'};
/** Values with the same name side by side. They are compared, never combined. */
export function groupSpecs(rows: SpecRow[]): SpecGroup[] {
  const by = new Map<string, SpecRow[]>(); for (const r of rows) { const k = fold(r.name); by.set(k, [...by.get(k) ?? [], r]); }
  return [...by.values()].map(g => { let clash: SpecGroup['clash'] = '';
    for (const a of g) for (const b of g) if (a.source_id !== b.source_id && fold(a.value + ' ' + a.unit) !== fold(b.value + ' ' + b.unit)) { const x = fold(a.conditions), y = fold(b.conditions); if (!x || !y || x === y) clash = 'sources'; else clash ||= 'conditions'; }
    return {name: g[0].name, rows: g, clash}; });
}

// ---- saving
export type SpecSource = {kind: 'document'; revisionId: string; page: number} | {kind: 'typed'; title: string; publisher: string; docNumber: string; revision: string; pubDate: string; locator: string};
export type SpecInput = {name: string; value: string; unit: string; conditions: string};
const SOURCE = 'id, title, publisher, doc_number, revision, pub_date';
/** The publication date and revision are written the same way as on a document. */
export function checkRev(r: {revision: string; pubDate: string}): {revision: string; pubDate: string} {
  const pubDate = r.pubDate.trim(), m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(pubDate), mo = m?.[2] ? +m[2] : 1, day = m?.[3] ? +m[3] : 1;
  if (pubDate && (!m || mo < 1 || mo > 12 || day < 1 || day > new Date(Date.UTC(+m[1], mo, 0)).getUTCDate())) throw rule('Write the publication date as a year, year-month or full date: YYYY, YYYY-MM or YYYY-MM-DD.');
  return {revision: r.revision.trim().replace(/^rev(ision)?[.:\s]+/i, ''), pubDate};
}
/** Finds or makes the source row. An existing one is never changed to suit a new value. */
async function sourceFor(s: SpecSource | undefined, makerId: string): Promise<{o: Words & {id: string}; locator: string; add: Stmt[]}> {
  if (s?.kind === 'document') {
    const r = await one<{id: string; document_id: string; revision: string; pub_date: string; pages: number | null; title: string; doc_number: string; manufacturer_id: string | null; maker: string | null; is_sample: number}>('SELECT r.id, r.document_id, r.revision, r.pub_date, r.pages, d.title, d.doc_number, d.manufacturer_id, d.is_sample, m.name AS maker FROM document_revision r JOIN document d ON d.id = r.document_id LEFT JOIN manufacturer m ON m.id = d.manufacturer_id WHERE r.id = ?', [s.revisionId]);
    if (!r) throw rule('Choose the document it is printed in.'); if (r.is_sample) throw rule('That is a sample, not a real manual. A spec cannot come from it.');
    if (r.manufacturer_id && r.manufacturer_id !== makerId) throw rule(`That document is filed under ${r.maker}. A spec can only come from a document of the model’s own maker, or one with no maker.`);
    if (!Number.isInteger(s.page) || s.page < 1) throw rule('Enter the page it is on.'); if (r.pages && s.page > r.pages) throw rule(`That file has ${r.pages} ${r.pages === 1 ? 'page' : 'pages'}. Enter the page it is on.`);
    const o = {id: REV + r.id, title: r.title, publisher: r.maker ?? '', doc_number: r.doc_number, revision: r.revision, pub_date: r.pub_date};
    return {o, locator: pageText(s.page), add: [['INSERT OR IGNORE INTO source(id,title,publisher,doc_number,revision,pub_date,document_id,origin,updated_at) VALUES(?,?,?,?,?,?,?,?,?)', [o.id, o.title, o.publisher, o.doc_number, o.revision, o.pub_date, r.document_id, 'user', now()]]]};
  }
  if (s?.kind !== 'typed') throw rule('Say where it is printed: a document on this phone, or a source you type in.');
  const title = need(s.title, 'Enter the title of the document it is printed in.'), {revision, pubDate} = checkRev(s), locator = need(s.locator, 'Enter the page or section it is on.'), w = [title, text(s.publisher), text(s.docNumber), revision, pubDate];
  const had = await one<Words & {id: string}>(`SELECT ${SOURCE} FROM source WHERE origin = 'user' AND document_id IS NULL AND substr(id,1,${REV.length}) <> '${REV}' AND title = ? AND publisher = ? AND doc_number = ? AND revision = ? AND pub_date = ?`, w); if (had) return {o: had, locator, add: []};
  const o = {id: uid(), title, publisher: w[1], doc_number: w[2], revision, pub_date: pubDate};
  return {o, locator, add: [['INSERT INTO source(id,title,publisher,doc_number,revision,pub_date,origin,updated_at) VALUES(?,?,?,?,?,?,?,?)', [o.id, ...w, 'user', now()]]]};
}
const tidy = (i: SpecInput): SpecInput => ({name: need(i.name, 'Enter what the value is, as the document names it.'), value: need(i.value, 'Enter the value exactly as it is printed.'), unit: text(i.unit), conditions: text(i.conditions)});
/** The same line twice helps nobody and would have to be checked twice. */
async function notTwice(v: Values, source: string, except = '') {
  for (const r of await all<Values>('SELECT * FROM spec_value WHERE model_id = ? AND source_id = ? AND id <> ?', [v.model_id, source, except])) if (fold(r.name) === fold(v.name) && fold(r.value + ' ' + r.unit) === fold(v.value + ' ' + v.unit) && fold(r.conditions) === fold(v.conditions)) throw rule('This value from this source is already saved for this model.');
}
const LOOSE: Stmt = [`DELETE FROM source WHERE origin = 'user' AND id NOT IN (SELECT source_id FROM spec_value) AND id NOT IN (SELECT source_id FROM block_source)`];

export const addSpec = (modelId: string, input: SpecInput, source: SpecSource): Promise<string> => lock(async () => {
  const m = await one<{manufacturer_id: string; is_sample: number}>('SELECT manufacturer_id, is_sample FROM equipment_model WHERE id = ?', [modelId]); if (!m) throw rule('Choose the model it is for.'); if (m.is_sample) throw rule('This model is made up, so it cannot have specs. Add your own model first.');
  const i = tidy(input), {o, locator, add} = await sourceFor(source, m.manufacturer_id), v = {...i, model_id: modelId, locator}, id = uid(); await notTwice(v, o.id);
  await tx([...add, ['INSERT INTO spec_value(id,model_id,name,value,unit,conditions,source_id,locator,content_hash,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)', [id, modelId, i.name, i.value, i.unit, i.conditions, o.id, locator, specHash(v, o), now()]], ...specIndex(id)]); changed(); return id;
});
async function own(id: string) {
  const s = await one<Values & {source_id: string; origin: string; manufacturer_id: string}>('SELECT s.*, o.origin, x.manufacturer_id FROM spec_value s JOIN source o ON o.id = s.source_id JOIN equipment_model x ON x.id = s.model_id WHERE s.id = ?', [id]);
  if (!s) throw rule('That spec is no longer on this phone.'); if (s.origin !== 'user') throw rule('This spec comes with the app, so it cannot be changed.'); return s;
}
/** Leaving `source` out keeps the one it has, even when that document has been deleted. The model cannot be changed. */
export const editSpec = (id: string, input: SpecInput, source?: SpecSource): Promise<void> => lock(async () => {
  const was = await own(id), i = tidy(input), {o, locator, add} = source ? await sourceFor(source, was.manufacturer_id) : {o: (await one<Words & {id: string}>(`SELECT ${SOURCE} FROM source WHERE id = ?`, [was.source_id]))!, locator: was.locator, add: []}, v = {...i, model_id: was.model_id, locator}; await notTwice(v, o.id, id);
  await tx([...add, [`UPDATE spec_value SET name = ?, value = ?, unit = ?, conditions = ?, source_id = ?, locator = ?, content_hash = ?, base_status = 'unverified', updated_at = ? WHERE id = ?`, [i.name, i.value, i.unit, i.conditions, o.id, locator, specHash(v, o), now(), id]], LOOSE, ...specIndex(id)]); changed();
});
export const deleteSpec = (id: string): Promise<void> => lock(async () => { await own(id); await tx([['DELETE FROM verification WHERE target = ?', ['spec:' + id]], ['DELETE FROM spec_value WHERE id = ?', [id]], LOOSE, ...specIndex(id)]); changed(); });

// ---- keeping up with the library
/** Goes around the statement that removes a model: its specs and their checks go with it. */
export const withoutSpecs = (modelId: string, remove: Stmt[]): Stmt[] => [[`DELETE FROM verification WHERE target IN (SELECT 'spec:' || id FROM spec_value WHERE model_id = ?)`, [modelId]], ...remove, LOOSE];
/** After a document's details are corrected, its sources say the same. A changed number or revision makes checks against it lapse. Refused if the new maker is not the one whose models have specs from it. */
export async function followDocument(documentId: string, d: {title: string; maker: string | null; docNumber: string}, revs: {id: string; revision: string; pubDate: string}[]): Promise<Stmt[]> {
  const rows = await all<Values & {id: string; source_id: string; manufacturer_id: string; model: string}>('SELECT s.*, x.manufacturer_id, x.model FROM spec_value s JOIN source o ON o.id = s.source_id JOIN equipment_model x ON x.id = s.model_id WHERE o.document_id = ?', [documentId]);
  const other = d.maker && rows.find(r => r.manufacturer_id !== d.maker); if (other) throw rule(`Specs for ${other.model} came from this document, and that model is from another maker. Remove those specs first, or keep the maker as it was.`);
  const publisher = d.maker ? (await one<{name: string}>('SELECT name FROM manufacturer WHERE id = ?', [d.maker]))?.name ?? '' : '', s: Stmt[] = [];
  for (const o of await all<Words & {id: string}>(`SELECT ${SOURCE} FROM source WHERE document_id = ?`, [documentId])) { const r = revs.find(x => REV + x.id === o.id), n = {id: o.id, title: d.title, publisher, doc_number: d.docNumber, revision: r?.revision ?? o.revision, pub_date: r?.pubDate ?? o.pub_date};
    s.push(['UPDATE source SET title = ?, publisher = ?, doc_number = ?, revision = ?, pub_date = ?, updated_at = ? WHERE id = ?', [n.title, n.publisher, n.doc_number, n.revision, n.pub_date, now(), o.id]]);
    for (const v of rows) if (v.source_id === o.id) s.push(['UPDATE spec_value SET content_hash = ? WHERE id = ?', [specHash(v, n), v.id]]); }
  return s;
}

// ---- checking
export const isSpec = (target: string) => target.startsWith('spec:');
/** Dressed as any other claim, so the one check form in the app is used for specs too. */
export async function specClaim(target: string): Promise<{b: Block; sources: BlockSource[]} | null> {
  const r = await one<any>(`${VIEW} WHERE s.id = ?`, [target.slice(5)]); if (!r) return null; const held = !!r.stale && !r.check_lapsed && r.v_status === 'verified';
  const note = r.stale ? `This came from ${revName(r.source_revision)}. ${revName(r.current_revision)} has taken over, so look it up there.${held ? ` You checked it against the old one on ${r.verified_on}.` : ''}` : '';
  return {b: {...r, id: target, entry_id: '', field: 'values', claim: 'fact', status_note: note, verified_on: r.stale ? null : r.verified_on,
    body: [`${r.maker} ${r.model}`, `${r.name}: ${[r.value, r.unit].filter(Boolean).join(' ')}`, ...(r.conditions ? ['Conditions: ' + r.conditions.replace(/\n\s*\n/g, '\n')] : [])].join('\n\n')},
    sources: [{block_id: target, id: r.source_id, title: r.source, publisher: r.publisher, doc_number: r.doc_number, revision: r.source_revision, pub_date: r.pub_date, url: '', how_read: '', locator: r.locator}]};
}

// ---- backup
type Raw = Record<string, string | number | null>;
type Saved = {spec_value: Raw[]; source: Raw[]; document: Raw[]; document_revision: Raw[]; equipment_model: Raw[]};
/** Would the app itself have saved this? `known` is what ships with the app or is carried along for it: models and their maker. */
export function soundSpecs(d: Saved, known: {id: string; manufacturer_id: string}[]): boolean {
  const docs = new Map(d.document.map(x => [x.id, x])), revs = new Map(d.document_revision.map(x => [x.id, x])), src = new Map(d.source.map(x => [x.id, x])), maker = new Map([...known, ...d.equipment_model].map(m => [m.id, m.manufacturer_id])), t = (v: unknown) => String(v ?? '');
  const dated = (pubDate: string) => { try { return checkRev({revision: '', pubDate}).pubDate === pubDate; } catch { return false; } };
  if (src.size !== d.source.length || new Set(d.spec_value.map(x => x.id)).size !== d.spec_value.length) return false;
  for (const o of d.source) { const rev = revisionOf(t(o.id)), r = revs.get(rev), doc = docs.get(t(o.document_id));
    if (o.origin !== 'user' || !t(o.title).trim() || t(o.url) || t(o.how_read) || !dated(t(o.pub_date))) return false;
    if (o.document_id != null && rev == null) return false; // a typed source never points at a document
    if (r && (r.document_id !== o.document_id || t(r.revision) !== t(o.revision) || t(doc?.doc_number) !== t(o.doc_number))) return false; }
  for (const s of d.spec_value) { const o = src.get(s.source_id), rev = o && revisionOf(t(o.id)), doc = docs.get(t(o?.document_id)), made = maker.get(t(s.model_id)), pages = revs.get(rev ?? '')?.pages; if (!o || !made) return false;
    if (s.base_status != null && s.base_status !== 'unverified' || !t(s.name).trim() || !t(s.value).trim() || !t(s.locator).trim()) return false;
    if (rev != null && (!pageOf(t(s.locator)) || pages != null && pageOf(t(s.locator)) > Number(pages)) || doc?.manufacturer_id != null && doc.manufacturer_id !== made) return false;
  }
  return true;
}
const asValues = (s: Raw) => Object.fromEntries(['model_id', 'name', 'value', 'unit', 'conditions', 'locator'].map(k => [k, String(s[k] ?? '')])) as Values;
const asWords = (o: Raw) => Object.fromEntries(['id', 'title', 'publisher', 'doc_number', 'revision', 'pub_date'].map(k => [k, String(o[k] ?? '')])) as Words & {id: string};
/**
 * The fingerprint is worked out again from what the spec says, never taken from the file, so a check made on other figures does not count.
 * `model`: where the app now files it. A good check follows it there, because nothing that was checked has changed.
 */
export function refile(s: Raw, o: Raw, model: string, checks: Raw[]): Raw {
  const was = specHash(asValues(s), asWords(o)), next = {...s, model_id: model}, now = specHash(asValues(next), asWords(o));
  for (const c of checks) if (c.target === 'spec:' + s.id && c.content_hash === was) c.content_hash = now; return {...next, content_hash: now};
}
