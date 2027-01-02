/**
 * Puts the content pack together: the written entries plus one entry for every built-in tool and table,
 * so search, favourites, notes and verification treat them all the same way.
 */
import type {Pack, PackBlock, PackEntry, PackSource} from '../../db/types';
import {hash} from '../../db/client';
import {categories, equipmentTypes, manufacturers, models, refrigerants} from './taxonomy';
import {entries as samples, sources as sampleSources} from './entries';
import {entries as sourced, sources as sourcedSources} from './sourced';
import {documents} from './documents';
import {CALCS} from '../../domain/calculators';
import {FAMILIES, FITTINGS, PIPE, R717, SETS, SIZES, fittingTitle, tableEntryId, type FamilyId, type Table, type TableSource} from '../tables';

/** `data` is the figures behind a claim. It is part of the fingerprint a person's check is tied to, so changing one number in a table ends the check. */
export type BuiltBlock = PackBlock & {data?: string};
export type BuiltPack = Omit<Pack, 'entries'> & {/** entry ids that changed: old id to new id */ renames?: Record<string, string>; entries: (Omit<PackEntry, 'blocks'> & {blocks: BuiltBlock[]})[]};
/** Raise this when the installer or the search index stores things differently, so every phone installs again. */
const FORMAT = 1;

// ---- how each figure was checked, said plainly
const CHECKED: Record<Table['check'], string> = {
  'two-source': 'Two or more published sources were compared by software and matched. Not yet checked by a person.',
  'one-source': 'Found in one source only, so nothing backs it up yet. Not yet checked by a person.',
  computed: 'Worked out by software from published figures. Not yet checked by a person.',
};
const srcId = (set: string, key: string) => `src-${set}-${key}`;
const toSources = (set: string, s: Record<string, TableSource>): PackSource[] => Object.entries(s).map(([k, v]) => ({id: srcId(set, k), title: v.title, publisher: v.publisher, revision: v.edition, url: v.url, how: v.how}));
const bySize = (a: string, b: string) => { const [x, y] = [a, b].map(k => k.split('x').map(p => SIZES.indexOf(p))); return x[0] - y[0] || (y[1] ?? 0) - (x[1] ?? 0); };
const range = (keys: string[]) => { const s = [...new Set(keys.map(k => k.split('x')[0]))].sort(bySize); return s.length > 1 && s.every(k => SIZES.includes(k)) ? `NPS ${s[0]} to ${s.at(-1)}` : ''; };
function tableBlock(set: string, t: Table, title: string): BuiltBlock {
  const keys = Object.keys(t.rows), r = set === 'expansion' ? '' : range(keys), dims = t.dims.map(d => /^[A-Z][A-Z0-9]{0,3}$/.test(d.key) ? `${d.key} (${d.label})` : d.label).join(', ');
  return {field: 'values', claim: 'fact', body: [`${title}. Standard: ${t.std}. ${r ? r + ', ' : ''}${keys.length} rows. Figures: ${dims}.`, t.note].filter(Boolean).join('\n\n'), status: 'unverified', statusNote: CHECKED[t.check],
    sources: t.sources.map(id => ({id: srcId(set, id)})), data: JSON.stringify([title, t.std, t.dims, t.rows])};
}

// ---- words a mechanic would type that are not in the title
const FAMILY: Record<FamilyId, {name: string; words: string}> = {threaded: {name: 'Threaded', words: 'screwed NPT fitting'}, buttweld: {name: 'Butt weld', words: 'buttweld BW welded weld fitting'}, socketweld: {name: 'Socket weld', words: 'socketweld SW fitting'}, flanges: {name: '', words: 'flanged RF raised face'}};
const SHAPE: [RegExp, string][] = [[/90/, '90 ell elbow 90s'], [/-45/, '45 ell elbow 45s'], [/tee/, 'tee branch outlet'], [/street/, 'street ell male female'], [/coupling/, 'coupling cplg'], [/reducer|conc|ecc|redtee/, 'reducer reducing swage'], [/conc/, 'concentric'], [/ecc/, 'eccentric'], [/-cap/, 'cap end'], [/lr$/, 'LR long radius'], [/sr$/, 'SR short radius'], [/fl-wn/, 'weldneck WN'], [/fl-so/, 'slip on SO SORF'], [/fl-blind/, 'blind BF'], [/fl-bolts/, 'stud studs nut nuts bolts bolt circle hole wrench']];
export const tableTitle = (t: Table & {fam: FamilyId}) => { const f = FAMILY[t.fam].name, n = fittingTitle(t); return f ? `${f} ${n[0].toLowerCase()}${n.slice(1)}` : n; };
const fittings: BuiltPack['entries'] = FITTINGS.map(t => ({id: tableEntryId(t.fam, t.id), kind: 'table', title: tableTitle(t), summary: t.std, section: 'mechanical', category: 'mech-fittings', route: `#/fitting/${tableEntryId(t.fam, t.id)}`,
  keywords: [FAMILY[t.fam].words, ...SHAPE.filter(([re]) => re.test(t.drawing)).map(s => s[1]), t.cls && `${t.cls} lb class`, 'dimensions takeoff'].filter(Boolean).join(' '), media: t.drawing ? [{kind: 'sketch', target: t.drawing}] : [], blocks: [tableBlock(t.fam, t, tableTitle(t))]}));

// ---- the other tables
const pipe: BuiltPack['entries'][number] = {id: 'pipe', kind: 'tool', title: 'Pipe size', summary: 'Outside diameter, wall, inside diameter, weight and volume for steel pipe', section: 'mechanical', category: 'mech-piping', route: '#/pipe',
  keywords: 'pipe chart schedule sch 40 80 160 STD XS XXS wall thickness OD ID bore weight per foot volume NPS DN nominal steel A53 A106 A333', blocks: [{field: 'values', claim: 'fact', status: 'unverified', statusNote: CHECKED['two-source'],
    body: `Outside diameter and wall for steel pipe. Standard: ${PIPE.std}. NPS ${SIZES[0]} to ${SIZES.at(-1)}, ${PIPE.sizes.reduce((n, s) => n + s.walls.length, 0)} walls. Inside diameter, weight and volume are worked out from these two figures.`, sources: Object.keys(PIPE.sources).map(k => ({id: srcId('pipe', k)})), data: JSON.stringify([PIPE.std, PIPE.sizes])}]};
const threads: BuiltPack['entries'][number] = {id: 'threads', kind: 'table', title: 'Pipe threads (NPT)', summary: 'Threads per inch, engagement and thread length', section: 'mechanical', category: 'mech-fittings', route: '#/threads',
  keywords: 'NPT thread TPI threads per inch engagement make-up makeup hand tight wrench screwed taper die', blocks: SETS.threads.tables.map(t => tableBlock('threads', t, t.name))};
const supports: BuiltPack['entries'][number] = {id: 'supports', kind: 'table', title: 'Supports table: hanger spacing and rod size', summary: 'Longest span between supports, from several documents kept apart', section: 'mechanical', category: 'mech-supports', route: '#/calc/support',
  keywords: 'hanger hangers support spacing span rod size clevis trapeze pipe rack IIAR B31.1', blocks: SETS.supports.tables.map(t => tableBlock('supports', t, t.name))};
const expansion: BuiltPack['entries'] = SETS.expansion.tables.map(t => ({id: tableEntryId('expansion', t.id), kind: 'table', title: t.name, summary: 'Published growth per 100 ft at each temperature', section: 'mechanical', category: 'mech-piping', route: '#/calc/expansion',
  keywords: 'thermal expansion contraction shrink growth coefficient loop carbon steel', blocks: [tableBlock('expansion', t, t.name)]}));
const r717: BuiltPack['entries'][number] = {id: 'r717', kind: 'tool', title: 'R-717 pressure and temperature', summary: 'Ammonia saturation, superheat and subcooling at your elevation', section: 'calculators', category: 'calc-refrigerant', route: '#/r717', refrigerants: ['r-717'],
  keywords: 'ammonia NH3 R717 PT chart P/T saturation saturated superheat subcooling gauge pressure psig vacuum boiling point enthalpy density', blocks: [{field: 'values', claim: 'fact', status: 'unverified', statusNote: `${CHECKED.computed} ${R717.checks.length} published values were compared with it.`,
    body: `Saturation pressure, density and enthalpy of pure ammonia from ${R717.sat[0].tF} to ${R717.sat.at(-1)!.tF} °F. Computed from a published equation, not copied from a printed table.`, sources: Object.keys(R717.sources).map(k => ({id: srcId('r717', k)})), data: JSON.stringify(R717.sat)}]};

const CALC_WORDS: Record<string, string> = {offset: 'offset set run travel 45 simple jog', rolling: 'rolling offset rise roll travel true offset', odd: 'odd angle elbow cut 90 trim miter mitre', 'cut-thd': 'cut length takeoff take-off take off centre to centre center threaded screwed end to end', 'cut-sw': 'cut length takeoff take-off take off centre to centre center socket weld gap', 'cut-bw': 'cut length takeoff take-off take off centre to centre center butt weld root gap', slope: 'slope grade fall pitch drain percent inches per foot', expansion: 'thermal expansion growth contraction shrink', support: 'hanger support spacing span rod'};
const CALC_CAT: Record<string, string> = {expansion: 'calc-piping', support: 'calc-piping'};
const calcs: BuiltPack['entries'] = CALCS.map(c => ({id: `calc-${c.id}`, kind: 'tool', title: c.name, summary: c.hint, section: 'calculators', category: CALC_CAT[c.id] ?? 'calc-fabrication', route: `#/calc/${c.id}`, keywords: `calculator calculate ${CALC_WORDS[c.id] ?? ''}`,
  blocks: [c.id === 'support' ? {field: 'description', claim: 'explanation', status: 'unverified', statusNote: 'Not yet checked by a person.', body: `${c.hint}. Looks the size up in the supports table and shows each document's figure apart. It does not calculate a span.`}
    : {field: 'description', claim: 'explanation', status: 'unverified', statusNote: 'The sums were tested by software against worked examples. Not yet checked by a person.', body: `${c.hint}. The worked examples are listed under Calculator checks. Any table figure it uses carries its own status.`}]}));

const checks: BuiltPack['entries'][number] = {id: 'checks', kind: 'tool', title: 'Calculator checks', summary: 'Worked examples the sums are tested against', section: 'calculators', route: '#/checks', keywords: 'worked examples test proof accuracy check math',
  blocks: [{field: 'description', claim: 'explanation', status: 'unverified', statusNote: 'Run by software on this phone. Not yet checked by a person.', body: 'Runs every calculator on worked examples and shows the expected answer beside the one the app gives.'}]};

/** When an entry gets a new id, add `'old-id': 'new-id'` here and leave it for good. Favourites, notes, history and checks then follow it. */
const renames: Record<string, string> = {};

const builtIn = [pipe, threads, ...fittings, supports, ...expansion, r717, ...calcs, checks];
/** A sourced topic takes the place of the sample with the same id. */
const written = [...sourced, ...samples.filter(s => !sourced.some(e => e.id === s.id))], writtenSources = [...sampleSources, ...sourcedSources];
const body = {renames, categories, refrigerants, equipmentTypes, manufacturers, models, documents, entries: [...builtIn, ...written] as BuiltPack['entries'],
  sources: [...toSources('pipe', PIPE.sources), ...toSources('r717', R717.sources), ...Object.entries(SETS).flatMap(([id, s]) => toSources(id, s.sources)), ...writtenSources]};
/** The version is a fingerprint of the content itself, so any change to it is installed the next time the app opens. */
export const pack: BuiltPack = {version: hash(FORMAT + JSON.stringify(body)), ...body};

// ---- for the screens
export type Notes = {id: string; name: string; gaps: string[]; confirm: string[]; sources: Record<string, TableSource>; route: string};
const notes = (id: string, name: string, s: Pick<Notes, 'gaps' | 'confirm' | 'sources'>, route: string): Notes => ({id, name, gaps: s.gaps, confirm: s.confirm, sources: s.sources, route});
/** Known gaps, and what to confirm before relying on each set of tables. */
export const NOTES: Notes[] = [
  notes('pipe', 'Pipe sizes', PIPE, '#/pipe'), notes('threads', 'Pipe threads', SETS.threads, '#/threads'), ...FAMILIES.map(f => notes(f.id, f.id === 'flanges' ? f.name : `${f.name} fittings`, SETS[f.id], `#/fittings/${f.id}`)),
  notes('supports', 'Supports', SETS.supports, '#/calc/support'), notes('expansion', 'Thermal expansion', SETS.expansion, '#/calc/expansion'), notes('r717', 'R-717 (ammonia)', R717, '#/r717'),
];
/** Gaps and confirm notes behind an entry. Written entries have none. */
export const notesFor = (entryId: string) => { const m = /^table-([a-z]+)-/.exec(entryId); return NOTES.find(n => n.id === (m?.[1] ?? entryId)); };
