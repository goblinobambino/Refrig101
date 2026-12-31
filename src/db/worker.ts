/// <reference lib="webworker" />
/** The only code that touches SQLite or stored files. Runs off the main thread so the screen never freezes. */
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import {migrate} from './schema';

export type Stmt = [sql: string, params?: (string | number | null)[]];
type Req = {id: number} & ({op: 'open'} | {op: 'all'; stmt: Stmt} | {op: 'tx'; stmts: Stmt[]} | {op: 'putFile'; name: string; data: ArrayBuffer} | {op: 'getFile'; name: string} | {op: 'dropFiles'; keep: string[]});

let db: any = null;
const dir = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('documents', {create: true});

async function open() {
  if (db) return {persistent: true};
  const s: any = await (sqlite3InitModule as any)({print: () => {}, printErr: () => {}});
  let persistent = true, why = '';
  try { // stores the database in the phone's private app storage. Works on iOS 16.4+ and needs no special hosting.
    const pool = await s.installOpfsSAHPoolVfs({name: 'field-ref', directory: '.field-ref-db', initialCapacity: 6});
    db = new pool.OpfsSAHPoolDb('/field.sqlite3');
  } catch (e) { persistent = false; why = String((e as Error)?.message ?? e); db = new s.oo1.DB(':memory:'); }
  db.exec('PRAGMA foreign_keys = ON;');
  migrate(sql => db.exec(sql), db.selectValue('PRAGMA user_version'));
  return {persistent, why, sqlite: s.version.libVersion};
}
const all = ([sql, bind]: Stmt) => db.exec({sql, bind: bind?.length ? bind : undefined, rowMode: 'object', returnValue: 'resultRows'});

async function handle(m: Req): Promise<unknown> {
  switch (m.op) {
    case 'open': return open();
    case 'all': return all(m.stmt);
    case 'tx': return db.transaction(() => { for (const s of m.stmts) all(s); return true; });
    case 'putFile': { // written in full and checked before any database row points at it
      const h = await (await dir()).getFileHandle(m.name, {create: true}), a = await (h as any).createSyncAccessHandle(), bytes = new Uint8Array(m.data);
      try { a.truncate(0); let n = 0; while (n < bytes.length) { const w = a.write(bytes.subarray(n), {at: n}); if (!w) throw new Error('The phone is out of storage.'); n += w; } a.flush(); if (a.getSize() !== bytes.length) throw new Error('The file did not save completely.'); } finally { a.close(); }
      return true; }
    case 'getFile': return (await (await dir()).getFileHandle(m.name)).getFile();
    case 'dropFiles': { const d: any = await dir(), keep = new Set(m.keep); for await (const k of d.keys()) if (!keep.has(k)) await d.removeEntry(k); return true; }
  }
}
let queue: Promise<unknown> = Promise.resolve(); // one request at a time, in order
self.onmessage = (e: MessageEvent<Req>) => { queue = queue.then(async () => {
  try { (self as any).postMessage({id: e.data.id, ok: await handle(e.data)}); } catch (x) { (self as any).postMessage({id: e.data.id, err: String((x as Error)?.message ?? x)}); }
}); };
