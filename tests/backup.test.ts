import {beforeEach, expect, test} from 'vitest';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {freshDb, userRows} from './db';
import {installPack} from '../src/db/pack';
import {pack} from '../src/data/pack';
import {makeBackup, openBackup} from '../src/db/backup';
import {saveCheck, saveNote, toggleFavourite, trackView} from '../src/db/repo';
import {search} from '../src/db/search';

type D = Awaited<ReturnType<typeof freshDb>>; const sha = async (b: Uint8Array) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b as BufferSource))].map(x => x.toString(16).padStart(2, '0')).join('');
const PDF = strToU8('%PDF-1.4 pretend');
async function phone(fill = true): Promise<D> {
  const d = await freshDb(); await installPack(pack); if (!fill) return d;
  d.store.set('file-1', PDF.slice().buffer); d.exec(`INSERT INTO manufacturer(id,name,origin,updated_at) VALUES('u-m','My Maker','user',''); INSERT INTO equipment_model(id,manufacturer_id,equipment_type_id,model,origin,updated_at) VALUES('u-x','frick','motor','Mine','user',''),('u-y','u-m','motor','Other','user','');
    INSERT INTO stored_file VALUES('file-1','a.pdf','application/pdf',${PDF.length},'${await sha(PDF)}',''); INSERT INTO document(id,title,doc_type,manufacturer_id,origin,updated_at) VALUES('u-d','My manual','service','frick','user',''); INSERT INTO document_model VALUES('u-d','u-x');
    INSERT INTO document_revision(id,document_id,revision,state,file_id,text_state,added_at) VALUES('u-r','u-d','A','current','file-1','indexed',''); INSERT INTO document_page VALUES('u-r',1,'persimmon'); INSERT INTO setting VALUES('units','"mm"')`);
  await saveNote({ref: 'model:u-x', body: 'Quote " and \u2019 and\nline'}); await saveNote({body: 'loose'}); await toggleFavourite('maker:u-m'); await toggleFavourite('entry:pipe@2'); await trackView('entry:r717'); await saveCheck('pipe.values', {status: 'verified', title: 'Book', locator: 'p. 1', documentId: 'u-d'}); return d;
}
let d: D; beforeEach(async () => { d = await phone(); });
const edit = async (f: File, change: (j: any, files: Record<string, Uint8Array>) => void) => { const z = unzipSync(new Uint8Array(await f.arrayBuffer())), j = JSON.parse(strFromU8(z['data.json'])); change(j, z); z['data.json'] = strToU8(JSON.stringify(j)); return new Blob([zipSync(z) as BlobPart]); };

test('a backup restores everything on another phone, and the app content is not in it', async () => {
  const {file, counts, missing} = await makeBackup(true), mine = userRows(d.rows); expect(missing).toEqual([]); expect(counts).toEqual({notes: 2, favourites: 2, checks: 1, makers: 1, models: 2, documents: 1, files: 1}); expect(file.name).toMatch(/^refrigeration-backup-\d{4}-\d\d-\d\d\.zip$/);
  const text = strFromU8(unzipSync(new Uint8Array(await file.arrayBuffer()))['data.json']); expect(text).not.toContain('sample-service-manual'); expect(text).not.toContain('entry_block');
  const e = await phone(false); await saveNote({body: 'was here before'}); const o = await openBackup(file); expect(o.counts).toEqual(counts); expect(o.missing).toBe(0); expect(e.rows('SELECT body FROM note')).toEqual([{body: 'was here before'}]);
  await o.apply(); expect(userRows(e.rows)).toBe(mine); expect(new Uint8Array(e.store.get('file-1')!)).toEqual(PDF); expect((await search('persimmon')).count).toBe(1); expect(e.rows('PRAGMA foreign_key_check')).toEqual([]);
  await (await openBackup((await makeBackup(true)).file)).apply(); expect(userRows(e.rows)).toBe(mine);
});
test('without the files, the details come back and the gap is counted', async () => { const {file} = await makeBackup(false); await phone(false); const o = await openBackup(file); expect(o.missing).toBe(1); await o.apply(); expect((await search('persimmon')).count).toBe(1); });
test('a file that cannot be read is named, not hidden', async () => { d.store.clear(); expect((await makeBackup(true)).missing).toEqual(['a.pdf']); });
test('a maker the app now ships is folded into it, with everything filed under it', async () => {
  const {file} = await makeBackup(true), e = await freshDb(), p = structuredClone(pack); p.version += 'x'; p.manufacturers.push({id: 'mm', name: 'MY MAKER'}); p.manufacturers = p.manufacturers.filter(m => m.id !== 'frick'); await installPack(p);
  await (await openBackup(file)).apply(); expect(e.rows("SELECT id,manufacturer_id AS m FROM equipment_model WHERE origin='user' ORDER BY id")).toEqual([{id: 'u-x', m: 'frick'}, {id: 'u-y', m: 'mm'}]); expect(e.rows("SELECT ref FROM favourite WHERE ref LIKE 'maker:%'")).toEqual([{ref: 'maker:mm'}]); expect(e.rows("SELECT name FROM manufacturer WHERE id='frick'")).toEqual([{name: 'Frick'}]);
});
test('damaged, foreign and newer files are refused in plain words and change nothing', async () => {
  const {file} = await makeBackup(true), whole = new Uint8Array(await file.arrayBuffer()), before = userRows(d.rows), n = [...d.store.keys()].join();
  const cases: [string, Blob, RegExp][] = [['empty', new Blob([]), /empty/], ['text', new Blob(['hello']), /not a backup from this app/], ['another zip', new Blob([zipSync({'x.txt': strToU8('x')}) as BlobPart]), /not a backup from this app/], ['cut short', new Blob([whole.slice(0, whole.length - 60)]), /damaged/],
    ['other app', await edit(file, j => { j.app = 'other'; }), /not a backup from this app/], ['newer format', await edit(file, j => { j.format = 99; }), /newer version/], ['newer schema', await edit(file, j => { j.schema = 99; }), /newer version/], ['not json', new Blob([zipSync({'data.json': strToU8('{')}) as BlobPart]), /damaged/],
    ['unknown column', await edit(file, j => { j.data.note[0].extra = 1; }), /damaged/], ['wrong type', await edit(file, j => { j.data.note[0].body = 5; }), /damaged/], ['missing value', await edit(file, j => { delete j.data.note[0].body; }), /damaged/], ['missing table', await edit(file, j => { delete j.data.favourite; }), /damaged/],
    ['pack content', await edit(file, j => { j.data.manufacturer[0].origin = 'pack'; }), /damaged/], ['changed file', await edit(file, (_, z) => { z['files/file-1'][3] ^= 1; }), /damaged/], ['bad file name', await edit(file, j => { j.data.stored_file[0].id = '../x'; }), /damaged/]];
  for (const [name, blob, say] of cases) { await expect(openBackup(blob), name).rejects.toThrow(say); expect(userRows(d.rows), name).toBe(before); }
  // passes the first look but breaks a rule of the database part way through
  for (const change of [(j: any) => { j.data.equipment_model[0].manufacturer_id = 'nobody'; }, (j: any) => { j.data.document_revision.push({...j.data.document_revision[0], id: 'z', revision: 'B'}); }]) { const o = await openBackup(await edit(file, change)); await expect(o.apply()).rejects.toThrow(/Nothing on this phone was changed/); expect(userRows(d.rows)).toBe(before); expect([...d.store.keys()].join()).toBe(n); }
});

test('a check the app would not accept does not come in through a backup', async () => {
  const {file} = await makeBackup(true); for (const change of [{source_title: '\t'}, {locator: '\u00a0'}, {verified_on: '9999-99-99'}, {verified_on: '2999-01-01'}, {created_at: 'soon'}]) await expect(openBackup(await edit(file, j => Object.assign(j.data.verification[0], change))), JSON.stringify(change)).rejects.toThrow(/damaged/);
  await (await openBackup(await edit(file, j => { j.data.verification[0].created_at = '9999-01-01'; }))).apply(); await saveCheck('pipe.values', {status: 'outdated'}); expect(d.rows("SELECT status FROM v_block WHERE id='pipe.values'")).toEqual([{status: 'outdated'}]);
});
test('a restore that fails leaves the manual already on this phone untouched', async () => {
  const other = strToU8('%PDF-1.4 something else'), {file} = await makeBackup(true), print = await sha(other);
  const swap = (j: any, z: Record<string, Uint8Array>) => { z['files/file-1'] = other; Object.assign(j.data.stored_file[0], {size: other.length, sha256: print}); };
  const bad = await openBackup(await edit(file, (j, z) => { swap(j, z); j.data.equipment_model[0].manufacturer_id = 'nobody'; })); await expect(bad.apply()).rejects.toThrow(/Nothing on this phone was changed/); expect([...d.store.keys()]).toEqual(['file-1']); expect(new Uint8Array(d.store.get('file-1')!)).toEqual(PDF);
  await (await openBackup(await edit(file, swap))).apply(); const [f] = d.rows('SELECT file_id AS id FROM document_revision WHERE file_id IS NOT NULL'); expect(new Uint8Array(d.store.get(f.id)!)).toEqual(other); expect(d.store.size).toBe(1);
});
