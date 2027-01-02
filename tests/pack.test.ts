import {beforeEach, expect, test} from 'vitest';
import {freshDb, userRows} from './db';
import {installPack} from '../src/db/pack';
import {block, counts, entry, favourites, notes, recents, resolve, saveCheck, saveNote, toggleFavourite, trackView, undoCheck, RECENT_CAP, claimId, checkProblem} from '../src/db/repo';
import {pack, notesFor, type BuiltPack} from '../src/data/pack';
import {CALCS} from '../src/domain/calculators';
import {FITTINGS, SETS, tableEntryId} from '../src/data/tables';
import {search} from '../src/db/search';

let next = 0; let d: Awaited<ReturnType<typeof freshDb>>; const copy = (f: (p: BuiltPack) => void = () => {}) => { const p = structuredClone(pack); f(p); p.version += '-' + ++next; return p; }, of = (p: BuiltPack, id: string) => p.entries.find(e => e.id === id)!;
beforeEach(async () => { d = await freshDb(); await installPack(pack); });
const good = {status: 'verified' as const, title: 'ASME B36.10M', locator: 'Table 1'};

test('every built-in tool and table is an entry with one claim per table, a source and an honest status', async () => {
  const ids = ['pipe', 'threads', 'r717', 'supports', 'checks', ...CALCS.map(c => 'calc-' + c.id), ...FITTINGS.map(t => tableEntryId(t.fam, t.id))];
  for (const id of ids) { const e = await entry(id); expect(e, id).toBeTruthy(); expect(e!.e.status, id).not.toBe('verified'); expect(e!.e.route, id).not.toMatch(/^#\/e\//); expect(e!.blocks.every(b => /not yet checked by a person/i.test(b.status_note)), id).toBe(true); if (!id.startsWith('calc-')) if (id !== 'checks') expect(e!.sources.length, id).toBeGreaterThan(0); }
  expect((await entry('pipe'))!.blocks.map(b => [b.id, b.claim, b.field])).toEqual([['pipe.values', 'fact', 'values']]);
  const s = (await entry('supports'))!; expect(s.e.route).toBe('#/calc/support'); expect(s.blocks.map(b => b.id)).toEqual(SETS.supports.tables.map((_, i) => 'supports.values' + (i ? '.' + (i + 1) : '')));
  expect(claimId('table-supports-iiar2-2014.values')).toBe('supports.values.2'); expect((await block('table-threads-npt.values'))!.b.id).toBe('threads.values'); expect(notesFor(ids.at(-1)!)!.confirm.length).toBeGreaterThan(0);
  expect(d.rows('SELECT count(*) AS n FROM entry')[0].n).toBe(pack.entries.length); expect(d.rows('PRAGMA foreign_key_check')).toEqual([]);
});
test('installs once per version, and again when anything in it changes', async () => { expect(await installPack(pack)).toBe(false); expect(await installPack(copy())).toBe(true); });

test('a new pack keeps everything the person made, including rows that point at pack rows', async () => {
  const m = pack.manufacturers.find(x => !x.sample)!, model = pack.models[0], doc = pack.documents[0];
  d.exec(`INSERT INTO manufacturer(id,name,origin,updated_at) VALUES('u-m','My Maker','user',''); INSERT INTO equipment_model(id,manufacturer_id,equipment_type_id,model,origin,updated_at) VALUES('u-x','${m.id}','motor','Mine','user','');
    INSERT INTO stored_file VALUES('f1','a.pdf','application/pdf',3,'x',''); INSERT INTO document(id,title,doc_type,manufacturer_id,equipment_type_id,origin,updated_at) VALUES('u-d','My manual','service','${m.id}','motor','user','');
    INSERT INTO document_revision(id,document_id,revision,state,file_id,added_at) VALUES('u-r','u-d','A','current','f1',''); INSERT INTO document_model VALUES('u-d','u-x'),('u-d','${model.id}'); INSERT INTO setting VALUES('units','"mm"')`);
  await saveNote({ref: 'entry:pipe@2', body: 'mine'}); await toggleFavourite('maker:' + m.id); await trackView('entry:pipe@2'); await saveCheck('pipe.values', {...good, documentId: doc.id});
  const before = userRows(d.rows);
  await installPack(copy()); expect(userRows(d.rows)).toBe(before); expect((await entry('pipe'))!.e.status).toBe('verified');
  // the pack drops the maker, the equipment type, the model and the document they point at
  await installPack(copy(p => { p.manufacturers = p.manufacturers.filter(x => x.id !== m.id); p.equipmentTypes = p.equipmentTypes.filter(t => t.id !== 'motor'); for (const e of p.entries) e.applies = []; p.models = []; p.documents = []; }));
  expect(userRows(d.rows)).toBe(before); expect(d.rows('PRAGMA foreign_key_check')).toEqual([]); expect(d.rows('SELECT name FROM manufacturer WHERE id=?', [m.id])).toEqual([{name: m.name}]);
  expect(d.rows("SELECT id FROM manufacturer WHERE origin='pack' ORDER BY id").length).toBe(pack.manufacturers.length); expect(d.rows("SELECT id,model FROM equipment_model WHERE origin='pack'")).toEqual([{id: model.id, model: model.model}]);
  await installPack(copy()); expect(userRows(d.rows)).toBe(before);
});
test('names can swap between packs, and one the person already added is shared, not duplicated', async () => {
  d.exec("INSERT INTO manufacturer(id,name,origin,updated_at) VALUES('u-m','newco','user','')");
  await installPack(copy(p => { const [a, b] = p.manufacturers; [a.name, b.name] = [b.name, a.name]; p.manufacturers.push({id: 'newco', name: 'NewCo'}); p.models.push({id: 'nm', manufacturer: 'newco', equipmentType: 'motor', model: 'Z'}); }));
  expect(d.rows('SELECT name FROM manufacturer WHERE id=?', [pack.manufacturers[0].id])[0].name).toBe(pack.manufacturers[1].name); expect(d.rows("SELECT manufacturer_id AS m FROM equipment_model WHERE id='nm'")).toEqual([{m: 'u-m'}]); expect(d.rows("SELECT id FROM manufacturer WHERE name='NEWCO'")).toEqual([{id: 'u-m'}]);
});
test('a revision the person added to a pack document stays current', async () => {
  const doc = pack.documents[0]; d.exec(`INSERT INTO stored_file VALUES('f','a','application/pdf',1,'x',''); UPDATE document_revision SET state='superseded' WHERE document_id='${doc.id}'; INSERT INTO document_revision(id,document_id,revision,state,file_id,added_at) VALUES('u-r','${doc.id}','Z','current','f','')`);
  await installPack(copy()); expect(d.rows("SELECT id FROM document_revision WHERE document_id=? AND state='current'", [doc.id])).toEqual([{id: 'u-r'}]);
});
test('a check survives a new pack and lapses only when that claim changed', async () => {
  const other = pack.entries.find(e => e.kind === 'topic')!; await saveCheck('pipe.values', good); await saveCheck(`${other.id}.${other.blocks[0].field}`, good); await saveCheck('table-buttweld-bw-90lr.values', good); await saveCheck('table-buttweld-bw-45.values', good);
  await installPack(copy(p => { of(p, other.id).blocks[0].body += ' Changed.'; const t = of(p, 'table-buttweld-bw-45').blocks[0]; t.data = t.data!.replace(/\d(?=\D*$)/, '9'); of(p, 'pipe').blocks[0].statusNote = 'Reworded.'; }));
  const s = async (id: string) => { const {b} = (await block(id))!; return [b.status, b.check_lapsed]; };
  expect(await s('pipe.values')).toEqual(['verified', 0]); expect(await s('table-buttweld-bw-90lr')).toEqual(['verified', 0]); expect(await s('table-buttweld-bw-45')).toEqual(['unverified', 1]); expect((await s(`${other.id}.${other.blocks[0].field}`))[1]).toBe(1);
});
test('a pack that does not fit leaves the old one untouched', async () => {
  const all = () => JSON.stringify([d.rows('SELECT * FROM entry'), d.rows('SELECT * FROM manufacturer'), d.rows('SELECT rowid,ref FROM search_index'), d.rows('SELECT * FROM app_state')]), before = all();
  await expect(installPack(copy(p => { of(p, 'pipe').category = 'no-such-category'; }))).rejects.toThrow(); await expect(installPack(copy(p => { (of(p, 'pipe').blocks[0] as any).status = 'verified'; }))).rejects.toThrow(/CHECK/); expect(all()).toBe(before);
});

test('checking a claim: what is needed, undo, and outdated', async () => {
  for (const bad of [{...good, title: ' '}, {...good, locator: ''}, {...good, date: '2026-02-30'}, {...good, date: ''}, {...good, date: '2999-01-01'}]) { expect(checkProblem(bad)).not.toBe(''); await expect(saveCheck('pipe.values', bad)).rejects.toThrow(); }
  await expect(saveCheck('pipe.values', {...good, seenHash: 'old'})).rejects.toThrow(/changed/); await saveCheck('pipe.values', good); await saveCheck('pipe.values', {status: 'outdated'});
  expect((await block('pipe'))!.b.status).toBe('outdated'); await undoCheck('pipe.values'); expect((await block('pipe'))!.b.status).toBe('verified'); await undoCheck('pipe.values'); expect((await block('pipe'))!.b.status).toBe('unverified');
});
test('favourites, recents and notes', async () => {
  const a = 'entry:pipe@1-1/2'; expect(await toggleFavourite(a)).toBe(true); expect((await favourites())[0]).toMatchObject({title: '1-1/2" · Pipe size', route: '#/pipe?size=1-1/2', status: 'unverified'}); expect(await toggleFavourite(a)).toBe(false);
  await trackView('entry:pipe@2'); await trackView('entry:r717'); await trackView('entry:pipe@4'); expect((await recents()).map(r => r.ref)).toEqual(['entry:pipe@4', 'entry:r717']);
  for (let i = 0; i < 70; i++) await trackView('entry:x' + i); expect(d.rows('SELECT count(*) AS n FROM recent')[0].n).toBe(RECENT_CAP);
  const id = await saveNote({ref: 'entry:pipe', body: ' hello '}); await saveNote({id, ref: 'entry:pipe', body: 'changed'}); expect((await notes()).map(n => [n.body, n.on!.title])).toEqual([['changed', 'Pipe size']]); expect(await saveNote({id, body: ''})).toBe(''); expect(await notes()).toEqual([]);
  expect(await resolve(['entry:checks', 'entry:gone', 'nonsense', 'maker:frick', 'model:sample-model-1', 'doc:sample-service-manual'])).toMatchObject([{title: 'Calculator checks', route: '#/checks'}, {missing: true}, {missing: true}, {title: 'Frick', route: '#/maker/frick'}, {route: '#/model/sample-model-1', sample: true}, {route: '#/doc/sample-service-manual', sample: true}]);
});
test('the installed pack is searchable', async () => { expect((await search('pipe')).groups[0].hits[0].route).toBe('#/pipe'); });

test('favourites, notes, history and checks follow an entry to its new id', async () => {
  const one = (q: string) => d.rows(q).map(r => Object.values(r)[0]);
  await toggleFavourite('entry:pipe@2'); await toggleFavourite('entry:threads'); await trackView('entry:pipe@2'); await saveNote({ref: 'entry:pipe@2', body: 'mine'}); await saveCheck('pipe.values', {...good});
  const renamed = (p: BuiltPack) => { of(p, 'pipe').id = 'pipe-sizes'; p.renames = {pipe: 'pipe-mid', 'pipe-mid': 'pipe-sizes'}; }; // renamed twice, and this phone missed the version between
  await installPack(copy(renamed));
  expect(one('SELECT ref FROM favourite ORDER BY ref')).toEqual(['entry:pipe-sizes@2', 'entry:threads']); expect(one('SELECT ref FROM recent')).toEqual(['entry:pipe-sizes@2']); expect(d.rows('SELECT ref,body FROM note')).toEqual([{ref: 'entry:pipe-sizes@2', body: 'mine'}]);
  expect((await entry('pipe-sizes'))!.e.status).toBe('verified'); expect(await entry('pipe')).toBeNull();
  await installPack(copy(p => { renamed(p); of(p, 'pipe-sizes').blocks[0].body += ' Changed.'; })); expect((await entry('pipe-sizes'))!.e.status).not.toBe('verified');
});
test('following a new id never overwrites what is already saved there', async () => {
  await saveCheck('pipe.values', {...good, title: 'Old'}); await saveCheck('threads.values', {...good, title: 'New'}); await toggleFavourite('entry:pipe'); await toggleFavourite('entry:threads'); await saveNote({ref: 'entry:pipe', body: 'a'}); await saveNote({ref: 'entry:threads', body: 'b'});
  const kept = d.rows("SELECT * FROM verification WHERE target='block:threads.values'"), fav = d.rows("SELECT * FROM favourite WHERE ref='entry:threads'");
  await installPack(copy(p => { p.entries = p.entries.filter(e => e.id !== 'pipe'); p.renames = {pipe: 'threads'}; }));
  expect(d.rows("SELECT * FROM verification WHERE target='block:threads.values'")).toEqual(kept); expect(d.rows('SELECT count(*) AS n FROM verification')).toEqual([{n: 2}]); expect(d.rows('SELECT * FROM favourite')).toEqual(fav); expect(d.rows('SELECT body FROM note WHERE ref=? ORDER BY body', ['entry:threads'])).toEqual([{body: 'a'}, {body: 'b'}]);
});
test('old ids brought back by a restored backup are followed at the next start, without a new pack', async () => {
  const p = copy(p => { of(p, 'pipe').id = 'pipe-sizes'; p.renames = {pipe: 'pipe-sizes'}; }); await installPack(p); await toggleFavourite('entry:pipe');
  expect(await installPack(p)).toBe(false); expect(d.rows('SELECT ref FROM favourite')).toEqual([{ref: 'entry:pipe-sizes'}]);
});
test('marking a claim outdated makes an older check lapse, and it can be checked again', async () => {
  await saveCheck('pipe.values', good); const old = (p: BuiltPack) => { of(p, 'pipe').blocks[0].status = 'outdated'; };
  await installPack(copy(old)); let b = (await block('pipe.values'))!.b; expect(b.status).toBe('outdated'); expect(!!b.check_lapsed).toBe(true);
  await saveCheck('pipe.values', good); expect((await block('pipe.values'))!.b.status).toBe('verified');
  await installPack(copy(p => { old(p); of(p, 'pipe').blocks[0].statusNote = 'x'; })); expect((await block('pipe.values'))!.b.status).toBe('verified');
});
test('samples are counted apart from real content', async () => {
  const c = await counts(); for (const s of ['systems', 'mechanical', 'equipment', 'troubleshooting', 'electrical', 'knowledge'] as const) { const es = pack.entries.filter(e => e.section === s); expect(c[s], s).toEqual({real: es.filter(e => !e.sample).length, sample: es.filter(e => e.sample).length}); }
});
