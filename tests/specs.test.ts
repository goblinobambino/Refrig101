/** Figures copied from makers' documents. The made-up words used as values here are deliberately not figures. */
import {beforeEach, describe, expect, it} from 'vitest';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {freshDb} from './db';
import {all, one, run} from '../src/db/client';
import {addDocument, addMaker, addModel, addRevision, deleteDocument, deleteModel, deleteRevision, editDocument, makeCurrent, type DocInput} from '../src/db/documents';
import {addSpec, deleteSpec, editSpec, getSpec, groupSpecs, listSpecs, specsFrom, type SpecInput, type SpecRow, type SpecSource} from '../src/db/specs';
import {block, saveCheck, undoCheck} from '../src/db/repo';
import {search} from '../src/db/search';
import {installPack} from '../src/db/pack';
import {makeBackup, myCounts, openBackup} from '../src/db/backup';
import {pack} from '../src/data/pack';
import type {OpenDoc} from '../src/domain/pdf';

let d: Awaited<ReturnType<typeof freshDb>>, maker = '', other = '', model = '', twin = '', foreign = '', serial = 0;
const pdf = () => new File([`%PDF-1.7 ${++serial} %%EOF`], `f${serial}.pdf`), open = async (): Promise<OpenDoc> => ({pages: 3, size: async () => ({w: 1, h: 1}), draw: () => ({done: Promise.resolve(), cancel: () => {}}), text: async n => `leaf ${n}`, close: () => {}});
const book = (p: Partial<DocInput> = {}): DocInput => ({title: 'Service manual', type: 'service', maker, equipmentType: null, models: [], docNumber: 'SM-X', ...p});
const add = (p: Partial<DocInput> = {}, rev = 'A') => addDocument(book(p), {revision: rev, pubDate: ''}, pdf(), {open}), newer = (id: string, rev = 'B') => addRevision(id, {revision: rev, pubDate: ''}, pdf(), false, {open});
const spec = (p: Partial<SpecInput> = {}): SpecInput => ({name: 'Oil pressure', value: 'alpha – beta', unit: 'units', conditions: 'at full load', ...p}), at = (revisionId: string, page = 2): SpecSource => ({kind: 'document', revisionId, page});
const typed = (p: object = {}): SpecSource => ({kind: 'typed', title: 'Paper manual', publisher: 'Maker', docNumber: 'PM', revision: 'C', pubDate: '', locator: 'Section B', ...p}), good = {status: 'verified' as const, title: 'Service manual', locator: 'Page 2'};
const state = async (id: string) => { const s = (await getSpec(id))!; return [s.status, s.check_lapsed]; }, m = (name: string, mk: string) => addModel({maker: mk, equipmentType: 'motor', series: '', model: name, note: ''});
beforeEach(async () => { d = await freshDb(); await installPack(pack); maker = await addMaker('Testco'); other = await addMaker('Otherco'); model = await m('T1', maker); twin = await m('T2', maker); foreign = await m('T1', other); });

describe('one model, one source', () => {
  it('keeps the value as the exact text typed, unverified, with its document, revision and page', async () => {
    const a = await add(), id = await addSpec(model, spec(), at(a.revisionId)); expect(await listSpecs(model)).toMatchObject([{id, name: 'Oil pressure', value: 'alpha – beta', unit: 'units', conditions: 'at full load', source: 'Service manual', publisher: 'Testco', doc_number: 'SM-X', source_revision: 'A', document_id: a.documentId, revision_id: a.revisionId, page: 2, locator: 'Page 2 of the file', status: 'unverified', stale: 0, gone: 0}]);
    expect(await listSpecs(twin)).toEqual([]); expect(await listSpecs(foreign)).toEqual([]); expect(await all('SELECT * FROM verification')).toEqual([]); expect(await specsFrom(a.documentId)).toHaveLength(1);
  });
  it('takes a typed source, and one source row serves every spec from it', async () => {
    await addSpec(model, spec(), typed()); await addSpec(model, spec({name: 'Oil level'}), typed({locator: 'Section D'})); await addSpec(twin, spec(), typed()); expect(await all("SELECT title FROM source WHERE origin='user'")).toHaveLength(1);
    await addSpec(model, spec({name: 'Third'}), typed({revision: 'Rev. D'})); expect((await all("SELECT revision FROM source WHERE origin='user' ORDER BY 1")).map(x => x.revision)).toEqual(['C', 'D']);
  });
  it('refuses anything missing, in plain words, and leaves nothing behind', async () => {
    const a = await add(), b = await add({maker: other}), sample = (await one("SELECT r.id FROM document_revision r JOIN document d ON d.id=r.document_id WHERE d.is_sample=1"))!.id, fails = (w: RegExp, p: Promise<unknown>) => expect(p).rejects.toThrow(w);
    await fails(/Enter what the value is/, addSpec(model, spec({name: ' '}), at(a.revisionId))); await fails(/exactly as it is printed/, addSpec(model, spec({value: '\u00a0'}), at(a.revisionId))); await fails(/Say where/, addSpec(model, spec(), undefined as any));
    await fails(/Choose the document/, addSpec(model, spec(), at('nope'))); for (const n of [0, -1, 1.5, NaN]) await fails(/Enter the page/, addSpec(model, spec(), at(a.revisionId, n))); await fails(/has 3 pages/, addSpec(model, spec(), at(a.revisionId, 4)));
    await fails(/title of the document/, addSpec(model, spec(), typed({title: ''}))); await fails(/page or section/, addSpec(model, spec(), typed({locator: ' '}))); await fails(/publication date/, addSpec(model, spec(), typed({pubDate: 'last year'})));
    await fails(/filed under Otherco/, addSpec(model, spec(), at(b.revisionId))); await fails(/sample/, addSpec(model, spec(), at(sample))); await fails(/made up/, addSpec('sample-model-1', spec(), typed())); await fails(/Choose the model/, addSpec('none', spec(), typed()));
    expect(await all('SELECT * FROM spec_value')).toEqual([]); expect(await all("SELECT * FROM source WHERE origin='user'")).toEqual([]); await addSpec(model, spec(), at((await add({maker: null})).revisionId)); await addSpec(model, spec(), at(a.revisionId)); await fails(/already saved/, addSpec(model, spec({name: 'oil  PRESSURE'}), at(a.revisionId, 3)));
  });
  it('a change of source never alters another spec, and a source nobody uses goes', async () => {
    const a = await addSpec(model, spec(), typed()), b = await addSpec(twin, spec(), typed()); await editSpec(a, spec(), typed({title: 'Another book'})); expect((await getSpec(b))!.source).toBe('Paper manual'); expect((await getSpec(a))!.model_id).toBe(model);
    await deleteSpec(b); expect((await all("SELECT title FROM source WHERE origin='user'"))).toEqual([{title: 'Another book'}]); await expect(editSpec(b, spec())).rejects.toThrow(/no longer/);
  });
});

describe('checking', () => {
  it('needs a title, page and date, and only then is it verified', async () => {
    const id = await addSpec(model, spec(), typed()), t = 'spec:' + id; for (const bad of [{title: ''}, {locator: ' '}, {date: ''}, {date: '2999-01-01'}]) await expect(saveCheck(t, {...good, ...bad}), JSON.stringify(bad)).rejects.toThrow(); expect(await state(id)).toEqual(['unverified', 0]);
    await saveCheck(t, good); expect(await state(id)).toEqual(['verified', 0]); expect((await block(t))!.b).toMatchObject({status: 'verified', v_title: 'Service manual', body: expect.stringContaining('Oil pressure: alpha – beta units')}); await undoCheck(t); expect(await state(id)).toEqual(['unverified', 0]);
    const seenHash = (await block(t))!.b.content_hash; await editSpec(id, spec({value: 'gamma'})); await expect(saveCheck(t, {...good, seenHash})).rejects.toThrow(/changed while/);
  });
  it('lapses when the value, unit, conditions, name, page or source changes', async () => {
    for (const change of [{value: 'x'}, {unit: 'x'}, {conditions: ''}, {name: 'x'}]) { const id = await addSpec(model, spec(), typed()); await saveCheck('spec:' + id, good); await editSpec(id, spec(change)); expect(await state(id), JSON.stringify(change)).toEqual(['unverified', 1]); await deleteSpec(id); }
    for (const change of [{title: 'x'}, {publisher: 'x'}, {docNumber: 'x'}, {revision: 'x'}, {pubDate: '2020'}, {locator: 'x'}]) { const id = await addSpec(model, spec(), typed()); await saveCheck('spec:' + id, good); await editSpec(id, spec(), typed(change)); expect(await state(id), JSON.stringify(change)).toEqual(['unverified', 1]); await deleteSpec(id); }
    expect(await all('SELECT * FROM verification')).toEqual([]);
  });
  it('correcting the document carries over to its specs: a title does not undo a check, a number or revision does', async () => {
    const a = await add(), id = await addSpec(model, spec(), at(a.revisionId)); await saveCheck('spec:' + id, good); await editDocument(a.documentId, book({title: 'Service handbook'})); expect(await getSpec(id)).toMatchObject({source: 'Service handbook', status: 'verified'});
    await editDocument(a.documentId, book(), [{id: a.revisionId, revision: 'A1', pubDate: '2020'}]); expect(await getSpec(id)).toMatchObject({source_revision: 'A1', pub_date: '2020', status: 'unverified', check_lapsed: 1}); await editDocument(a.documentId, book({docNumber: 'N'}), [{id: a.revisionId, revision: 'A', pubDate: ''}]); expect(await state(id)).toEqual(['unverified', 1]);
    await expect(editDocument(a.documentId, book({maker: other}))).rejects.toThrow(/T1 came from this document/); expect((await getSpec(id))!.publisher).toBe('Testco');
  });
});

describe('out of date', () => {
  it('a newer revision makes it outdated, points to the new one, and no check can hide that', async () => {
    const a = await add(), id = await addSpec(model, spec(), at(a.revisionId)); await saveCheck('spec:' + id, good); const b = await newer(a.documentId);
    expect(await getSpec(id)).toMatchObject({status: 'outdated', stale: 1, current_id: b.revisionId, current_revision: 'B', source_revision: 'A', revision_id: a.revisionId}); await expect(saveCheck('spec:' + id, good)).rejects.toThrow(/Rev B has taken over/); expect((await block('spec:' + id))!.b).toMatchObject({status: 'outdated', verified_on: null});
    expect((await search('oil pressure')).groups.find(g => g.id === 'spec')!.hits[0].status).toBe('outdated'); await makeCurrent(a.documentId, a.revisionId); expect(await state(id)).toEqual(['verified', 0]); await makeCurrent(a.documentId, b.revisionId);
    await editSpec(id, spec(), at(b.revisionId, 1)); expect(await getSpec(id)).toMatchObject({status: 'unverified', stale: 0, check_lapsed: 1, page: 1, source_revision: 'B'});
  });
  it('stays outdated when the old revision itself is deleted', async () => { const a = await add(), id = await addSpec(model, spec(), at(a.revisionId)); await newer(a.documentId); await deleteRevision(a.documentId, a.revisionId); expect(await getSpec(id)).toMatchObject({status: 'outdated', revision_id: null, gone: 0, source_revision: 'A'}); });
  it('one taken from an old revision is outdated from the start', async () => { const a = await add(); await newer(a.documentId); expect(await state(await addSpec(model, spec(), at(a.revisionId)))).toEqual(['outdated', 0]); });
});

it('sources that disagree both stay, and are only compared within one model', async () => {
  const a = await add(); await addSpec(model, spec(), at(a.revisionId)); await addSpec(foreign, spec({value: 'delta'}), typed()); const clash = async () => groupSpecs(await listSpecs(model)).map(g => [g.rows.map(r => r.value), g.clash]);
  expect(await clash()).toEqual([[['alpha – beta'], '']]); const b = await addSpec(model, spec({name: 'oil pressure ', value: 'gamma'}), typed()); expect(await clash()).toEqual([[['alpha – beta', 'gamma'], 'sources']]);
  await editSpec(b, spec({value: 'ALPHA –  beta'})); expect((await clash())[0][1]).toBe(''); await editSpec(b, spec({value: 'gamma', conditions: 'standing still'})); expect((await clash())[0][1]).toBe('conditions'); await editSpec(b, spec({value: 'gamma', conditions: ''})); expect((await clash())[0][1]).toBe('sources'); await editSpec(b, spec({unit: 'others'})); expect((await clash())[0][1]).toBe('sources');
});
it('deleting the document keeps the spec, its source as text and its check, and it can still be corrected', async () => {
  const a = await add(), id = await addSpec(model, spec(), at(a.revisionId)); await saveCheck('spec:' + id, good); await deleteDocument(a.documentId); expect(await getSpec(id)).toMatchObject({value: 'alpha – beta', source: 'Service manual', doc_number: 'SM-X', source_revision: 'A', locator: 'Page 2 of the file', document_id: null, revision_id: null, gone: 1, stale: 0, status: 'verified'});
  await editSpec(id, spec({value: 'gamma'})); expect(await getSpec(id)).toMatchObject({gone: 1, status: 'unverified', check_lapsed: 1});
});
it('deleting a model takes its specs, checks and sources, and nobody else’s', async () => {
  const id = await addSpec(model, spec(), typed()); await saveCheck('spec:' + id, good); await addSpec(twin, spec(), typed({title: 'Kept'})); await deleteModel(model); expect(await all('SELECT model_id FROM spec_value')).toEqual([{model_id: twin}]); expect(await all('SELECT * FROM verification')).toEqual([]); expect(await all("SELECT title FROM source WHERE origin='user'")).toEqual([{title: 'Kept'}]); expect((await search('oil pressure t1')).groups.flatMap(g => g.hits).filter(h => h.ref === 'spec:' + id)).toEqual([]);
});
it('is found by name, model and maker, and shows its source, page and status', async () => {
  const a = await add(), id = await addSpec(model, spec({name: 'Crankcase widget'}), at(a.revisionId)), hits = async (q: string) => (await search(q)).groups.find(g => g.id === 'spec')?.hits ?? [];
  for (const q of ['crankcase widget', 'widget T1', 'widget testco']) expect(await hits(q), q).toMatchObject([{ref: 'spec:' + id, title: 'Crankcase widget', status: 'unverified', route: `#/model/${model}?spec=${id}`, sub: 'Testco T1 · alpha – beta units (at full load) · Service manual · Rev A · Page 2 of the file'}]);
  await editSpec(id, spec({name: 'Renamed gizmo'})); expect(await hits('widget')).toEqual([]); expect(await hits('gizmo')).toHaveLength(1); await installPack(pack, true); expect(await hits('gizmo')).toHaveLength(1); await deleteSpec(id); expect(await hits('gizmo')).toEqual([]);
});

describe('backup', () => {
  const edit = async (f: File, change: (j: any) => void) => { const z = unzipSync(new Uint8Array(await f.arrayBuffer())), j = JSON.parse(strFromU8(z['data.json'])); change(j); z['data.json'] = strToU8(JSON.stringify(j)); return new Blob([zipSync(z) as BlobPart]); };
  const picture = async () => JSON.stringify([await all('SELECT * FROM spec_value ORDER BY id'), await all("SELECT * FROM source WHERE origin='user' ORDER BY id"), await all('SELECT * FROM verification ORDER BY id')]);
  let file: File, doc: string, id: string, loose: string; beforeEach(async () => { const a = await add(); doc = await addSpec(model, spec(), at(a.revisionId)); id = await addSpec(twin, spec(), typed()); loose = doc; await saveCheck('spec:' + id, good); file = (await makeBackup(true)).file; });
  it('brings back specs, sources and checks on another phone, and replaces what was there', async () => {
    const was = await picture(); expect((await myCounts()).specs).toBe(2); await freshDb(); await installPack(pack); const o = await openBackup(file); expect(o.counts.specs).toBe(2); await o.apply(); expect(await picture()).toBe(was); expect(await state(id)).toEqual(['verified', 0]); expect((await getSpec(doc))!.page).toBe(2); expect((await search('oil pressure')).groups.find(g => g.id === 'spec')!.hits).toHaveLength(2);
    await addSpec(model, spec({name: 'Later'}), typed()); await (await openBackup(file)).apply(); expect(await picture()).toBe(was); expect(await all('PRAGMA foreign_key_check')).toEqual([]);
  });
  it('one from before specs existed still restores', async () => { const old = await edit(file, j => { j.schema = 3; for (const t of ['spec_value', 'source', 'job', 'drawing']) delete j.data[t]; delete j.around.equipment_model; j.data.verification = []; }); await (await openBackup(old)).apply(); expect(await all('SELECT * FROM spec_value')).toEqual([]); expect(await all("SELECT id FROM equipment_model WHERE origin='user'")).toHaveLength(3); });
  it('refuses a spec the app would not have saved, and changes nothing', async () => {
    const was = await picture(), S = (p: object, i = 1) => (j: any) => Object.assign(j.data.spec_value[i], p), O = (p: object, i = 1) => (j: any) => Object.assign(j.data.source[i], p), docOf = (j: any) => j.data.spec_value.findIndex((x: any) => x.id === loose);
    for (const [n, c] of Object.entries<(j: any) => void>({'verified base': S({base_status: 'verified'}), 'odd base': S({base_status: 'outdated'}), 'no value': S({value: ' '}), 'no name': S({name: ''}), 'no page': S({locator: ' '}), 'no model': S({model_id: 'none'}), 'no source': S({source_id: 'none'}), 'shipped source': O({origin: 'pack'}), 'ai source': O({origin: 'ai'}), 'no title': O({title: ''}), link: O({url: 'https://x.example'}), 'bad date': O({pub_date: 'soon'}), 'missing table': j => { delete j.data.spec_value; }, 'missing sources': j => { delete j.data.source; }, 'same spec twice': j => { j.data.spec_value.push(j.data.spec_value[0]); },
      'page not in the file': j => { j.data.spec_value[docOf(j)].locator = 'Page 9 of the file'; }, 'other revision': j => { j.data.source.find((x: any) => x.document_id).revision = 'Z'; }, 'another maker’s model': j => { j.data.spec_value[docOf(j)].model_id = foreign; }, 'typed source with a document': j => { j.data.source.find((x: any) => !x.document_id).document_id = j.data.document[0].id; }, 'number for text': S({value: 5}), 'check with no page': j => { j.data.verification[0].locator = ''; }})) await expect(openBackup(await edit(file, c)), n).rejects.toThrow(/damaged/);
    expect(await picture()).toBe(was);
  });
  it('a check made on other figures, another unit or another model does not make it verified', async () => {
    for (const c of [{value: 'forged'}, {unit: 'forged'}, {conditions: 'forged'}, {model_id: foreign}]) { await (await openBackup(await edit(file, j => { const s = j.data.spec_value.find((x: any) => x.id === id); Object.assign(s, c); }))).apply(); expect(await state(id), JSON.stringify(c)).toEqual(['unverified', 1]); }
    await (await openBackup(await edit(file, j => { const s = j.data.spec_value.find((x: any) => x.id === id); Object.assign(s, {value: 'forged', content_hash: 'same'}); j.data.verification[0].content_hash = 'same'; }))).apply(); expect(await state(id)).toEqual(['unverified', 1]);
    await (await openBackup(await edit(file, j => { j.data.verification[0].target = 'spec:gone'; }))).apply(); expect(await all('SELECT * FROM verification')).toEqual([]);
  });
  it('a model the app now ships takes over its specs, and a good check goes with them', async () => {
    await freshDb(); const p = structuredClone(pack); p.version += 'x'; p.manufacturers.push({id: 'mk', name: 'TESTCO'}); p.models.push({id: 'pm', manufacturer: 'mk', equipmentType: 'motor', model: 'T2'}); await installPack(p);
    await (await openBackup(file)).apply(); expect((await getSpec(id))!.model_id).toBe('pm'); expect(await state(id)).toEqual(['verified', 0]); expect(await state(doc)).toEqual(['unverified', 0]);
  });
  it('a shipped model that a later version drops still comes back with its specs', async () => {
    await freshDb(); const p = structuredClone(pack); p.version += 'x'; p.manufacturers.push({id: 'mk', name: 'Shipco'}); p.models.push({id: 'pm', manufacturer: 'mk', equipmentType: 'motor', model: 'S1'}); await installPack(p); const s = await addSpec('pm', spec(), typed()); const f = (await makeBackup(true)).file;
    await freshDb(); await installPack(pack); await (await openBackup(f)).apply(); expect(await getSpec(s)).toMatchObject({model: 'S1', maker: 'Shipco'}); await installPack(pack, true); expect(await getSpec(s)).toMatchObject({model: 'S1', maker: 'Shipco'});
  });
});
it('the database itself holds no verified spec', async () => { const id = await addSpec(model, spec(), typed()); await expect(run("UPDATE spec_value SET base_status='verified' WHERE id=?", [id])).rejects.toThrow(/CHECK/); });
