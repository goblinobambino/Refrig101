/**
 * Database schema.
 *
 * Two halves that never mix:
 *   CONTENT  shipped with the app and replaced as a whole when a new content pack is installed.
 *   USER     belongs to the person. A content update never touches it.
 *
 * The accuracy rule is built into the tables, not the screens:
 *   - Content can only carry the statuses unverified, insufficient or outdated. There is no way to ship "verified".
 *   - "verified" exists only as a row in `verification`, which needs a named source, a page or section and a date.
 *   - That row is tied to the exact wording it was made against (content_hash). If the wording changes, it no longer counts.
 *   - A specification value cannot exist without one equipment model and one source, so makers' numbers cannot be blended.
 */
export const MIGRATIONS: string[] = [
/* 1 */ `
CREATE TABLE category(
  id TEXT PRIMARY KEY, section TEXT NOT NULL, parent_id TEXT REFERENCES category(id), title TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0);
CREATE TABLE refrigerant(id TEXT PRIMARY KEY, name TEXT NOT NULL, family TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0);
CREATE TABLE equipment_type(id TEXT PRIMARY KEY, name TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0);

CREATE TABLE manufacturer(
  id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, note TEXT NOT NULL DEFAULT '',
  origin TEXT NOT NULL CHECK(origin IN ('pack','user')), is_sample INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL);
CREATE TABLE equipment_model(
  id TEXT PRIMARY KEY, manufacturer_id TEXT NOT NULL REFERENCES manufacturer(id) ON DELETE CASCADE,
  equipment_type_id TEXT NOT NULL REFERENCES equipment_type(id), series TEXT NOT NULL DEFAULT '', model TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
  origin TEXT NOT NULL CHECK(origin IN ('pack','user')), is_sample INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL,
  UNIQUE(manufacturer_id, model));

CREATE TABLE stored_file(
  id TEXT PRIMARY KEY, name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, sha256 TEXT NOT NULL, added_at TEXT NOT NULL);
CREATE TABLE document(
  id TEXT PRIMARY KEY, title TEXT NOT NULL, doc_type TEXT NOT NULL CHECK(doc_type IN ('installation','service','parts','bulletin','specification','wiring','drawing','other')),
  manufacturer_id TEXT REFERENCES manufacturer(id), equipment_type_id TEXT REFERENCES equipment_type(id), doc_number TEXT NOT NULL DEFAULT '',
  origin TEXT NOT NULL CHECK(origin IN ('pack','user')), is_sample INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL);
CREATE TABLE document_model(
  document_id TEXT NOT NULL REFERENCES document(id) ON DELETE CASCADE, model_id TEXT NOT NULL REFERENCES equipment_model(id) ON DELETE CASCADE,
  PRIMARY KEY(document_id, model_id));
CREATE TABLE document_revision(
  id TEXT PRIMARY KEY, document_id TEXT NOT NULL REFERENCES document(id) ON DELETE CASCADE, revision TEXT NOT NULL, pub_date TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL CHECK(state IN ('current','superseded')), file_id TEXT REFERENCES stored_file(id), asset_url TEXT, pages INTEGER,
  text_state TEXT NOT NULL DEFAULT 'none' CHECK(text_state IN ('none','indexed','no-text')), added_at TEXT NOT NULL,
  CHECK((file_id IS NULL) <> (asset_url IS NULL)), UNIQUE(document_id, revision));
CREATE UNIQUE INDEX one_current_revision ON document_revision(document_id) WHERE state = 'current';
CREATE TABLE document_page(revision_id TEXT NOT NULL REFERENCES document_revision(id) ON DELETE CASCADE, page INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY(revision_id, page));

CREATE TABLE source(
  id TEXT PRIMARY KEY, title TEXT NOT NULL, publisher TEXT NOT NULL DEFAULT '', doc_number TEXT NOT NULL DEFAULT '', revision TEXT NOT NULL DEFAULT '', pub_date TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '', how_read TEXT NOT NULL DEFAULT '', document_id TEXT REFERENCES document(id) ON DELETE SET NULL,
  origin TEXT NOT NULL CHECK(origin IN ('pack','user','ai')), updated_at TEXT NOT NULL);

CREATE TABLE entry(
  id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('topic','equipment','procedure','fault','table','sketch','tool')), title TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '',
  section TEXT NOT NULL, category_id TEXT REFERENCES category(id), route TEXT NOT NULL, keywords TEXT NOT NULL DEFAULT '',
  origin TEXT NOT NULL CHECK(origin IN ('pack','user','ai')), is_sample INTEGER NOT NULL DEFAULT 0, revision INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL);
CREATE INDEX entry_section ON entry(section, category_id);
CREATE TABLE entry_block(
  id TEXT PRIMARY KEY, entry_id TEXT NOT NULL REFERENCES entry(id) ON DELETE CASCADE, field TEXT NOT NULL, sort INTEGER NOT NULL,
  claim TEXT NOT NULL CHECK(claim IN ('fact','explanation','hypothesis')), body TEXT NOT NULL,
  base_status TEXT NOT NULL CHECK(base_status IN ('unverified','insufficient','outdated')), status_note TEXT NOT NULL DEFAULT '', content_hash TEXT NOT NULL);
CREATE INDEX block_entry ON entry_block(entry_id, sort);
CREATE TABLE block_source(
  block_id TEXT NOT NULL REFERENCES entry_block(id) ON DELETE CASCADE, source_id TEXT NOT NULL REFERENCES source(id), locator TEXT NOT NULL DEFAULT '', PRIMARY KEY(block_id, source_id));
CREATE TABLE entry_refrigerant(entry_id TEXT NOT NULL REFERENCES entry(id) ON DELETE CASCADE, refrigerant_id TEXT NOT NULL REFERENCES refrigerant(id), PRIMARY KEY(entry_id, refrigerant_id));
CREATE TABLE entry_applies(
  entry_id TEXT NOT NULL REFERENCES entry(id) ON DELETE CASCADE, equipment_type_id TEXT REFERENCES equipment_type(id), manufacturer_id TEXT REFERENCES manufacturer(id), model_id TEXT REFERENCES equipment_model(id), note TEXT NOT NULL DEFAULT '');
CREATE TABLE entry_media(
  id TEXT PRIMARY KEY, entry_id TEXT NOT NULL REFERENCES entry(id) ON DELETE CASCADE, kind TEXT NOT NULL CHECK(kind IN ('sketch','image','document')), target TEXT NOT NULL, caption TEXT NOT NULL DEFAULT '', sort INTEGER NOT NULL DEFAULT 0);
CREATE TABLE entry_revision(entry_id TEXT NOT NULL REFERENCES entry(id) ON DELETE CASCADE, revision INTEGER NOT NULL, changed_on TEXT NOT NULL, change TEXT NOT NULL, PRIMARY KEY(entry_id, revision));

CREATE TABLE spec_value(
  id TEXT PRIMARY KEY, model_id TEXT NOT NULL REFERENCES equipment_model(id) ON DELETE CASCADE, name TEXT NOT NULL, value TEXT NOT NULL, unit TEXT NOT NULL DEFAULT '', conditions TEXT NOT NULL DEFAULT '',
  source_id TEXT NOT NULL REFERENCES source(id), locator TEXT NOT NULL CHECK(length(trim(locator)) > 0),
  base_status TEXT NOT NULL DEFAULT 'unverified' CHECK(base_status IN ('unverified','insufficient','outdated')), content_hash TEXT NOT NULL, updated_at TEXT NOT NULL);

-- USER HALF ---------------------------------------------------------------
CREATE TABLE verification(
  id TEXT PRIMARY KEY, target TEXT NOT NULL, content_hash TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('verified','insufficient','outdated')),
  source_title TEXT NOT NULL DEFAULT '', publisher TEXT NOT NULL DEFAULT '', doc_number TEXT NOT NULL DEFAULT '', revision TEXT NOT NULL DEFAULT '', pub_date TEXT NOT NULL DEFAULT '',
  locator TEXT NOT NULL DEFAULT '', applies_to TEXT NOT NULL DEFAULT '', document_id TEXT REFERENCES document(id) ON DELETE SET NULL, verified_on TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL,
  CHECK(status <> 'verified' OR (length(trim(source_title)) > 0 AND length(trim(locator)) > 0 AND length(trim(verified_on)) = 10)));
CREATE INDEX verification_target ON verification(target, created_at);
CREATE TABLE favourite(ref TEXT PRIMARY KEY, added_at TEXT NOT NULL);
CREATE TABLE recent(ref TEXT PRIMARY KEY, viewed_at TEXT NOT NULL);
CREATE TABLE note(id TEXT PRIMARY KEY, ref TEXT NOT NULL DEFAULT '', body TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX note_ref ON note(ref);
CREATE TABLE setting(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE change_log(seq INTEGER PRIMARY KEY AUTOINCREMENT, tbl TEXT NOT NULL, row_id TEXT NOT NULL, op TEXT NOT NULL, at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));

CREATE VIEW v_block AS SELECT b.*, v.id AS verification_id, v.verified_on, v.source_title AS v_title, v.publisher AS v_publisher, v.doc_number AS v_doc, v.revision AS v_rev, v.locator AS v_locator, v.applies_to AS v_applies, v.note AS v_note,
  CASE WHEN v.content_hash = b.content_hash THEN v.status ELSE b.base_status END AS status,
  CASE WHEN v.id IS NOT NULL AND v.content_hash <> b.content_hash THEN 1 ELSE 0 END AS check_lapsed
  FROM entry_block b LEFT JOIN verification v ON v.id = (SELECT id FROM verification WHERE target = 'block:' || b.id ORDER BY created_at DESC, rowid DESC LIMIT 1);
CREATE VIEW v_entry_status AS SELECT e.id AS entry_id, CASE
  WHEN count(b.id) = 0 THEN 'insufficient' WHEN sum(b.status = 'outdated') > 0 THEN 'outdated' WHEN sum(b.status = 'verified') = count(b.id) THEN 'verified'
  WHEN sum(b.status = 'unverified') > 0 THEN 'unverified' ELSE 'insufficient' END AS status, coalesce(sum(b.status = 'verified'),0) AS checked, count(b.id) AS total
  FROM entry e LEFT JOIN v_block b ON b.entry_id = e.id GROUP BY e.id;

CREATE VIRTUAL TABLE search_index USING fts5(ref UNINDEXED, grp UNINDEXED, route UNINDEXED, sub UNINDEXED, title, keywords, body, tokenize = 'porter unicode61 remove_diacritics 2', prefix = '2 3');
`,
/* 2 */ `
-- Which content pack is installed and how far the search index has caught up. Not the person's data, never backed up.
CREATE TABLE app_state(key TEXT PRIMARY KEY, value TEXT NOT NULL);
`,
/* 3 */ `
-- Pages whose words could not be read when the file was added. Different from a page that has no words.
ALTER TABLE document_revision ADD COLUMN unread_pages INTEGER NOT NULL DEFAULT 0;
`,
/* 4 */ `
-- The person's own pipe drawings, grouped by job. body is the whole drawing as JSON (see domain/iso/types.ts).
CREATE TABLE job(id TEXT PRIMARY KEY, name TEXT NOT NULL CHECK(length(trim(name)) > 0), note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE drawing(id TEXT PRIMARY KEY, job_id TEXT NOT NULL REFERENCES job(id) ON DELETE CASCADE, title TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('iso','sketch')), body TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX drawing_job ON drawing(job_id, updated_at);
`,
];

/** Tables that sync or back up. Triggers log every change so a future cloud sync knows what to send. */
export const USER_TABLES = ['verification', 'favourite', 'note', 'setting', 'manufacturer', 'equipment_model', 'stored_file', 'document', 'document_model', 'document_revision', 'document_page', 'source', 'spec_value', 'job', 'drawing'] as const;
const KEY: Record<string, string> = {favourite:'ref', setting:'key'};
export const LOG_TRIGGERS = (['verification', 'favourite', 'note', 'setting', 'manufacturer', 'equipment_model', 'document', 'document_revision', 'source', 'spec_value', 'job', 'drawing'] as const).flatMap(t => (['INSERT', 'UPDATE', 'DELETE'] as const).map(op => {
  const r = op === 'DELETE' ? 'OLD' : 'NEW', own = ['manufacturer', 'equipment_model', 'document', 'source'].includes(t) ? `WHEN ${r}.origin = 'user' ` : t === 'document_revision' ? `WHEN ${r}.file_id IS NOT NULL ` : '';
  return `CREATE TRIGGER IF NOT EXISTS log_${t}_${op.toLowerCase()} AFTER ${op} ON ${t} ${own}BEGIN INSERT INTO change_log(tbl,row_id,op) VALUES('${t}', ${r}.${KEY[t] ?? 'id'}, '${op.toLowerCase()}'); END;`;
})).join('\n');

/** Brings any database up to date. `run` executes a script; `version`/`setVersion` read and write PRAGMA user_version. */
export function migrate(run: (sql: string) => void, version: number) {
  if (version > MIGRATIONS.length) throw new Error('This phone holds data from a newer version of the app. Update the app first.');
  for (let v = version; v < MIGRATIONS.length; v++) run(`BEGIN; ${MIGRATIONS[v]} PRAGMA user_version = ${v + 1}; COMMIT;`);
  run(LOG_TRIGGERS);
}
