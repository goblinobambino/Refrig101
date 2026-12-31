import {beforeAll, expect, test} from 'vitest';
import {freshDb} from './db';
import {installPack} from '../src/db/pack';
import {pack} from '../src/data/pack';
import {deleteNote, saveNote} from '../src/db/repo';
import {readQuery, search, type Results} from '../src/db/search';

let d: Awaited<ReturnType<typeof freshDb>>; beforeAll(async () => { d = await freshDb(); await installPack(pack); });
const hits = (r: Results, id?: string) => r.groups.filter(g => !id || g.id === id).flatMap(g => g.hits), refs = async (q: string, id?: string) => hits(await search(q), id).map(h => h.ref);

test('nothing a person can type breaks it', async () => {
  for (const q of ['', ' ', '"', '""', "'", '*', '-', '--', '()', ')(', '^', 'NEAR(', 'NEAR', 'AND', 'OR NOT', 'NOT', 'title:pipe', 'a AND', '"unclosed', "'; DROP TABLE note;--", '1-1/2"', '½', '1½" ell', '#%&@!', '\u0000pipe', '🔧', 'é', 'пайп', '管', 'x'.repeat(5000), 'a '.repeat(500), '{}[]', '\\', 'R-717/', '2"x1"', '2 x', '/', '1/0"', '.5"', '..', '+pipe -tee', 'pipe:*'])
    expect(await search(q), JSON.stringify(q)).toBeTruthy();
  for (const q of ['', '   ', '"', '***', '--']) expect((await search(q)).empty, q).toBe(true);
});
test('a fitting at a pipe size opens at that size', async () => {
  for (const q of ['2 inch elbow', '2" elbow', '2” elbow', '2 in elbow', '2in elbow', 'elbow 2"', '2 elbow', '2" ell', 'NPS 2 elbow', 'DN50 elbow', '2-inch elbows', '2" 90', '2 90']) {
    const r = await search(q), h = hits(r, 'tool'); expect(r.size, q).toBe('2'); expect(h.length, q).toBeGreaterThan(5); expect(h.every(x => !x.route.startsWith('#/fitting/') || /[?&]size=2$/.test(x.route)), q).toBe(true); expect(h[0].title, q).toMatch(/elbow/i); expect(h.some(x => x.ref === 'entry:table-buttweld-bw-90lr@2'), q).toBe(true); }
  for (const q of ['1-1/2" elbow', '1 1/2 elbow', '1½ ell', '1.5" elbow', '1-1/2 in. ell']) expect((await search(q)).size, q).toBe('1-1/2');
  const none = hits(await search('24" socket weld elbow'), 'tool').map(h => h.ref); expect(none.filter(r => r.includes('socketweld'))).toEqual([]);
  expect((await search('2x1 reducer')).size).toBe('2'); expect((await search('2" x 1-1/2" reducing tee')).size).toBe('2');
});
test('the common elbows come first: long radius, then the other 90s, then 45s, with short radius and street last', async () => {
  for (const q of ['2" elbow', '2 inch elbow', '2 ell', '2 elbow', 'elbow', 'ell']) { const h = hits(await search(q), 'tool').map(x => x.ref.replace(/^entry:table-|@.*/g, '')), kind = (r: string) => r === 'buttweld-bw-90lr' ? 0 : /street|90sr/.test(r) ? 3 : /-45/.test(r) ? 2 : /-90/.test(r) ? 1 : -1, all = h.filter(r => /^(buttweld|socketweld|threaded)-/.test(r)).map(kind), k = all.filter(x => x >= 0);
    expect(h[0], q).toBe('buttweld-bw-90lr'); expect(all.indexOf(-1) === -1 || all.indexOf(-1) >= k.length, q).toBe(true); expect(k, q).toEqual([...k].sort()); expect(new Set(k), q).toEqual(new Set([0, 1, 2, 3])); expect(h.findIndex(r => r === 'threaded-thd-90-f3000'), q).toBeLessThan(h.findIndex(r => r === 'threaded-thd-90-m150')); }
});
test('a size on its own finds everything that lists it', async () => { const r = await search('1-1/2"'); expect(hits(r)[0].route).toBe('#/pipe?size=1-1/2'); expect(hits(r).length).toBeGreaterThan(20); });
test('a bare number that is not a pipe size stays a word', async () => { expect(readQuery('3 way valve').size).toBeUndefined(); expect((await search('two stage')).groups.length).toBeGreaterThan(0); expect((await search('2 stage')).size).toBeUndefined(); expect(readQuery('R-22 leak')).toMatchObject({size: undefined}); });
test('trade words find each other', async () => {
  const nh3 = await refs('ammonia'); for (const q of ['NH3', 'R717', 'R-717', 'r 717', '717']) expect((await refs(q)).slice().sort(), q).toEqual(nh3.slice().sort()); expect(nh3).toContain('entry:r717');
  const co2 = await refs('R-744'); expect(co2.length).toBeGreaterThan(0); expect((await refs('co2')).sort()).toEqual(co2.slice().sort()); expect((await refs('carbon dioxide')).sort()).toEqual(co2.slice().sort());
  expect((await refs('ell')).sort()).toEqual((await refs('elbow')).sort()); expect(await refs('evap')).toEqual(expect.arrayContaining(await refs('evaporator'))); expect((await refs('cond')).length).toBeGreaterThan(0);
  expect((await refs('vfd')).sort()).toEqual((await refs('vsd')).sort()); expect(await refs('vfd')).toContain('entry:motor-starter-types'); expect(readQuery('txv').terms[0]).toContain('"thermostatic expansion valve"'); expect(readQuery('thermal expansion valve').terms).toEqual(readQuery('txv').terms);
  expect((await refs('weldneck'))[0]).toMatch(/fl-wn/); expect((await refs('weld neck flange'))[0]).toMatch(/fl-wn/); expect((await refs('90', 'tool')).length).toBeGreaterThan(5); expect((await refs('tee', 'tool')).length).toBeGreaterThan(5); expect(await refs('P/T')).toContain('entry:r717');
});
test('finds a word while it is still being typed', async () => { for (const q of ['ev', 'evapo', 'evaporat', 'evaporato', 'evaporator', 'compresso', 'condens', 'condensi', 'flan', 'reduc', 'refrigeratio']) expect((await refs(q)).length, q).toBeGreaterThan(0); });
test('a word in the title ranks above one in the text', async () => { expect((await refs('hot gas defrost'))[0]).toBe('entry:hot-gas-defrost'); expect((await refs('threads'))[0]).toBe('entry:threads'); expect((await refs('pipe'))[0]).toBe('entry:pipe'); expect((await refs('high head pressure'))[0]).toBe('entry:high-head-pressure'); expect((await refs('rolling offset'))[0]).toBe('entry:calc-rolling'); expect((await refs('frick'))[0]).toBe('maker:frick'); });
test('says so when only some of the words match', async () => { const r = await search('flange zzzqqq'); expect(r.loose).toBe(true); expect(r.count).toBeGreaterThan(0); expect((await search('zzzqqq')).count).toBe(0); });
test('finds words inside documents, with the page, in the current revision only', async () => {
  const p = hits(await search('coalescing'), 'page'); expect(p).toHaveLength(1); expect(p[0].route).toBe('#/doc/sample-service-manual?rev=sample-service-manual-b&page=2'); expect(p[0].sub).toBe('Page 2 · Rev B'); expect(p[0].snippet).toContain('\u0001coalescing\u0002');
  expect(hits(await search('older equipment built serviced'), 'page').filter(h => h.route.includes('manual-a'))).toEqual([]);
});
test('the index follows what the person adds, changes and deletes', async () => {
  const id = await saveNote({ref: 'entry:pipe', body: 'blueberry header by door'}); let h = hits(await search('blueberry')); expect(h).toMatchObject([{title: 'Pipe size', route: '#/pipe', ref: 'note:' + id}]);
  await saveNote({id, ref: 'entry:pipe', body: 'raspberry'}); expect((await search('blueberry')).count).toBe(0); expect((await search('raspberry')).count).toBe(1); await deleteNote(id); expect((await search('raspberry')).count).toBe(0);
  d.exec(`INSERT INTO manufacturer(id,name,origin,updated_at) VALUES('u','Zubrowka Works','user',''); INSERT INTO equipment_model(id,manufacturer_id,equipment_type_id,model,origin,updated_at) VALUES('ux','u','motor','QX-9000','user',''); INSERT INTO stored_file VALUES('f','a','application/pdf',1,'x',''); INSERT INTO document(id,title,doc_type,manufacturer_id,origin,updated_at) VALUES('ud','Grease guide','service','u','user','');
    INSERT INTO document_revision(id,document_id,revision,state,file_id,added_at) VALUES('ur','ud','','current','f',''); INSERT INTO document_page VALUES('ur',7,'the gudgeon pin')`);
  expect(await refs('zubrowka')).toEqual(expect.arrayContaining(['maker:u', 'model:ux', 'doc:ud'])); expect(await refs('qx-9000')).toContain('model:ux'); expect(hits(await search('gudgeon'))[0].route).toBe('#/doc/ud?rev=ur&page=7');
  d.exec("UPDATE document_revision SET state='superseded' WHERE id='ur'"); expect((await search('gudgeon')).count).toBe(0); d.exec("DELETE FROM document WHERE id='ud'"); expect((await search('grease guide')).count === 0 || !(await refs('grease guide')).includes('doc:ud')).toBe(true);
});
test('stays quick with a large library', async () => {
  const words = 'compressor suction discharge valve oil pump coupling bearing seal gasket evaporator condenser pressure ammonia liquid'.split(' ');
  d.db.transaction(() => { d.exec("INSERT INTO stored_file VALUES('big','a','application/pdf',1,'y',''); INSERT INTO document(id,title,doc_type,origin,updated_at) VALUES('bd','Big','service','user',''); INSERT INTO document_revision(id,document_id,revision,state,file_id,added_at) VALUES('br','bd','','current','big','')"); for (let i = 1; i <= 3000; i++) d.rows('INSERT INTO document_page VALUES(?,?,?)', ['br', i, Array.from({length: 250}, (_, k) => words[(i * 7 + k * k) % words.length]).join(' ')]); });
  await search('pipe'); const t = performance.now(); const r = await search('compressor oil'); expect(performance.now() - t).toBeLessThan(500); expect(hits(r, 'page').length).toBe(30);
});
