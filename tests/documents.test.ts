import {beforeEach, describe, expect, it} from 'vitest';
import {readFileSync, readdirSync} from 'node:fs';
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import {migrate} from '../src/db/schema';
import {all, one, run, setDriver, tx, now} from '../src/db/client';
import {addDocument, addMaker, addModel, addRevision, deleteDocument, deleteMaker, deleteModel, deleteRevision, editDocument, rereadWords, getDocument, listDocuments, listModels, listRevisions, listSpecs, makeCurrent, type DocInput} from '../src/db/documents';
import {clearUnsettled, unsettle} from '../src/db/files';
import {documents} from '../src/data/pack/documents';
import {manufacturers, models as packModels} from '../src/data/pack/taxonomy';
import {search} from '../src/db/search';
import {MAX_BYTES, openDoc, sniff, type OpenDoc} from '../src/domain/pdf';

const sqlite: any = await (sqlite3InitModule as any)({print: () => {}, printErr: () => {}});
let store: Map<string, ArrayBuffer>, failTx = '', failPut = false, corrupt = false, onTx = () => {};
/** In-memory SQLite and a file store that takes the buffer away, as the real worker does. */
beforeEach(async () => {
  const db = new sqlite.oo1.DB(':memory:'); store = new Map(); failTx = ''; failPut = corrupt = false; onTx = () => {}; db.exec('PRAGMA foreign_keys = ON;'); migrate(s => db.exec(s), 0);
  const q = (sql: string, p?: any[]) => db.exec({sql, bind: p?.length ? p : undefined, rowMode: 'object', returnValue: 'resultRows'});
  setDriver({all: async (s, p) => q(s, p), tx: async list => { onTx(); db.transaction(() => { for (const [s, p] of list) { if (failTx && s.includes(failTx)) throw new Error('disk I/O error'); q(s, p); } }); },
    putFile: async (n, d) => { store.set(n, corrupt ? d.slice(0, 10) : structuredClone(d, {transfer: [d]})); if (failPut) throw new Error('The phone is out of storage.'); },
    getFile: async n => { if (!store.has(n)) throw new DOMException('gone', 'NotFoundError'); return new File([store.get(n)!], n); }, removeFiles: async names => { for (const n of names) store.delete(n); }});
  await tx([['INSERT INTO equipment_type(id,name) VALUES(?,?),(?,?)', ['screw', 'Screw compressor', 'valve', 'Valve']], ['INSERT INTO manufacturer(id,name,origin,updated_at) VALUES(?,?,?,?),(?,?,?,?)', ['m1', 'Maker One', 'pack', now(), 'm2', 'Maker Two', 'pack', now()]]]);
});
let serial = 0;
const pdf = (tag = String(++serial)) => new File(['%PDF-1.7 ' + tag + ' %%EOF'], `file ${tag}.pdf`, {type: 'application/pdf'});
const reader = (pages: string[]) => async (): Promise<OpenDoc> => ({pages: pages.length, size: async () => ({w: 1, h: 1}), draw: () => ({done: Promise.resolve(), cancel: () => {}}), text: async n => pages[n - 1], close: () => {}});
const open = reader(['alpha compressor', 'coalescing filter']), r = (revision: string, pubDate = '') => ({revision, pubDate});
const input = (p: Partial<DocInput> = {}): DocInput => ({title: 'Service manual', type: 'service', maker: 'm1', equipmentType: 'screw', models: [], docNumber: 'SM-1', ...p});
const add = async (p: Partial<DocInput> = {}, rev = 'A', o: any = {}) => addDocument(input(p), r(rev), pdf(), {open, ...o});
const states = async (id: string) => Object.fromEntries((await listRevisions(id)).map(x => [x.revision, x.state]));
const empty = async () => { for (const t of ['document', 'document_revision', 'document_page', 'document_model', 'stored_file']) expect(await all(`SELECT * FROM ${t}`), t).toEqual([]); expect(await all(`SELECT * FROM search_index WHERE ref LIKE 'doc:%'`)).toEqual([]); expect(store.size).toBe(0); };

/** Where a search leads, by group. */
const found = async (w: string) => Object.fromEntries((await search(w)).groups.map(g => [g.id, g.hits.map(h => h.route)]));
it('words inside a PDF lead to the right page, and follow every change', async () => {
  const {documentId: id, revisionId: a} = await add(); expect(await found('coalescing')).toEqual({page: [`#/doc/${id}?rev=${a}&page=2`]}); const b = (await addRevision(id, r('B'), pdf(), false, {open: reader(['economizer'])})).revisionId;
  expect((await found('economizer')).page).toEqual([`#/doc/${id}?rev=${b}&page=1`]); expect(await found('coalescing'), 'words only in an old revision').toEqual({});
  await editDocument(id, input({title: 'Renamed book', docNumber: 'QX7'})); expect((await found('renamed')).doc).toEqual([`#/doc/${id}`]); expect((await found('qx7')).doc).toHaveLength(1); await deleteDocument(id); expect(await found('economizer')).toEqual({}); expect(await found('renamed')).toEqual({});
});

describe('revisions', () => {
  it('a newer revision takes over and the old one is kept as superseded, file and all', async () => {
    const {documentId: id} = await add(); await addRevision(id, r('B'), pdf(), false, {open});
    expect(await states(id)).toEqual({A: 'superseded', B: 'current'}); expect(store.size).toBe(2); expect((await getDocument(id))!.revision).toBe('B');
    await addRevision(id, r('C'), pdf(), false, {open}); expect(await states(id)).toEqual({A: 'superseded', B: 'superseded', C: 'current'});
  });
  it('an older revision never displaces the current one', async () => {
    const {documentId: id} = await add({}, 'B'); await addRevision(id, r('A'), pdf(), true, {open}); expect(await states(id)).toEqual({A: 'superseded', B: 'current'});
  });
  it('the database itself refuses two current revisions', async () => {
    const {documentId: id} = await add(); await addRevision(id, r('B'), pdf(), false, {open}); await expect(run(`UPDATE document_revision SET state = 'current' WHERE document_id = ?`, [id])).rejects.toThrow(/UNIQUE/);
  });
  it('refuses a repeated revision name and leaves the current one alone', async () => {
    const {documentId: id} = await add(); await expect(addRevision(id, r('Rev. a'), pdf(), false, {open})).rejects.toThrow('Rev a is already saved'); expect(await states(id)).toEqual({A: 'current'}); expect(store.size).toBe(1);
    const second = await add({title: 'No marks', docNumber: ''}, ''); await expect(addRevision(second.documentId, r(''), pdf(), true, {open})).rejects.toThrow('no revision marked');
  });
  it('a failed newer revision leaves the old one current', async () => {
    const {documentId: id} = await add(); failTx = 'INSERT INTO document_page'; await expect(addRevision(id, r('B'), pdf(), false, {open})).rejects.toThrow(); expect(await states(id)).toEqual({A: 'current'}); expect(store.size).toBe(1);
  });
  it('can put right the wrong one being current, and swap two names', async () => {
    const {documentId: id, revisionId: a} = await add(), b = (await addRevision(id, r('B'), pdf(), false, {open})).revisionId; await makeCurrent(id, a); expect(await states(id)).toEqual({A: 'current', B: 'superseded'});
    await editDocument(id, input(), [{id: a, ...r('B', '2019-06')}, {id: b, ...r('A')}]); expect(await states(id)).toEqual({B: 'current', A: 'superseded'});
    await expect(editDocument(id, input(), [{id: a, ...r('A')}])).rejects.toThrow('already saved');
  });
  it('checks the publication date', async () => {
    for (const bad of ['June 2019', '2019-13', '2019-02-30', '19']) await expect(addDocument(input(), r('A', bad), pdf(), {open})).rejects.toThrow('publication date'); await empty();
    for (const ok of ['2019', '2020-06', '2020-02-29']) await addDocument(input(), r('A', ok), pdf(), {open});
  });
});

describe('a failed import leaves nothing behind', () => {
  const fails = async (what: RegExp, f: Blob = pdf(), o: any = {open}) => { await expect(addDocument(input(), r('A'), f, o)).rejects.toThrow(what); await empty(); };
  it('when the file will not save', async () => { failPut = true; await fails(/not enough free space/); });
  it('when it saves wrongly', async () => { corrupt = true; await fails(/did not save correctly/); });
  it('when it will not open', () => fails(/damaged/, pdf(), {open: async () => { throw Object.assign(new Error('Invalid PDF structure.'), {name: 'InvalidPDFException'}); }}));
  it('when it has a password', () => fails(/locked with a password/, pdf(), {open: async () => { throw Object.assign(new Error('No password given'), {name: 'PasswordException'}); }}));
  it('when the rows will not write', async () => { for (const t of ['INSERT INTO document(', 'INSERT INTO document_revision', 'INSERT INTO document_page']) { failTx = t; await fails(/./); } });
  it('when the person stops it', async () => { const c = new AbortController(); await fails(/Stopped/, pdf(), {open, signal: c.signal, onStep: (s: string) => s.startsWith('Reading page 2') && c.abort()}); });
  it('when it is the wrong kind, empty or huge', async () => { await fails(/not a PDF, PNG or JPG/, new File(['hello'], 'a.pdf')); await fails(/empty/, new File([], 'a.pdf')); await fails(/The most this app can take/, {size: MAX_BYTES + 1} as Blob); await fails(/HEIC/, new File(['\0\0\0\x18ftypheic'], 'a.jpg')); });
  it('and other documents keep their files', async () => { await add(); failTx = 'INSERT INTO document_page'; await expect(add()).rejects.toThrow(); expect(store.size).toBe(1); expect(await listDocuments()).toHaveLength(1); });
  it('two imports at once do not clear each other’s file', async () => { const [a, b] = await Promise.allSettled([addDocument(input(), r('A'), pdf(), {open: async () => { throw new Error('x'); }}), add()]); expect([a.status, b.status]).toEqual(['rejected', 'fulfilled']); expect(store.size).toBe(1); });
});
it('no row points at a file until the file is saved', async () => { let seen = -1; onTx = () => { seen = store.size; }; await add(); expect(seen).toBe(1); });
it('the same file twice is refused by name', async () => { const f = pdf(); await addDocument(input(), r('A'), f, {open}); await expect(addDocument(input({title: 'Copy'}), r('A'), f, {open})).rejects.toThrow('already in your library as “Service manual” (Rev A)'); expect(store.size).toBe(1); });
it('a scan with no words is marked no-text and still found by title', async () => {
  const {documentId: id} = await add({title: 'Old scan'}, 'A', {open: reader(['', '. 1'])}); expect((await getDocument(id))!.text_state).toBe('no-text'); expect(await all('SELECT * FROM document_page')).toEqual([]);
  expect((await found('scan')).doc).toEqual([`#/doc/${id}`]);
});
it('one unreadable page does not lose the manual', async () => { const o = await open(); const {documentId: id} = await add({}, 'A', {open: async () => ({...o, text: async (n: number) => { if (n === 1) throw new Error(); return 'coalescing'; }})}); expect((await listRevisions(id))[0]).toMatchObject({pages: 2, text_pages: 1, text_state: 'indexed'}); });

it('pages that could not be read are counted, said so, and can be read again', async () => {
  const o = await open(), bad = async () => ({...o, text: async (n: number) => { if (n === 1) throw new Error(); return 'coalescing'; }}), a = await add({}, 'A', {open: bad}); expect(a.unread).toBe(1); expect((await listRevisions(a.documentId))[0].unread_pages).toBe(1);
  await expect(rereadWords(a.revisionId, {open: bad})).rejects.toThrow('still cannot be read'); await rereadWords(a.revisionId, {open}); expect((await listRevisions(a.documentId))[0]).toMatchObject({unread_pages: 0, text_pages: 2}); expect((await found('alpha')).page).toHaveLength(1);
});
it('a PDF with its end missing is refused unless the person insists', async () => { const f = new File(['%PDF-1.7 half'], 'h.pdf'); await expect(addDocument(input(), r('A'), f, {open})).rejects.toThrow('end of this PDF is missing'); await empty(); expect((await addDocument(input(), r('A'), f, {open, allowShort: true})).restored).toBe(false); });
it('a file that has gone missing goes back where it was', async () => {
  const f = pdf(), a = await addDocument(input(), r('A'), f, {open}), [id] = [...store.keys()]; store.clear(); const b = await addDocument(input({title: 'Again'}), r('A'), f, {open});
  expect(b).toMatchObject({documentId: a.documentId, revisionId: a.revisionId, restored: true}); expect([...store.keys()]).toEqual([id]); expect(await listDocuments()).toHaveLength(1);
});
it('a start clears only files an interrupted import left, never one that merely looks unused', async () => {
  await add(); store.set('left', new ArrayBuffer(1)); store.set('unknown', new ArrayBuffer(1)); await tx(unsettle(['left', [...store.keys()][0]])); await clearUnsettled(); expect(store.size).toBe(2); expect(store.has('unknown')).toBe(true); expect(await all("SELECT * FROM app_state WHERE key LIKE 'unsettled%'")).toEqual([]);
});
it('an old revision can be removed, the current one cannot', async () => { const a = await add(), b = await addRevision(a.documentId, r('B'), pdf(), false, {open}); await expect(deleteRevision(a.documentId, b.revisionId)).rejects.toThrow('current revision'); await deleteRevision(a.documentId, a.revisionId); expect(await states(a.documentId)).toEqual({B: 'current'}); expect(store.size).toBe(1); });
it('notes about a removed model still say what they were about', async () => { const m = await addModel({maker: 'm1', equipmentType: 'screw', series: '', model: 'X9', note: ''}); await run('INSERT INTO note VALUES(?,?,?,?)', ['n9', 'model:' + m, 'Loud at start', now()]); await deleteModel(m); expect(await one('SELECT ref, body FROM note')).toEqual({ref: '', body: 'About “Maker One X9” (deleted): Loud at start'}); });

it('filters work together', async () => {
  const a = await addModel({maker: 'm1', equipmentType: 'screw', series: '', model: 'X1', note: ''}), v = await addModel({maker: 'm1', equipmentType: 'valve', series: '', model: 'V1', note: ''}), b = await addModel({maker: 'm2', equipmentType: 'screw', series: '', model: 'X1', note: ''});
  await add({title: 'Screw service', models: [a]}); await add({title: 'Screw parts 100%', type: 'parts', models: [a], docNumber: 'P_9'}); await add({title: 'Valve service', equipmentType: null, models: [v]}); await add({title: 'Other maker service', maker: 'm2', models: [b]});
  const t = async (f: object) => (await listDocuments(f)).map(d => d.title);
  expect(await t({})).toHaveLength(4); expect(await t({maker: 'm1', equipmentType: 'screw', model: a, type: 'service'})).toEqual(['Screw service']); expect(await t({maker: 'm2', model: a})).toEqual([]); expect(await t({equipmentType: 'valve'})).toEqual(['Valve service']);
  expect(await t({words: 'service screw'})).toEqual(['Screw service']); expect(await t({words: 'p_9'})).toEqual(['Screw parts 100%']); expect(await t({words: '100%', maker: 'm1'})).toEqual(['Screw parts 100%']); expect(await t({words: '_'})).toEqual(['Screw parts 100%']); expect(await t({words: 'coalescing'})).toEqual([]);
});
it('makers never mix', async () => {
  const m = await addModel({maker: 'm2', equipmentType: 'screw', series: '', model: 'X1', note: ''}); await expect(add({models: [m]})).rejects.toThrow('own maker'); await expect(add({maker: null, models: [m]})).rejects.toThrow('own maker'); await empty();
  await expect(addModel({maker: 'm2', equipmentType: 'screw', series: '', model: 'x1', note: ''})).rejects.toThrow('already in the list'); await expect(addMaker(' maker one ')).rejects.toThrow('already in the list');
  await tx([['INSERT INTO source(id,title,origin,updated_at) VALUES(?,?,?,?)', ['s', 'Src', 'user', now()]], ['INSERT INTO spec_value(id,model_id,name,value,source_id,locator,content_hash,updated_at) VALUES(?,?,?,?,?,?,?,?)', ['v', m, 'Name', 'text', 's', 'page x', 'h', now()]]]);
  expect(await listSpecs(m)).toMatchObject([{source: 'Src', locator: 'page x', status: 'unverified'}]); expect(await listSpecs((await addModel({maker: 'm1', equipmentType: 'screw', series: '', model: 'X1', note: ''})))).toEqual([]);
});

describe('delete', () => {
  it('removes file, rows and search, and keeps checks and notes readable', async () => {
    const {documentId: id} = await add(); await addRevision(id, r('B'), pdf(), false, {open}); const other = await add({title: 'Stays'}); const ref = 'doc:' + id;
    await tx([['INSERT INTO verification(id,target,content_hash,status,source_title,locator,document_id,verified_on,created_at) VALUES(?,?,?,?,?,?,?,?,?)', ['v', 'block:x', 'h', 'verified', 'Service manual', 'page 4', id, '2026-01-02', now()]], ['INSERT INTO favourite VALUES(?,?)', [ref, now()]], ['INSERT INTO recent VALUES(?,?)', [ref, now()]], ['INSERT INTO note VALUES(?,?,?,?)', ['n', ref, 'Ask the rep', now()]]]);
    await deleteDocument(id); expect(await getDocument(id)).toBeUndefined(); expect(store.size).toBe(1); expect((await all('SELECT DISTINCT document_id AS d FROM document_revision')).map(x => x.d)).toEqual([other.documentId]); expect(await all('SELECT * FROM search_index WHERE ref = ?', [ref])).toEqual([]);
    expect(await one('SELECT * FROM verification')).toMatchObject({status: 'verified', source_title: 'Service manual', locator: 'page 4', document_id: null}); expect(await all('SELECT * FROM favourite')).toEqual([]); expect(await all('SELECT * FROM recent')).toEqual([]);
    expect(await one('SELECT * FROM note')).toMatchObject({ref: '', body: 'About “Service manual” (deleted): Ask the rep'});
  });
  it('leaves everything if it fails part way', async () => { const {documentId: id} = await add(); failTx = 'DELETE FROM stored_file'; await expect(deleteDocument(id)).rejects.toThrow(); expect(await getDocument(id)).toBeTruthy(); expect(store.size).toBe(1); });
  it('sample documents cannot be changed', async () => { await run(`INSERT INTO document(id,title,doc_type,origin,updated_at) VALUES('p','Pack','service','pack','')`); for (const f of [() => deleteDocument('p'), () => editDocument('p', input()), () => addRevision('p', r('Z'), pdf(), false, {open})]) await expect(f()).rejects.toThrow('comes with the app'); expect(store.size).toBe(0); });
  it('models and makers', async () => { const mk = await addMaker('New Co'), m = await addModel({maker: mk, equipmentType: 'screw', series: '', model: 'N', note: ''}); const {documentId: id} = await add({maker: mk, models: [m]}); await expect(deleteMaker(mk)).rejects.toThrow('first'); await deleteModel(m); expect(await listModels(mk)).toEqual([]); expect(await getDocument(id)).toBeTruthy(); await expect(deleteMaker('m1')).rejects.toThrow('Only makers you added'); await deleteDocument(id); await deleteMaker(mk); });
});

describe('shipped samples', () => {
  const root = new URL('../public/', import.meta.url);
  it('belong only to the made-up maker, carry no digits and are stamped on every page', () => {
    for (const d of documents) { expect(manufacturers.find(m => m.id === d.manufacturer)?.sample).toBe(true); expect(d.sample).toBe(true); for (const m of d.models ?? []) expect(packModels.find(x => x.id === m)?.manufacturer).toBe(d.manufacturer); expect(d.revisions.filter(x => x.state === 'current')).toHaveLength(1); expect(d.title + d.docNumber).not.toMatch(/\d/); }
    expect(documents.flatMap(d => d.revisions.map(x => x.asset.slice(8))).sort()).toEqual(readdirSync(new URL('samples/', root)).sort());
  });
  it('open, and their words match what the app searches', async () => {
    const flat = (s: string) => s.replace(/\s+/g, '');
    for (const v of documents.flatMap(d => d.revisions)) { const doc = await openDoc(new Blob([readFileSync(new URL(v.asset, root))]), 'application/pdf'); expect(doc.pages).toBe(v.pages); for (let n = 1; n <= doc.pages; n++) { const t = await doc.text(n); expect(t).toContain('SAMPLE — NOT A REAL MANUAL'); expect(t).not.toMatch(/\d/); for (const line of v.text[n - 1].split('\n')) expect(flat(t)).toContain(flat(line)); } doc.close(); }
  });
  it('damaged and locked files say so in plain words', async () => {
    await expect(openDoc(new Blob(['%PDF-1.7 rubbish']), 'application/pdf')).rejects.toThrow('damaged'); const whole = readFileSync(new URL('samples/sample-wiring-diagram.pdf', root)); await expect(openDoc(new Blob([whole.subarray(0, 200)]), 'application/pdf')).rejects.toThrow('damaged');
  });
});
it('knows a file by its contents, not its name', () => { const b = (s: string) => Uint8Array.from(s, c => c.charCodeAt(0)); expect(sniff(b('\x89PNG\r\n'))).toBe('image/png'); expect(sniff(b('\xff\xd8\xff\xe0'))).toBe('image/jpeg'); expect(sniff(b('junk\n%PDF-1.4'))).toBe('application/pdf'); expect(sniff(b('PK'))).toBeNull(); });
it('the viewer files copied into the app match the installed pdf.js', () => { const v = JSON.parse(readFileSync(new URL('../node_modules/pdfjs-dist/package.json', import.meta.url), 'utf8')).version; expect(readFileSync(new URL('../public/pdfjs/VERSION', import.meta.url), 'utf8').trim()).toBe(v); for (const f of ['pdf.worker.js', 'wasm/jbig2.wasm', 'wasm/openjpeg.wasm', 'cmaps/UniJIS-UTF16-H.bcmap', 'standard_fonts/LiberationSans-Regular.ttf']) expect(readFileSync(new URL('../public/pdfjs/' + f, import.meta.url)).length).toBeGreaterThan(100); });
