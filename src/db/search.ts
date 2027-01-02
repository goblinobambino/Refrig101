/** Offline full-text search over everything in the app, and the upkeep of its index. */
import {all, one, tx, type Stmt} from './client';
import {resolve, revName, stateStmt, getState, withSize} from './repo';
import {DOC_TYPES, type Status} from './types';
import {DN, SETS, SIZES, tableEntryId} from '../data/tables';

// ---- the index -------------------------------------------------------------
// One row per entry, maker, model, document, note and page of each CURRENT revision, so a search never lands on out-of-date instructions. Page and note rows are found by their body; `sub` holds what they belong to.
const COLS = 'INSERT INTO search_index(ref,grp,route,sub,title,keywords,body) ';
const list = (sql: string) => `coalesce((SELECT group_concat(${sql}),'')`;
const TYPE = `CASE d.doc_type ${Object.entries(DOC_TYPES).map(([k, v]) => `WHEN '${k}' THEN '${v}'`).join(' ')} END`;
const ROWS = {
  entry: `${COLS} SELECT 'entry:'||e.id, CASE WHEN e.kind IN ('tool','table') THEN 'tool' ELSE 'entry' END, e.route, '', e.title,
    e.keywords||' '||${list("r.name,' ') FROM entry_refrigerant x JOIN refrigerant r ON r.id=x.refrigerant_id WHERE x.entry_id=e.id")}||' '||${list("coalesce(t.name,'')||' '||coalesce(m.name,'')||' '||coalesce(q.model,''),' ') FROM entry_applies a LEFT JOIN equipment_type t ON t.id=a.equipment_type_id LEFT JOIN manufacturer m ON m.id=a.manufacturer_id LEFT JOIN equipment_model q ON q.id=a.model_id WHERE a.entry_id=e.id")},
    e.summary||' '||${list("b.body,' ') FROM entry_block b WHERE b.entry_id=e.id")} FROM entry e WHERE 1`,
  maker: `${COLS} SELECT 'maker:'||m.id,'maker','','',m.name,'manufacturer maker',m.note FROM manufacturer m WHERE 1`,
  model: `${COLS} SELECT 'model:'||q.id,'model','','',q.model,m.name||' '||q.series||' '||t.name,q.note FROM equipment_model q JOIN manufacturer m ON m.id=q.manufacturer_id JOIN equipment_type t ON t.id=q.equipment_type_id WHERE 1`,
  doc: `${COLS} SELECT 'doc:'||d.id,'doc','','',d.title,d.doc_number||' '||${TYPE}||' '||coalesce(m.name,'')||' '||coalesce(t.name,'')||' '||${list("q.model||' '||q.series,' ') FROM document_model x JOIN equipment_model q ON q.id=x.model_id WHERE x.document_id=d.id")},'' FROM document d LEFT JOIN manufacturer m ON m.id=d.manufacturer_id LEFT JOIN equipment_type t ON t.id=d.equipment_type_id WHERE 1`,
  page: `${COLS} SELECT 'doc:'||r.document_id,'page','#/doc/'||r.document_id||'?rev='||r.id||'&page='||p.page, p.page||'|'||r.revision,'','',p.body FROM document_page p JOIN document_revision r ON r.id=p.revision_id WHERE r.state='current' AND length(trim(p.body))>0`,
  spec: `${COLS} SELECT 'spec:'||s.id,'spec','','',s.name,'spec '||m.name||' '||q.model||' '||q.series||' '||t.name,s.conditions FROM spec_value s JOIN equipment_model q ON q.id=s.model_id JOIN manufacturer m ON m.id=q.manufacturer_id JOIN equipment_type t ON t.id=q.equipment_type_id WHERE 1`,
  note: `${COLS} SELECT 'note:'||n.id,'note','',n.ref,'','',n.body FROM note n WHERE 1`,
  job: `${COLS} SELECT 'job:'||j.id,'job','','',j.name,'job',j.note FROM job j WHERE 1`,
  // every word on the drawing: tags, equipment names, notes and the title block. A body that is not JSON is found by its name only
  drawing: `${COLS} SELECT 'drawing:'||d.id,'drawing','','',d.title,CASE d.kind WHEN 'iso' THEN 'isometric iso' ELSE 'sketch plan' END||' drawing '||j.name, CASE WHEN json_valid(d.body) THEN ${list("t.value,' ') FROM json_tree(d.body) t WHERE t.type='text' AND t.key IN ('tag','name','text','drawing','line','service','by','notes')")} ELSE '' END FROM drawing d JOIN job j ON j.id=d.job_id WHERE 1`,
};
const WATCHED = "('manufacturer','equipment_model','document','document_revision','note','job','drawing')";
const caughtUp = `INSERT INTO app_state(key,value) SELECT 'index_seq', coalesce((SELECT max(seq) FROM change_log),0) WHERE 1 ON CONFLICT(key) DO UPDATE SET value=excluded.value`;
export const rebuildIndex = (): Stmt[] => [['DELETE FROM search_index'], ...Object.values(ROWS).map((r): Stmt => [r]), [caughtUp]];

/** Goes in the same change as the spec itself, so the two cannot part. */
export const specIndex = (id: string): Stmt[] => [["DELETE FROM search_index WHERE grp='spec' AND ref=?", ['spec:' + id]], [`${ROWS.spec} AND s.id=?`, [id]]];

/** For code that changed something the change log does not see, such as which models a document is linked to. */
export async function reindexDocument(id: string) {
  await refreshIndex(); await tx([["DELETE FROM search_index WHERE grp IN ('doc','page') AND ref=?", ['doc:' + id]], [`${ROWS.doc} AND d.id=?`, [id]], [`${ROWS.page} AND r.document_id=?`, [id]]]);
}
/** Brings the index up to date with what the person added or changed. Costs one small query when nothing did. */
export async function refreshIndex() {
  const from = Number(await getState('index_seq') ?? 0), log = await all<{tbl: string; row_id: string; seq: number}>(`SELECT tbl,row_id,max(seq) AS seq FROM change_log WHERE seq>? AND tbl IN ${WATCHED} GROUP BY tbl,row_id`, [from]); if (!log.length) return;
  const of = (t: string) => JSON.stringify(log.filter(l => l.tbl === t).map(l => l.row_id)), has = (t: string) => log.some(l => l.tbl === t), IN = 'IN (SELECT value FROM json_each(?))', s: Stmt[] = [];
  if (log.length > 400) { await tx(rebuildIndex()); return; }
  if (has('manufacturer') || has('equipment_model') || has('document')) { // names of makers and models appear in several rows, and there are few of these
    s.push(["DELETE FROM search_index WHERE grp IN ('maker','model','doc','entry','tool','spec')"], [ROWS.maker], [ROWS.model], [ROWS.spec], [ROWS.doc], [ROWS.entry]); }
  if (has('document') || has('document_revision')) { const ids = [of('document'), of('document_revision')]; // both removals before the single refill, or one would undo the other
    s.push([`DELETE FROM search_index WHERE grp='page' AND (substr(ref,5) ${IN} OR substr(route, instr(route,'?rev=')+5, instr(route,'&page=')-instr(route,'?rev=')-5) ${IN})`, ids], [`${ROWS.page} AND (r.document_id ${IN} OR r.id ${IN})`, ids]); }
  if (has('note')) s.push([`DELETE FROM search_index WHERE grp='note' AND substr(ref,6) ${IN}`, [of('note')]], [`${ROWS.note} AND n.id ${IN}`, [of('note')]]);
  if (has('job') || has('drawing')) { const ids = [of('job'), of('drawing')]; // a job's name is on each of its drawings
    s.push([`DELETE FROM search_index WHERE (grp='job' AND substr(ref,5) ${IN}) OR (grp='drawing' AND (substr(ref,9) ${IN} OR substr(ref,9) IN (SELECT id FROM drawing WHERE job_id ${IN})))`, [ids[0], ids[1], ids[0]]], [`${ROWS.job} AND j.id ${IN}`, [ids[0]]], [`${ROWS.drawing} AND (d.job_id ${IN} OR d.id ${IN})`, ids]); }
  await tx([...s, stateStmt('index_seq', String(Math.max(...log.map(l => l.seq))))]);
}

// ---- reading what was typed --------------------------------------------------
/** Each line is one meaning. Any word on it finds all the others. */
const SAME: string[][] = [
  ['ell', 'ells', 'elbow', 'elbows'], ['90', '90s', 'ninety', '90deg'], ['45', '45s', '45deg'], ['tee', 'tees'], ['coupling', 'cplg', 'coupler'], ['reducer', 'reducing', 'swage'], ['flange', 'flg', 'flanges'],
  ['weldneck', 'weld neck', 'wn'], ['slipon', 'slip on', 'sorf'], ['buttweld', 'butt weld', 'bw'], ['socketweld', 'socket weld', 'sw', 'sockolet'], ['threaded', 'thd', 'thrd', 'screwed', 'npt'], ['lr', 'long radius'], ['sr', 'short radius'], ['sch', 'schedule'], ['takeoff', 'take off'],
  ['nh3', 'ammonia', 'r717', 'r 717', '717'], ['co2', 'carbon dioxide', 'r744', 'r 744', '744'], ['pt', 'p t', 'pressure temperature', 'saturation'],
  ['evap', 'evaporator', 'evaporators', 'evaporative'], ['cond', 'condenser', 'condensers', 'condensing'], ['comp', 'compressor', 'compressors'], ['recip', 'reciprocating'], ['recirc', 'recirculator', 'recirculation', 'recirculated'], ['lpr', 'low pressure receiver', 'recirculator'], ['hpr', 'high pressure receiver'],
  ['vfd', 'vsd', 'variable speed drive', 'variable frequency drive', 'adjustable speed drive'], ['txv', 'tev', 'tx', 'thermostatic expansion valve', 'thermal expansion valve'], ['eev', 'exv', 'electronic expansion valve'], ['prv', 'psv', 'srv', 'relief valve', 'safety valve', 'pressure relief'],
  ['hx', 'phe', 'heat exchanger'], ['hgd', 'hot gas defrost'], ['sh', 'superheat'], ['subcooling', 'subcool'], ['temp', 'temperature'], ['press', 'pressure'], ['vessel', 'drum'], ['makeup', 'make up'], ['hanger', 'hangers', 'support', 'supports'], ['manual', 'manuals'], ['centre', 'center'], ['gasket', 'gaskets'],
];
const LOOKUP = new Map<string, Set<string>>(); for (const g of SAME) for (const w of g) { const s = LOOKUP.get(w) ?? new Set<string>(); g.forEach(x => s.add(x)); LOOKUP.set(w, s); }
/** Phrases that mean one thing, so their words are not hunted for separately. */
const PHRASES: [RegExp, string][] = [[/\bcarbon dioxide\b/g, ' co2 '], [/\b(?:variable|adjustable)[ -](?:frequency|speed)[ -]drives?\b/g, ' vfd '], [/\bthermo?(?:static|al)[ -]expansion[ -]valves?\b/g, ' txv '], [/\belectronic[ -]expansion[ -]valves?\b/g, ' eev '], [/\bp\s*[/-]\s*t\b/g, ' pt '], [/\bweld[ -]necks?\b/g, ' weldneck '], [/\bslip[ -]ons?\b/g, ' slipon '], [/\bbutt[ -]welds?\b/g, ' buttweld '], [/\bsocket[ -]welds?\b/g, ' socketweld '], [/\btake[ -]offs?\b/g, ' takeoff '], [/\bmake[ -]up\b/g, ' makeup ']];
const SMALL = new Set(['the', 'a', 'an', 'of', 'for', 'to', 'and', 'is', 'in', 'how', 'what', 'my', 'with', 'or', 'inch', 'inches']);
const DECIMAL = new Map(SIZES.map(s => [s.split('-').reduce((n, p) => { const [a, b] = p.split('/'); return n + (b ? +a / +b : +a); }, 0), s]));
const toSize = (t: string): string | undefined => { const s = t.trim().replace(/[\s-]+/g, '-'); return SIZES.includes(s) ? s : /^\d*\.?\d+$/.test(s) ? DECIMAL.get(+s) : undefined; };
const NUM = String.raw`(?:\d+[\s-]+)?\d+\/\d+|\d*\.\d+|\d+`;

export type Query = {/** one FTS expression per word; every one must match */ terms: string[]; words: string[]; size?: string; /** a bare number that may be a pipe size, as in "2 elbow" */ maybe?: string};
export function readQuery(input: string): Query {
  let s = input.slice(0, 200).toLowerCase().replace(/(\d)?\s?([¼½¾⅛⅜⅝⅞])/g, (_, d, f) => (d ? d + '-' : ' ') + f.normalize('NFKC').replace('\u2044', '/')).replace(/[\u201c\u201d\u2033]/g, '"').replace(/[\u2018\u2019\u2032]/g, "'").replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\u00d7/g, 'x').normalize('NFKD').replace(/\p{M}/gu, '');
  const terms: string[] = [], words: string[] = []; let size: string | undefined, maybe: string | undefined;
  const add = (w: string, alts: Iterable<string>, prefix = true) => { words.push(w); terms.push('(' + [...new Set(alts)].map(a => `"${a}"${prefix && a === w && /[a-z]$/.test(a) && a.length > 1 ? '*' : ''}`).join(' OR ') + ')'); };
  s = s.replace(/\br\s?-?\s?(\d{2,4})\s?(yf|ze|[a-f])?(?:\s?\(e\))?(?![\w/])/g, (_, n, x = '') => { const a = `r${n}${x}`, b = `r ${n}${x}`; add(a, [a, b, ...LOOKUP.get(a) ?? []]); return ' '; });
  for (const [re, to] of PHRASES) s = s.replace(re, to);
  // a size with its unit: 2", 1-1/2 inch, 1.5 in, NPS 2, DN 50. A reducer (2 x 1) goes by its large end.
  const take = (re: RegExp, f: (n: string) => string | undefined) => { if (!size) s = s.replace(re, (whole, pre, n) => { const z = size ? undefined : f(n); if (!z) return whole; size = z; return pre + ' '; }); };
  take(new RegExp(String.raw`(^|[^\w./-])(${NUM})\s*(?:"|in\b\.?|inch\b)?\s*x\s*(?:${NUM})\s*(?:"|''|in\b\.?|inch\b)?`, 'g'), toSize);
  take(new RegExp(String.raw`(^|[^\w./-])(${NUM})\s*-?\s*(?:"|''|inch(?:es)?\b|in\b\.?|nps\b)`, 'g'), toSize); take(new RegExp(String.raw`(\bnps\s*)(${NUM})`, 'g'), toSize); s = size ? s.replace(/\bnps\b/, ' ') : s;
  take(/(^|\W)dn\s?(\d+)\b/g, n => SIZES.find(z => DN[z] === +n)); take(/(^|[^\w./-])((?:\d+[\s-]+)?\d+\/\d+|\d*\.\d+)(?![\w/])/g, toSize);
  s = s.replace(/(\d)\s?(?:#|lbs?\b)/g, '$1 ').replace(/\b(sch|class|cl)(\d+)/g, '$1 $2');
  const tokens = (s.match(/[\p{L}\p{N}]+/gu) ?? []).slice(0, 12), real = tokens.filter(t => !SMALL.has(t));
  for (const t of real.length ? real : size || terms.length ? [] : tokens) {
    if (!size && !maybe && /^\d{1,2}$/.test(t) && t !== '90' && t !== '45' && SIZES.includes(t) && real.length > 1) maybe = t;
    add(t, [t, ...LOOKUP.get(t) ?? []]);
  }
  return {terms, words, size, maybe};
}

// ---- searching ---------------------------------------------------------------
export type Hit = {ref: string; title: string; sub: string; route: string; status?: Status; sample: boolean; /** text around the match, with \u0001 and \u0002 around the matched words */ snippet?: string};
export type GroupId = 'tool' | 'entry' | 'maker' | 'spec' | 'doc' | 'page' | 'note' | 'drawing';
export type Results = {groups: {id: GroupId; name: string; hits: Hit[]}[]; count: number; size?: string; /** nothing matched every word, so these match some of them */ loose: boolean; empty: boolean};
const GROUPS: Record<GroupId, string> = {tool: 'Tools and tables', entry: 'Reference', maker: 'Makers and models', spec: 'Specs', doc: 'Documents', page: 'Inside documents', note: 'Your notes', drawing: 'Your jobs and drawings'};
const LIMIT: Record<GroupId, number> = {tool: 60, entry: 150, maker: 30, spec: 40, doc: 30, page: 30, note: 20, drawing: 30};
const RANK = 'bm25(search_index,0,0,0,0,10,5,1)';

/** Pipe sizes each table or tool covers, by entry id. */
const COVERS: Record<string, Set<string>> = {pipe: new Set(SIZES), 'calc-support': new Set(), supports: new Set(), threads: new Set()};
for (const [set, x] of Object.entries(SETS)) for (const t of set === 'expansion' ? [] : x.tables) { const c = new Set(Object.keys(t.rows).map(k => k.split('x')[0])); COVERS[tableEntryId(set, t.id)] = c;
  if (set === 'threads') c.forEach(z => COVERS.threads.add(z)); if (set === 'supports') c.forEach(z => { COVERS.supports.add(z); COVERS['calc-support'].add(z); }); }
/**
 * The order fittings are listed in when they match a search equally well: the common ones first.
 * Long radius 90 butt weld, then the other 90s, tees and so on, then 45s, then short radius and street elbows. Within each: butt weld, socket weld, threaded, and malleable iron after forged steel.
 */
const ORDER = new Map((['buttweld', 'socketweld', 'threaded', 'flanges'] as const).flatMap((f, i) => SETS[f].tables.map((t, k): [string, number] => {
  const shape = t.drawing === 'bw-90lr' ? 0 : /street|90sr/.test(t.drawing) ? 3 : /-45$/.test(t.drawing) ? 2 : 1; return ['entry:' + tableEntryId(f, t.id), shape * 1000 + i * 200 + (/malleable/.test(t.std) ? 100 : 0) + k]; })));
type Row = {rowid: number; ref: string; grp: string; route: string; sub: string; rank: number};

const match = async (expr: string): Promise<Row[]> => (await Promise.all(([["grp IN ('tool','entry')", 400], ["grp IN ('maker','model')", 60], ["grp='spec'", 60], ["grp='doc'", 60], ["grp='page'", 60], ["grp='note'", 40], ["grp IN ('job','drawing')", 60]] as [string, number][]).map(([w, n]) => all<Row>(`SELECT rowid,ref,grp,route,sub,${RANK} AS rank FROM search_index WHERE search_index MATCH ? AND ${w} ORDER BY rank LIMIT ${n}`, [expr])))).flat();
const sized = (rows: Row[], size: string) => rows.filter(r => COVERS[r.ref.slice(6)]?.has(size));

export async function search(input: string): Promise<Results> {
  const none: Results = {groups: [], count: 0, loose: false, empty: true}, q = readQuery(input); if (!q.terms.length && !q.size) return none;
  await refreshIndex();
  let {size} = q, expr = q.terms.join(' AND '), rows: Row[] = [], loose = false;
  if (!q.terms.length) { // only a size was typed: everything that has a line for it
    rows = sized(await all<Row>("SELECT rowid,ref,grp,route,sub,rowid AS rank FROM search_index WHERE grp='tool' ORDER BY rowid"), size!);
  } else {
    if (q.maybe && !size) { const rest = q.terms.filter((_, i) => q.words[i] !== q.maybe).join(' AND '), r = rest ? await match(rest) : []; if (sized(r, q.maybe).length) { size = q.maybe; expr = rest; rows = r; } }
    if (!rows.length) rows = await match(expr);
    if (!rows.length) { // words are stored by their root, so a half-typed "evaporato" needs its shorter forms
      const w = q.words.at(-1)!; for (let n = 1; !rows.length && n <= 5 && w.length - n >= 4 && /^[a-z]+$/.test(w); n++) rows = await match([...q.terms.slice(0, -1), `"${w.slice(0, -n)}"*`].join(' AND ')); }
    if (!rows.length && q.terms.length > 1) { rows = await match(q.terms.join(' OR ')); loose = rows.length > 0; }
    if (size) rows = rows.filter(r => { const c = COVERS[r.ref.slice(6)]; return r.grp !== 'tool' || !c || c.has(size!); });
  }
  // an exact name first: someone typing "pipe" wants the pipe table
  const typed = q.words.join(' '), snips = new Map<number, string>(), need = rows.filter(r => r.grp === 'page' || r.grp === 'note').map(r => r.rowid);
  if (need.length && expr) for (const r of await all<{rowid: number; s: string}>(`SELECT rowid, snippet(search_index,6,char(1),char(2),'…',14) AS s FROM search_index WHERE search_index MATCH ? AND rowid IN (${need.map(() => '?')})`, [loose ? q.terms.join(' OR ') : expr, ...need])) snips.set(r.rowid, r.s);
  const items = await resolve(rows.map(r => r.grp === 'note' ? r.sub || 'none:' : r.ref));
  const named = new Set(expr && rows.some(r => ORDER.has(r.ref)) ? (await all<{ref: string}>("SELECT ref FROM search_index WHERE search_index MATCH ? AND grp='tool'", [`{title keywords} : (${loose ? q.terms.join(' OR ') : expr})`])).map(r => r.ref) : []); // the rest only mention the word in a note
  const fits = loose ? 0 : Math.min(...rows.filter(r => ORDER.has(r.ref)).map(r => r.rank));
  const out = new Map<GroupId, {hit: Hit; rank: number}[]>();
  rows.forEach((r, i) => {
    const it = items[i], id = (r.grp === 'model' ? 'maker' : r.grp === 'job' ? 'drawing' : r.grp) as GroupId; if (it.missing && r.grp !== 'note') return;
    const hit: Hit = {ref: r.ref, title: it.title, sub: it.sub, route: it.route, status: it.status, sample: it.sample}; let rank = !loose && ORDER.has(r.ref) ? fits + (ORDER.get(r.ref)! + (named.has(r.ref) || !expr ? 0 : 5000)) * 1e-7 : r.rank;
    if (r.grp === 'page') { const [page, ...rev] = r.sub.split('|'); Object.assign(hit, {route: r.route, sub: `Page ${page} · ${revName(rev.join('|'))}`, snippet: snips.get(r.rowid)}); }
    else if (r.grp === 'note') Object.assign(hit, {title: r.sub && !it.missing ? it.title : 'Note', sub: 'Your note', route: r.sub && !it.missing ? it.route : '#/saved?tab=notes', status: undefined, snippet: snips.get(r.rowid)});
    else { const t = it.title.toLowerCase(); if (ORDER.has(r.ref)) { /* already in order */ } else if (t === typed) rank *= 4; else if (t.startsWith(typed)) rank *= 1.6; else if (` ${t} `.includes(` ${typed} `)) rank *= 1.3; if (size && COVERS[r.ref.slice(6)]?.has(size)) { hit.route = withSize(it.route, size); hit.ref = `${r.ref}@${size}`; hit.sub = `At ${size}" · ${it.sub}`; } }
    (out.get(id) ?? out.set(id, []).get(id)!).push({hit, rank});
  });
  const groups = [...out].map(([id, h]) => ({id, best: Math.min(...h.map(x => x.rank)), h: h.sort((a, b) => a.rank - b.rank)})).sort((a, b) => a.best - b.best).map(({id, h}) => ({id, name: GROUPS[id], hits: h.slice(0, LIMIT[id]).map(x => x.hit)}));
  return {groups, count: groups.reduce((n, g) => n + g.hits.length, 0), size, loose, empty: false};
}
/** How many rows the index holds, for the readout in Settings. */
export const indexSize = async () => (await one<{n: number}>('SELECT count(*) AS n FROM search_index'))?.n ?? 0;
