/**
 * Stored files and the rows that point at them, kept in step.
 *
 * A file is noted as "unsettled" before it is written and settled in the same transaction that adds its row.
 * If the app is shut down in between, the next start removes exactly those files. Nothing is ever removed
 * because it merely looks unused: if the database were lost, that rule would take every manual with it.
 */
import {all, files, tx, type Stmt} from './client';

/** One change to the library at a time: an import, a delete and a restore can never overlap. */
let last: Promise<unknown> = Promise.resolve();
export const exclusive = <T>(f: () => Promise<T>): Promise<T> => { const p = last.then(f, f); last = p.catch(() => {}); return p; };

const KEY = 'unsettled-file:';
export const unsettle = (ids: string[]): Stmt[] => ids.map(id => ['INSERT OR REPLACE INTO app_state(key,value) VALUES(?,?)', [KEY + id, '1']]);
export const settle = (ids: string[]): Stmt[] => ids.map(id => ['DELETE FROM app_state WHERE key = ?', [KEY + id]]);

/** Removes unsettled files that no row points at, by name. Called after a failure, after a delete, and at every start. */
export async function clearUnsettled(): Promise<void> {
  const ids = (await all<{key: string}>(`SELECT key FROM app_state WHERE substr(key, 1, ${KEY.length}) = ?`, [KEY])).map(r => r.key.slice(KEY.length)); if (!ids.length) return;
  const used = new Set((await all<{id: string}>('SELECT id FROM stored_file')).map(r => r.id)), loose = ids.filter(id => !used.has(id));
  if (loose.length) await files.remove(loose);
  await tx(settle(ids));
}
