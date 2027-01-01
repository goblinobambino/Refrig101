import {expect, test} from 'vitest';
import {migrate, MIGRATIONS} from '../src/db/schema';
import {freshDb} from './db';

const entry = "INSERT INTO entry(id,kind,title,section,route,origin,updated_at) VALUES('e','topic','E','systems','#/e/e','pack','')";
const block = (status: string) => `INSERT INTO entry_block(id,entry_id,field,sort,claim,body,base_status,content_hash) VALUES('e.description','e','description',0,'fact','Words','${status}','h1')`;
const check = (o: Record<string, string> = {}) => { const r = {id: 'v1', target: 'block:e.description', content_hash: 'h1', status: 'verified', source_title: 'Book', locator: 'p. 4', verified_on: '2026-12-01', created_at: '1', ...o}; return `INSERT INTO verification(${Object.keys(r)}) VALUES(${Object.values(r).map(v => `'${v}'`)})`; };
const status = (d: any) => d.rows('SELECT status, check_lapsed FROM v_block')[0];

test('migrations bring an empty database up to date, once, and refuse one from a newer app', async () => {
  const d = await freshDb(); expect(d.db.selectValue('PRAGMA user_version')).toBe(MIGRATIONS.length);
  migrate(sql => d.exec(sql), MIGRATIONS.length); expect(d.db.selectValue('PRAGMA user_version')).toBe(MIGRATIONS.length);
  expect(() => migrate(() => {}, MIGRATIONS.length + 1)).toThrow(/newer version/);
  expect(d.db.selectValue('PRAGMA integrity_check')).toBe('ok');
});
test('a phone on version 1 keeps its data through the update', async () => {
  const d = await freshDb(); d.exec("DROP TABLE drawing; DROP TABLE job; DROP TABLE app_state; ALTER TABLE document_revision DROP COLUMN unread_pages; PRAGMA user_version=1; INSERT INTO note(id,body,updated_at) VALUES('n','keep me','')");
  migrate(sql => d.exec(sql), 1); expect(d.rows('SELECT body FROM note')).toEqual([{body: 'keep me'}]); expect(d.rows('SELECT * FROM app_state')).toEqual([]);
});
test('content cannot be shipped as verified', async () => {
  const d = await freshDb(); d.exec(entry); expect(() => d.exec(block('verified'))).toThrow(/CHECK/);
  d.exec(block('unverified')); expect(() => d.exec("UPDATE entry_block SET base_status='verified'")).toThrow(/CHECK/);
  expect(() => d.exec("UPDATE entry_block SET claim='truth'")).toThrow(/CHECK/);
});
test('verified needs a source, a page or section, and a date', async () => {
  const d = await freshDb(); d.exec(entry); d.exec(block('unverified'));
  for (const bad of [{source_title: ''}, {source_title: '  '}, {locator: ''}, {locator: ' '}, {verified_on: ''}, {verified_on: '2026'}]) expect(() => d.exec(check(bad as any)), JSON.stringify(bad)).toThrow(/CHECK/);
  expect(status(d)).toEqual({status: 'unverified', check_lapsed: 0}); d.exec(check()); expect(status(d)).toEqual({status: 'verified', check_lapsed: 0});
});
test('a specification needs one model, one source and a page', async () => {
  const d = await freshDb(); d.exec("INSERT INTO equipment_type VALUES('t','T',0); INSERT INTO manufacturer(id,name,origin,updated_at) VALUES('m','M','pack',''); INSERT INTO equipment_model(id,manufacturer_id,equipment_type_id,model,origin,updated_at) VALUES('x','m','t','X','pack',''); INSERT INTO source(id,title,origin,updated_at) VALUES('s','S','pack','')");
  const spec = (model: string, src: string, loc: string, st = 'unverified') => `INSERT INTO spec_value(id,model_id,name,value,source_id,locator,base_status,content_hash,updated_at) VALUES('1',${model},'n','v',${src},${loc},'${st}','h','')`;
  for (const [m, s, l] of [["'none'", "'s'", "'p1'"], ["'x'", "'none'", "'p1'"], ['NULL', "'s'", "'p1'"], ["'x'", 'NULL', "'p1'"], ["'x'", "'s'", "' '"]]) expect(() => d.exec(spec(m, s, l)), m + s + l).toThrow(/constraint/i);
  expect(() => d.exec(spec("'x'", "'s'", "'p1'", 'verified'))).toThrow(/CHECK/); d.exec(spec("'x'", "'s'", "'p1'"));
});
test('a check lapses when the wording changes, and a later check wins', async () => {
  const d = await freshDb(); d.exec(entry); d.exec(block('unverified')); d.exec(check());
  d.exec("UPDATE entry_block SET content_hash='h2'"); expect(status(d)).toEqual({status: 'unverified', check_lapsed: 1});
  d.exec("UPDATE entry_block SET content_hash='h1'"); expect(status(d).status).toBe('verified');
  d.exec(check({id: 'v2', status: 'outdated', source_title: '', locator: '', created_at: '2'})); expect(status(d).status).toBe('outdated');
});
test('a document has one current revision and exactly one place its file comes from', async () => {
  const d = await freshDb(); d.exec("INSERT INTO document(id,title,doc_type,origin,updated_at) VALUES('d','D','service','pack','')");
  const rev = (id: string, st: string, src = "NULL,'a.pdf'") => `INSERT INTO document_revision(id,document_id,revision,state,file_id,asset_url,added_at) VALUES('${id}','d','${id}','${st}',${src},'')`;
  d.exec(rev('a', 'current')); expect(() => d.exec(rev('b', 'current'))).toThrow(/UNIQUE/); d.exec(rev('b', 'superseded')); expect(() => d.exec(rev('c', 'superseded', 'NULL,NULL'))).toThrow(/CHECK/);
});
