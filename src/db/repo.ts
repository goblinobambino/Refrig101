/** Everything the screens read and write about saved items, notes, history and verification. */
import {all, hash, now, one, run, today, tx, uid, type Stmt} from './client';
import {DOC_TYPES, type Claim, type DocType, type FieldId, type SectionId, type Status} from './types';
import {SETS, SIZES} from '../data/tables';
import {isSpec, specClaim, specItem, specRows} from './specs';

// ---- telling screens that something changed
const subs = new Set<() => void>();
export const onChange = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const changed = () => subs.forEach(f => f());

// ---- refs
export type Item = {ref: string; title: string; sub: string; route: string; status?: Status; sample: boolean; /** the thing it pointed at is no longer in the app */ missing?: boolean};
export type Ref = {kind: string; id: string; size?: string};
/** `entry:<id>@<nps>`, `doc:<id>`, `model:<id>`, `maker:<id>`, `job:<id>`, `drawing:<id>`. A spec, `spec:<id>`, can be found and checked. */
export function parseRef(ref: string): Ref {
  const i = ref.indexOf(':'), kind = ref.slice(0, i), rest = ref.slice(i + 1), at = kind === 'entry' ? rest.lastIndexOf('@') : -1, size = at > 0 ? rest.slice(at + 1) : '';
  return at > 0 && SIZES.includes(size) ? {kind, id: rest.slice(0, at), size} : {kind, id: rest};
}
export const withSize = (route: string, size?: string) => size ? `${route}${route.includes('?') ? '&' : '?'}size=${size}` : route;
const marks = (n: number) => Array(n).fill('?').join(',');
const SQL: Record<string, (n: string) => string> = {
  entry: n => `SELECT e.id, e.title, e.route, e.is_sample AS sample, e.section, e.kind, e.summary, c.title AS cat, s.status FROM entry e LEFT JOIN category c ON c.id=e.category_id JOIN v_entry_status s ON s.entry_id=e.id WHERE e.id IN (${n})`,
  doc: n => `SELECT d.id, d.title, d.is_sample AS sample, d.doc_type, m.name AS maker, r.revision FROM document d LEFT JOIN manufacturer m ON m.id=d.manufacturer_id LEFT JOIN document_revision r ON r.document_id=d.id AND r.state='current' WHERE d.id IN (${n})`,
  model: n => `SELECT x.id, x.model AS title, x.series, x.is_sample AS sample, m.name AS maker, t.name AS type FROM equipment_model x JOIN manufacturer m ON m.id=x.manufacturer_id JOIN equipment_type t ON t.id=x.equipment_type_id WHERE x.id IN (${n})`,
  maker: n => `SELECT id, name AS title, is_sample AS sample FROM manufacturer WHERE id IN (${n})`,
  spec: n => specRows(n),
  job: n => `SELECT j.id, j.name AS title, 0 AS sample, (SELECT count(*) FROM drawing d WHERE d.job_id=j.id) AS n FROM job j WHERE j.id IN (${n})`,
  drawing: n => `SELECT d.id, d.title, 0 AS sample, d.kind, j.name AS job FROM drawing d JOIN job j ON j.id=d.job_id WHERE d.id IN (${n})`,
};
export const revName = (r: string) => !r ? 'No revision marked' : /^(rev|edition|issue|version)/i.test(r) ? r : 'Rev ' + r;
const join = (...p: (string | null | undefined | false)[]) => p.filter(Boolean).join(' · ');
/** Turns refs into what a list row needs, in the order given. */
export async function resolve(refs: string[]): Promise<Item[]> {
  const parsed = refs.map(parseRef), rows: Record<string, Map<string, any>> = {};
  for (const kind of Object.keys(SQL)) { const ids = [...new Set(parsed.filter(p => p.kind === kind).map(p => p.id))]; for (let i = 0; i < ids.length; i += 500) { const part = ids.slice(i, i + 500); for (const r of await all(SQL[kind](marks(part.length)), part)) (rows[kind] ??= new Map()).set(r.id, r); } }
  return refs.map((ref, i) => {
    const p = parsed[i], r = rows[p.kind]?.get(p.id); if (!r) return {ref, title: 'No longer in the app', sub: p.id, route: '#/saved', sample: false, missing: true};
    const base = {ref, sample: !!r.sample};
    if (p.kind === 'entry') return {...base, title: p.size ? `${p.size}" · ${r.title}` : r.title, sub: (r.kind === 'table' || r.kind === 'tool') && r.summary || (r.cat ?? SECTION_NAMES[r.section as SectionId] ?? ''), route: withSize(r.route, p.size), status: r.status};
    if (p.kind === 'doc') return {...base, title: r.title, sub: join(DOC_TYPES[r.doc_type as DocType], r.maker, r.revision != null && revName(r.revision)), route: `#/doc/${r.id}`};
    if (p.kind === 'model') return {...base, title: join(r.maker, r.title), sub: join(r.type, r.series), route: `#/model/${r.id}`};
    if (p.kind === 'spec') return {...base, ...specItem(r)};
    if (p.kind === 'job') return {...base, title: r.title, sub: `Job · ${r.n} ${r.n === 1 ? 'drawing' : 'drawings'}`, route: `#/job/${r.id}`};
    if (p.kind === 'drawing') return {...base, title: r.title, sub: join(r.kind === 'iso' ? 'Isometric' : 'Sketch', r.job), route: `#/draw/${r.id}`};
    return {...base, title: r.title, sub: 'Manufacturer', route: `#/maker/${r.id}`};
  });
}

// ---- favourites and recently viewed
export const isFavourite = async (ref: string) => !!(await one('SELECT 1 AS y FROM favourite WHERE ref=?', [ref]));
export async function toggleFavourite(ref: string): Promise<boolean> {
  const had = await isFavourite(ref);
  await (had ? run('DELETE FROM favourite WHERE ref=?', [ref]) : run('INSERT OR IGNORE INTO favourite(ref,added_at) VALUES(?,?)', [ref, now()])); changed(); return !had;
}
export const favourites = async () => resolve((await all<{ref: string}>('SELECT ref FROM favourite ORDER BY added_at DESC, rowid DESC')).map(r => r.ref));
export const RECENT_CAP = 50;
/** One line per thing: looking at the same table at another pipe size moves the line, it does not add one. */
export async function trackView(ref: string) {
  const p = parseRef(ref), base = `${p.kind}:${p.id}`;
  await tx([['DELETE FROM recent WHERE ref=? OR substr(ref,1,?)=?', [base, base.length + 1, base + '@']], ['INSERT INTO recent(ref,viewed_at) VALUES(?,?)', [ref, now()]],
    [`DELETE FROM recent WHERE ref NOT IN (SELECT ref FROM recent ORDER BY viewed_at DESC, rowid DESC LIMIT ${RECENT_CAP})`]]);
}
export const recents = async (n = RECENT_CAP) => (await resolve((await all<{ref: string}>('SELECT ref FROM recent ORDER BY viewed_at DESC, rowid DESC')).map(r => r.ref))).filter(r => !r.missing).slice(0, n);
export const clearRecents = async () => { await run('DELETE FROM recent'); changed(); };

// ---- notes
export type Note = {id: string; ref: string; body: string; updated_at: string};
export const noteFor = (ref: string) => one<Note>('SELECT * FROM note WHERE ref=? ORDER BY updated_at DESC LIMIT 1', [ref]);
/** Saves a note. Emptying it removes it. Returns the id, or '' when removed. */
export async function saveNote(n: {id?: string; ref?: string; body: string}): Promise<string> {
  const id = n.id ?? uid();
  if (!n.body.trim()) { if (n.id) await run('DELETE FROM note WHERE id=?', [n.id]); changed(); return ''; }
  await run('INSERT INTO note(id,ref,body,updated_at) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body, updated_at=excluded.updated_at', [id, n.ref ?? '', n.body.trim(), now()]); changed(); return id;
}
export const deleteNote = async (id: string) => { await run('DELETE FROM note WHERE id=?', [id]); changed(); };
export async function notes(): Promise<(Note & {on?: Item})[]> {
  const list = await all<Note>('SELECT * FROM note ORDER BY updated_at DESC, rowid DESC'), on = await resolve(list.filter(n => n.ref).map(n => n.ref)), by = new Map(on.map(o => [o.ref, o]));
  return list.map(n => ({...n, on: by.get(n.ref)}));
}

// ---- sections and entries
export const SECTION_NAMES: Record<SectionId, string> = {systems: 'Refrigeration systems', mechanical: 'Mechanical and pipefitting', equipment: 'Equipment encyclopedia', troubleshooting: 'Troubleshooting', calculators: 'Calculators', electrical: 'Electrical and controls', drawings: 'Drawings and diagrams', knowledge: 'Technical knowledge'};
/** Placeholder content is counted apart, so it never passes for the real thing. */
export type Count = {real: number; sample: number}; export type Counts = Record<SectionId | 'makers' | 'documents', Count>;
export async function counts(): Promise<Counts> {
  const out: any = Object.fromEntries(Object.keys(SECTION_NAMES).map(k => [k, {real: 0, sample: 0}]));
  for (const r of await all('SELECT section, sum(is_sample=0) AS real, sum(is_sample=1) AS sample FROM entry GROUP BY section')) out[r.section] = {real: r.real, sample: r.sample};
  for (const [k, t] of [['makers', 'manufacturer'], ['documents', 'document']]) out[k] = await one(`SELECT coalesce(sum(is_sample=0),0) AS real, coalesce(sum(is_sample=1),0) AS sample FROM ${t}`); return out;
}
export type Category = {id: string; parent_id: string | null; title: string};
export type EntryRow = {id: string; kind: string; title: string; summary: string; category_id: string | null; route: string; sample: number; status: Status; refrigerants: string};
export const categoriesIn = (section: string) => all<Category>('SELECT id, parent_id, title FROM category WHERE section=? ORDER BY sort, title', [section]);
export const entriesIn = (section: string) => all<EntryRow>(`SELECT e.id, e.kind, e.title, e.summary, e.category_id, e.route, e.is_sample AS sample, s.status, coalesce((SELECT group_concat(refrigerant_id, '|') FROM entry_refrigerant r WHERE r.entry_id=e.id),'') AS refrigerants
  FROM entry e JOIN v_entry_status s ON s.entry_id=e.id WHERE e.section=? ORDER BY e.rowid`, [section]);
export const refrigerantsIn = (section: string) => all<{id: string; name: string}>('SELECT id, name FROM refrigerant WHERE id IN (SELECT r.refrigerant_id FROM entry_refrigerant r JOIN entry e ON e.id=r.entry_id WHERE e.section=?) ORDER BY sort, name', [section]);

export type Block = {id: string; entry_id: string; field: FieldId; claim: Claim; body: string; base_status: Status; status: Status; status_note: string; content_hash: string; check_lapsed: number;
  verification_id: string | null; verified_on: string | null; v_title: string; v_publisher: string; v_doc: string; v_rev: string; v_locator: string; v_applies: string; v_note: string};
export type BlockSource = {block_id: string; id: string; title: string; publisher: string; doc_number: string; revision: string; pub_date: string; url: string; how_read: string; locator: string};
const SRC = 'SELECT bs.block_id, s.id, s.title, s.publisher, s.doc_number, s.revision, s.pub_date, s.url, s.how_read, bs.locator FROM block_source bs JOIN source s ON s.id=bs.source_id JOIN entry_block b ON b.id=bs.block_id';
export type EntryHead = {id: string; kind: string; title: string; summary: string; section: SectionId; category_id: string | null; category: string | null; route: string; origin: string; is_sample: number; revision: number; updated_at: string; status: Status; checked: number; total: number};
export async function entry(id: string) {
  const e = await one<EntryHead>(`SELECT e.*, c.title AS category, s.status, s.checked, s.total FROM entry e LEFT JOIN category c ON c.id=e.category_id JOIN v_entry_status s ON s.entry_id=e.id WHERE e.id=?`, [id]); if (!e) return null;
  const [blocks, sources, refrigerants, applies, media, revisions] = await Promise.all([
    all<Block>('SELECT * FROM v_block WHERE entry_id=? ORDER BY sort', [id]), all<BlockSource>(SRC + ' WHERE b.entry_id=? ORDER BY b.sort, bs.rowid', [id]),
    all<{id: string; name: string}>('SELECT r.id, r.name FROM entry_refrigerant x JOIN refrigerant r ON r.id=x.refrigerant_id WHERE x.entry_id=? ORDER BY r.sort', [id]),
    all<{type: string | null; maker: string | null; maker_id: string | null; model: string | null; model_id: string | null; note: string}>('SELECT t.name AS type, m.name AS maker, m.id AS maker_id, x.model, x.id AS model_id, a.note FROM entry_applies a LEFT JOIN equipment_type t ON t.id=a.equipment_type_id LEFT JOIN manufacturer m ON m.id=a.manufacturer_id LEFT JOIN equipment_model x ON x.id=a.model_id WHERE a.entry_id=?', [id]),
    all<{id: string; kind: 'sketch' | 'image' | 'document'; target: string; caption: string}>('SELECT * FROM entry_media WHERE entry_id=? ORDER BY sort', [id]), all<{revision: number; changed_on: string; change: string}>('SELECT * FROM entry_revision WHERE entry_id=? ORDER BY revision DESC', [id])]);
  return {e, blocks, sources, refrigerants, applies, media, revisions};
}

// ---- verification of one claim
/** Id of a claim: `<entry id>.<field>`, then `.2`, `.3` when an entry says more than one thing under a field. Built-in tables: `<entry id>.values`. */
export const blockId = (entryId: string, field: string = 'values', n = 1) => `${entryId}.${field}${n > 1 ? '.' + n : ''}`;
/** The thread and support tables live inside the `threads` and `supports` entries. This finds their claim from `table-<set>-<table>.values`, so a check shows everywhere the table does. */
export function claimId(id: string) { const m = /^table-(threads|supports)-(.+)\.values$/.exec(id), n = m ? SETS[m[1] as 'supports'].tables.findIndex(t => t.id === m[2]) : -1; return m && n >= 0 ? blockId(m[1], 'values', n + 1) : id; }
/** What a check is stored under. Takes a claim id, or `spec:<id>`. */
const target = (id: string) => isSpec(id) ? id : 'block:' + id;
/** Accepts a claim id, an entry id when that entry has a single claim, or `spec:<id>`. */
export async function block(any: string) {
  if (isSpec(any)) return specClaim(any);
  const id = claimId(any);
  const b = await one<Block>('SELECT * FROM v_block WHERE id=?1 OR (entry_id=?1 AND (SELECT count(*) FROM entry_block WHERE entry_id=?1)=1)', [id]); if (!b) return null;
  return {b, sources: await all<BlockSource>(SRC + ' WHERE b.id=? ORDER BY bs.rowid', [b.id])};
}
/** What a person's check is tied to. Any change to it means the check has to be done again. `data` is the figures behind a table. Being marked outdated counts as a change, so a check made before that no longer hides it. */
export const contentHash = (b: {field: string; claim: string; body: string; data?: string; status?: string}) => hash([b.field, b.claim, b.body, b.data ?? '', ...(b.status === 'outdated' ? ['outdated'] : [])].join('\u0000'));
export type Check = {status: 'verified' | 'insufficient' | 'outdated'; title?: string; publisher?: string; docNumber?: string; revision?: string; pubDate?: string; locator?: string; appliesTo?: string; documentId?: string | null; date?: string; note?: string; /** fingerprint of the wording the person was looking at */ seenHash?: string};
const realDate = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
/** What is missing from a check, in plain words. Empty when it can be saved. */
export function checkProblem(c: Check): string {
  const d = c.date ?? today();
  if (c.status === 'verified') { if (!c.title?.trim()) return 'Enter the title of the source you checked it against.'; if (!c.locator?.trim()) return 'Enter the page or section you found it on.'; }
  if (!realDate(d)) return 'Enter the date you checked it.'; if (d > today()) return 'The date checked is in the future.'; return '';
}
export async function saveCheck(id: string, c: Check) {
  const bad = checkProblem(c); if (bad) throw new Error(bad);
  const spec = isSpec(id) ? await specClaim(id) : null; if (spec?.b.status_note && c.status === 'verified') throw new Error(spec.b.status_note + ' It cannot be marked verified until its source is the current revision.');
  const b = isSpec(id) ? spec?.b : await one<{content_hash: string}>('SELECT content_hash FROM entry_block WHERE id=?', [id]); if (!b) throw new Error('This item is no longer in the app.');
  if (c.seenHash && c.seenHash !== b.content_hash) throw new Error('The wording changed while you were checking it. Read it again.');
  const t = (s?: string) => s?.trim() ?? '';
  await run('INSERT INTO verification(id,target,content_hash,status,source_title,publisher,doc_number,revision,pub_date,locator,applies_to,document_id,verified_on,note,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    [uid(), target(id), b.content_hash, c.status, t(c.title), t(c.publisher), t(c.docNumber), t(c.revision), t(c.pubDate), t(c.locator), t(c.appliesTo), c.documentId || null, c.date ?? today(), t(c.note), now()]); changed();
}
/** Takes back the person's latest check. An earlier one, if there is one, counts again. */
export async function undoCheck(id: string) { await run('DELETE FROM verification WHERE id=(SELECT id FROM verification WHERE target=? ORDER BY created_at DESC, rowid DESC LIMIT 1)', [target(id)]); changed(); }

// ---- app state: not the person's data, never backed up
export const getState = async (k: string) => (await one<{value: string}>('SELECT value FROM app_state WHERE key=?', [k]))?.value ?? null;
export const stateStmt = (k: string, v: string): Stmt => ['INSERT INTO app_state(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [k, v]];
