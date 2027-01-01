import type {Stmt} from './worker';
export type {Stmt};
type P = string | number | null;
export type OpenState = {persistent: boolean; why?: string; sqlite?: string};
export interface Driver { all(sql: string, p?: P[]): Promise<any[]>; tx(s: Stmt[]): Promise<void>; putFile(name: string, d: ArrayBuffer): Promise<void>; getFile(name: string): Promise<File>; removeFiles(names: string[]): Promise<void>; }

let driver: Driver | null = null;
/** Tests swap in an in-memory SQLite here. */
export const setDriver = (d: Driver) => { driver = d; };
const d = () => { if (!driver) throw new Error('Database is not open'); return driver; };

export async function openWorkerDb(): Promise<OpenState> {
  const w = new Worker(new URL('./worker.ts', import.meta.url), {type: 'module'}); let n = 0, dead = ''; const wait = new Map<number, [(v: any) => void, (e: Error) => void]>();
  w.onmessage = e => { const p = wait.get(e.data.id); wait.delete(e.data.id); if (!p) return; 'err' in e.data ? p[1](new Error(e.data.err)) : p[0](e.data.ok); };
  w.onerror = e => { dead = e.message || 'The database could not start.'; for (const [, no] of wait.values()) no(new Error(dead)); wait.clear(); };
  const call = (m: object, t: Transferable[] = []) => new Promise<any>((yes, no) => { if (dead) return no(new Error(dead)); const id = ++n; wait.set(id, [yes, no]); w.postMessage({id, ...m}, t); });
  const state = await call({op: 'open'});
  setDriver({all: (sql, p) => call({op: 'all', stmt: [sql, p]}), tx: stmts => call({op: 'tx', stmts}), putFile: (name, data) => call({op: 'putFile', name, data}, [data]), getFile: name => call({op: 'getFile', name}), removeFiles: names => call({op: 'removeFiles', names})});
  return state;
}
// async on purpose: with no database these reject (and get caught) instead of throwing in the middle of a tap
export const all = async <T = any>(sql: string, p: P[] = []): Promise<T[]> => d().all(sql, p);
export const one = async <T = any>(sql: string, p: P[] = []): Promise<T | undefined> => (await d().all(sql, p))[0];
export const tx = async (s: Stmt[]) => d().tx(s);
export const run = async (sql: string, p: P[] = []) => d().tx([[sql, p]]);
export const files = {put: async (n: string, b: ArrayBuffer) => d().putFile(n, b), get: async (n: string) => d().getFile(n), remove: async (n: string[]) => d().removeFiles(n)};
export const now = () => new Date().toISOString();
export const uid = () => crypto.randomUUID();
/** Local calendar date, YYYY-MM-DD. */
export const today = () => { const t = new Date(); return new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
/** Short fingerprint of a piece of content, so a verification can tell when the wording changed. */
export function hash(s: string) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (b >>> 0).toString(16).padStart(8, '0') + (a >>> 0).toString(16).padStart(8, '0'); }
