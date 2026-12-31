/** A real SQLite, in memory, behind the same door the app uses. */
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import {setDriver, type Stmt} from '../src/db/client';
import {migrate} from '../src/db/schema';
const ready = (sqlite3InitModule as any)({print: () => {}, printErr: () => {}});
export async function freshDb() {
  const s = await ready, db = new s.oo1.DB(':memory:'), store = new Map<string, ArrayBuffer>();
  db.exec('PRAGMA foreign_keys = ON;'); migrate((sql: string) => db.exec(sql), db.selectValue('PRAGMA user_version'));
  const all = ([sql, bind]: Stmt) => db.exec({sql, bind: bind?.length ? bind : undefined, rowMode: 'object', returnValue: 'resultRows'});
  setDriver({all: async (sql, p) => all([sql, p]), tx: async st => { db.transaction(() => { for (const x of st) all(x); }); }, putFile: async (n, d) => { store.set(n, d); }, getFile: async n => { const d = store.get(n); if (!d) throw new Error('NotFound'); return new File([d], n); }, dropFiles: async keep => { for (const k of store.keys()) if (!keep.includes(k)) store.delete(k); }});
  return {db, store, exec: (sql: string) => db.exec(sql), rows: (sql: string, p: any[] = []): any[] => all([sql, p])};
}
/** Every row the person owns, to prove nothing of theirs moved. */
export const userRows = (rows: (sql: string) => any[]) => JSON.stringify(["manufacturer WHERE origin='user'", "equipment_model WHERE origin='user'", "document WHERE origin='user'", 'document_revision WHERE file_id IS NOT NULL', 'document_model WHERE document_id LIKE \'u-%\'', 'stored_file', 'note', 'favourite', 'recent', 'setting', 'verification'].map(t => rows(`SELECT * FROM ${t} ORDER BY 1,2`)));
