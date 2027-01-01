/**
 * Installs a content pack. Everything happens in one transaction: the phone has the old content or the new content, never half of each.
 * Rows the person made are never changed or removed. Where one of them points at pack content that a new pack drops, that content stays.
 */
import {all, tx, type Stmt} from './client';
import {contentHash, getState, parseRef, stateStmt} from './repo';
import {rebuildIndex} from './search';
import type {BuiltPack} from '../data/pack';

const lower = (s: string) => s.replace(/[A-Z]/g, c => c.toLowerCase()); // the same folding SQLite uses for names
const j = (a: unknown[]) => JSON.stringify(a);
const upsert = (t: string, key: string, row: Record<string, string | number | null>): Stmt => { const k = Object.keys(row); return [`INSERT INTO ${t}(${k}) VALUES(${k.map(() => '?')}) ON CONFLICT(${key}) DO UPDATE SET ${k.filter(c => c !== key).map(c => `${c}=excluded.${c}`)}`, Object.values(row)]; };
const insert = (t: string, row: Record<string, string | number | null>, or = ''): Stmt => { const k = Object.keys(row); return [`INSERT ${or} INTO ${t}(${k}) VALUES(${k.map(() => '?')})`, Object.values(row)]; };

export async function installPack(p: BuiltPack, force = false): Promise<boolean> {
  if (!force && await getState('pack_version') === p.version) { const moved = await renameStatements(p); if (moved.length) await tx(moved); return false; } // a restored backup can bring old ids back
  await tx(await installStatements(p)); return true;
}

/** Follows entries to their new ids. What is already saved under a new id is never changed: a doubled favourite is dropped, and an older check stays where it is. */
export async function renameStatements(p: BuiltPack): Promise<Stmt[]> {
  const map = new Map(Object.entries(p.renames ?? {})); if (!map.size) return []; const live = new Set(p.entries.map(e => e.id));
  const to = (id: string): string | null => { const seen = new Set<string>(); let x = id; while (!live.has(x)) { const n = map.get(x); if (!n || seen.has(x)) return null; seen.add(x); x = n; } return x === id ? null : x; };
  const s: Stmt[] = [], ref = (r: string) => { const q = parseRef(r), n = q.kind === 'entry' ? to(q.id) : null; return n && `entry:${n}${q.size ? '@' + q.size : ''}`; };
  for (const t of ['favourite', 'recent', 'note']) for (const {ref: r} of await all<{ref: string}>(`SELECT DISTINCT ref FROM ${t}`)) { const n = ref(r); if (n) { s.push([`UPDATE OR IGNORE ${t} SET ref=? WHERE ref=?`, [n, r]]); if (t !== 'note') s.push([`DELETE FROM ${t} WHERE ref=?`, [r]]); } }
  const targets = (await all<{target: string}>('SELECT DISTINCT target FROM verification')).map(v => v.target), taken = new Set(targets);
  for (const t of targets) { const m = /^block:(.+?)(\.[a-z]+(?:\.\d+)?)$/.exec(t), n = m && to(m[1]), next = `block:${n}${m?.[2]}`; if (n && !taken.has(next)) { taken.add(next); s.push(['UPDATE verification SET target=? WHERE target=?', [next, t]]); } }
  return s;
}

export async function installStatements(p: BuiltPack): Promise<Stmt[]> {
  const at = p.entries.flatMap(e => e.revisions ?? []).map(r => r.date).sort().at(-1) ?? '';
  // The person may already have added a maker or model the new pack also brings. Theirs stays, and the pack's documents and models attach to it.
  const [mine, myModels, myRevs] = await Promise.all([all<{id: string; name: string}>("SELECT id,name FROM manufacturer WHERE origin='user'"), all<{id: string; manufacturer_id: string; model: string}>("SELECT id,manufacturer_id,model FROM equipment_model WHERE origin='user'"),
    all<{document_id: string; revision: string; state: string}>("SELECT r.document_id,r.revision,r.state FROM document_revision r JOIN document d ON d.id=r.document_id WHERE d.origin='pack' AND r.file_id IS NOT NULL")]);
  const own = new Map(mine.map(m => [lower(m.name), m.id])), maker = new Map(p.manufacturers.map(m => [m.id, own.get(lower(m.name)) ?? m.id])), mk = (id?: string) => id == null ? null : maker.get(id) ?? id;
  const ownM = new Map(myModels.map(m => [m.manufacturer_id + '\u0000' + m.model, m.id])), model = new Map(p.models.map(m => [m.id, ownM.get(mk(m.manufacturer) + '\u0000' + m.model) ?? m.id])), md = (id?: string) => id == null ? null : model.get(id) ?? id;
  const makers = p.manufacturers.filter(m => maker.get(m.id) === m.id), models = p.models.filter(m => model.get(m.id) === m.id);

  const s: Stmt[] = [['PRAGMA defer_foreign_keys = ON'], ["DELETE FROM entry WHERE origin='pack'"]];
  p.categories.forEach((c, i) => s.push(upsert('category', 'id', {id: c.id, section: c.section, parent_id: c.parent ?? null, title: c.title, sort: i})));
  p.refrigerants.forEach((r, i) => s.push(upsert('refrigerant', 'id', {...r, sort: i})));
  p.equipmentTypes.forEach((t, i) => s.push(upsert('equipment_type', 'id', {...t, sort: i})));
  // Names are unique. They are parked first so a new pack can swap or reuse them.
  s.push(["UPDATE manufacturer SET name = name || char(1) || id WHERE origin='pack'"], ["UPDATE equipment_model SET model = model || char(1) || id WHERE origin='pack'"]);
  for (const m of makers) s.push(upsert('manufacturer', 'id', {id: m.id, name: m.name, note: m.note ?? '', origin: 'pack', is_sample: +!!m.sample, updated_at: at}));
  for (const m of models) s.push(upsert('equipment_model', 'id', {id: m.id, manufacturer_id: mk(m.manufacturer), equipment_type_id: m.equipmentType, series: m.series ?? '', model: m.model, note: m.note ?? '', origin: 'pack', is_sample: +!!m.sample, updated_at: at}));

  s.push(['DELETE FROM document_revision WHERE asset_url IS NOT NULL'], ["DELETE FROM document_model WHERE document_id IN (SELECT id FROM document WHERE origin='pack') AND model_id IN (SELECT id FROM equipment_model WHERE origin='pack')"]);
  for (const d of p.documents) {
    s.push(upsert('document', 'id', {id: d.id, title: d.title, doc_type: d.type, manufacturer_id: mk(d.manufacturer), equipment_type_id: d.equipmentType ?? null, doc_number: d.docNumber ?? '', origin: 'pack', is_sample: +!!d.sample, updated_at: at}));
    for (const m of d.models ?? []) s.push(insert('document_model', {document_id: d.id, model_id: md(m)}, 'OR IGNORE'));
    const added = myRevs.filter(r => r.document_id === d.id), current = added.some(r => r.state === 'current'); // a revision the person added as current stays current
    for (const r of d.revisions) { if (added.some(a => a.revision === r.revision)) continue;
      s.push(insert('document_revision', {id: r.id, document_id: d.id, revision: r.revision, pub_date: r.pubDate ?? '', state: current ? 'superseded' : r.state, asset_url: r.asset, pages: r.pages, text_state: r.text.some(t => t.trim()) ? 'indexed' : 'no-text', added_at: at}));
      r.text.forEach((t, i) => { if (t.trim()) s.push(insert('document_page', {revision_id: r.id, page: i + 1, body: t})); }); }
  }
  for (const x of p.sources) s.push(upsert('source', 'id', {id: x.id, title: x.title, publisher: x.publisher ?? '', doc_number: x.docNumber ?? '', revision: x.revision ?? '', pub_date: x.pubDate ?? '', url: x.url ?? '', how_read: x.how ?? '', origin: 'pack', updated_at: at}));

  for (const e of p.entries) {
    const revs = e.revisions ?? [];
    s.push(insert('entry', {id: e.id, kind: e.kind, title: e.title, summary: e.summary, section: e.section, category_id: e.category ?? null, route: e.route ?? `#/e/${e.id}`, keywords: e.keywords ?? '', origin: 'pack', is_sample: +!!e.sample, revision: revs.length || 1, updated_at: revs.at(-1)?.date ?? at}));
    const seen: Record<string, number> = {};
    e.blocks.forEach((b, i) => { const n = seen[b.field] = (seen[b.field] ?? 0) + 1, id = `${e.id}.${b.field}${n > 1 ? '.' + n : ''}`;
      s.push(insert('entry_block', {id, entry_id: e.id, field: b.field, sort: i, claim: b.claim, body: b.body, base_status: b.status ?? 'unverified', status_note: b.statusNote ?? '', content_hash: contentHash(b)}));
      for (const x of b.sources ?? []) s.push(insert('block_source', {block_id: id, source_id: x.id, locator: x.locator ?? ''})); });
    for (const r of new Set(e.refrigerants)) s.push(insert('entry_refrigerant', {entry_id: e.id, refrigerant_id: r}));
    for (const a of e.applies ?? []) s.push(insert('entry_applies', {entry_id: e.id, equipment_type_id: a.equipmentType ?? null, manufacturer_id: mk(a.manufacturer), model_id: md(a.model), note: a.note ?? ''}));
    (e.media ?? []).forEach((m, i) => s.push(insert('entry_media', {id: `${e.id}.media.${i + 1}`, entry_id: e.id, kind: m.kind, target: m.target, caption: m.caption ?? '', sort: i})));
    revs.forEach((r, i) => s.push(insert('entry_revision', {entry_id: e.id, revision: i + 1, changed_on: r.date, change: r.change})));
  }

  // What the new pack no longer has goes, unless something of the person's still points at it. Children before parents.
  const gone = (t: string, keep: string[], refs: string[], pack = "origin='pack' AND ") => s.push([`DELETE FROM ${t} WHERE ${pack}id NOT IN (SELECT value FROM json_each(?)) ${refs.map(r => `AND NOT EXISTS (SELECT 1 FROM ${r})`).join(' ')}`, [j(keep)]]);
  gone('document', p.documents.map(d => d.id), ['document_revision x WHERE x.document_id=document.id', 'document_model x WHERE x.document_id=document.id', 'verification x WHERE x.document_id=document.id', 'source x WHERE x.document_id=document.id']);
  gone('equipment_model', models.map(m => m.id), ['document_model x WHERE x.model_id=equipment_model.id', 'spec_value x WHERE x.model_id=equipment_model.id', 'entry_applies x WHERE x.model_id=equipment_model.id']);
  gone('manufacturer', makers.map(m => m.id), ['equipment_model x WHERE x.manufacturer_id=manufacturer.id', 'document x WHERE x.manufacturer_id=manufacturer.id', 'entry_applies x WHERE x.manufacturer_id=manufacturer.id']);
  gone('source', p.sources.map(x => x.id), ['block_source x WHERE x.source_id=source.id', 'spec_value x WHERE x.source_id=source.id']);
  gone('equipment_type', p.equipmentTypes.map(t => t.id), ['equipment_model x WHERE x.equipment_type_id=equipment_type.id', 'document x WHERE x.equipment_type_id=equipment_type.id', 'entry_applies x WHERE x.equipment_type_id=equipment_type.id'], '');
  gone('refrigerant', p.refrigerants.map(r => r.id), ['entry_refrigerant x WHERE x.refrigerant_id=refrigerant.id'], '');
  gone('category', p.categories.map(c => c.id), ['entry x WHERE x.category_id=category.id'], '');
  // Anything kept that way gets its name back, marked if the new pack now uses the name for something else.
  for (const [t, c, same] of [['manufacturer', 'name', ''], ['equipment_model', 'model', 'AND o.manufacturer_id=x.manufacturer_id']]) { const old = `substr(x.${c},1,instr(x.${c},char(1))-1)`;
    s.push([`UPDATE ${t} AS x SET ${c} = CASE WHEN EXISTS(SELECT 1 FROM ${t} o WHERE o.${c}=${old} ${same}) THEN ${old} || ' (older entry ' || x.id || ')' ELSE ${old} END WHERE instr(x.${c},char(1)) > 0`]); }
  return [...s, ...await renameStatements(p), ...rebuildIndex(), stateStmt('pack_version', p.version)];
}
