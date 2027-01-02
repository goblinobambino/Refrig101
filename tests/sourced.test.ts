/** Holds the sourced topics to their rule: no claim without the words it came from. */
import {describe, expect, test} from 'vitest';
import {existsSync, readFileSync} from 'node:fs';
import * as bc from '../src/data/pack/sourced/bc'; import * as bcsafety from '../src/data/pack/sourced/bcsafety'; import * as alberta from '../src/data/pack/sourced/alberta'; import * as ammonia from '../src/data/pack/sourced/ammonia'; import * as shock from '../src/data/pack/sourced/shock'; import * as general from '../src/data/pack/sourced/general';
import {categories, equipmentTypes, manufacturers, refrigerants} from '../src/data/pack/taxonomy'; import {DRAWINGS} from '../src/domain/draw.js'; import {FIELDS} from '../src/db/types';
type Ev = {entry: string; /** position in blocks, from 0 */ block: number; source: string; /** file name in tools/library without the ending */ file: string; /** page of the file, from 1 */ page: number; quote: string};
const LIB = new URL('../tools/library/', import.meta.url), areas = {bc, bcsafety, alberta, ammonia, shock, general}, squash = (s: string) => s.normalize('NFKC').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\s+/g, '').toLowerCase();
/** Numbers in a text, without the ones that are only names: refrigerants, codes, forms, clauses, editions. */
const names = /\bR-\d+[A-Za-z]*(\(E\))?|\bCO2\b|\bH2O\b|\bN2\b|\bB(51|52|31\.\d+|16\.\d+)(M)?(-\d+)?\b|\bAB-\d+\b|\bIB\d+-\d+\b|\b(D|IB|SO)-BP[ -]\d{4}-\d+\b|\bSection (IX|VIII|V|II)\b/g, nums = (s: string) => s.replace(names, ' ').replace(/(\d),(?=\d{3}\b)/g, '$1').match(/\d+(?:\.\d+)?/g) ?? [];
const pages = new Map<string, string[]>(), page = (file: string, n: number) => { if (!pages.has(file)) pages.set(file, readFileSync(new URL(`${file}.txt`, LIB), 'utf8').split(/^=== page \d+\n/m).slice(1).map(squash)); return pages.get(file)![n - 1]; };
const WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], has = (said: string[], text: string, n: string) => said.includes(n) || (+n <= 12 && new RegExp(`\\b${WORDS[+n]}\\b`, 'i').test(text));

for (const [name, area] of Object.entries(areas)) describe(name, () => {
  const ev = JSON.parse(readFileSync(new URL(`../tools/evidence/topics/${name}.json`, import.meta.url), 'utf8')) as Ev[], src = new Map(area.sources.map(s => [s.id, s])), of = (e: string, i: number) => ev.filter(x => x.entry === e && x.block === i);
  test('every fact names a document and page, and has the words it came from', () => {
    for (const e of area.entries) e.blocks.forEach((b, i) => { const at = `${e.id} block ${i} (${b.field})`;
      for (const s of b.sources ?? []) { expect(src.has(s.id), `${at}: ${s.id}`).toBe(true); expect(s.locator?.trim(), `${at}: page`).toBeTruthy(); }
      if (b.claim === 'fact' && b.status !== 'insufficient') { expect(b.sources?.length, `${at}: no source`).toBeGreaterThan(0); for (const s of b.sources!) expect(of(e.id, i).some(x => x.source === s.id), `${at}: no quote from ${s.id}`).toBe(true); } });
  });
  test('every number is in the words quoted', () => {
    for (const e of area.entries) { const all = ev.filter(x => x.entry === e.id).map(x => x.quote).join(' ');
      e.blocks.forEach((b, i) => { const text = of(e.id, i).map(x => x.quote).join(' '), said = nums(text); for (const n of nums(b.body)) expect(has(said, text, n), `${e.id} block ${i} (${b.field}): ${n} is not in its quotes`).toBe(true); });
      for (const n of nums(`${e.title} ${e.summary}`)) expect(has(nums(all), all, n), `${e.id} summary: ${n}`).toBe(true); }
  });
  test('every quote points at a real block and source, and is short', () => { for (const x of ev) { const b = area.entries.find(e => e.id === x.entry)?.blocks[x.block]; expect(b?.sources?.some(s => s.id === x.source), `${x.entry} ${x.block} ${x.source}`).toBe(true); expect(x.quote.split(/\s+/).length, `${x.entry} ${x.block}: too long`).toBeLessThanOrEqual(60); expect(x.quote.split(/\s+/).length).toBeGreaterThan(3); } });
  test.skipIf(!existsSync(new URL('index.json', LIB)))('the words are on that page of the document', () => { for (const x of ev) for (const part of x.quote.split('[...]')) expect(page(x.file, x.page)?.includes(squash(part)), `${x.entry} ${x.block}: not on page ${x.page} of ${x.file}: ${part}`).toBe(true); });
  test('fields, lists and sketches exist; nothing claims to be verified; no maker is named', () => {
    const cat = new Map(categories.map(c => [c.id, c]));
    for (const e of area.entries) { expect(e.sample, e.id).toBeFalsy(); expect(cat.get(e.category ?? '')?.section, e.id).toBe(e.section); for (const r of e.refrigerants ?? []) expect(refrigerants.some(x => x.id === r), `${e.id} ${r}`).toBe(true);
      for (const a of e.applies ?? []) { expect(equipmentTypes.some(t => t.id === a.equipmentType), `${e.id} ${a.equipmentType}`).toBe(true); expect(a.manufacturer).toBeUndefined(); } for (const m of e.media ?? []) expect(DRAWINGS).toContain(m.target);
      const text = [e.title, e.summary, ...e.blocks.map(b => b.body)].join(' '); for (const m of manufacturers.filter(m => !m.sample)) expect(text, e.id).not.toMatch(new RegExp(`\\b${m.name}\\b`, 'i'));
      for (const b of e.blocks) { expect(b.field in FIELDS, `${e.id} ${b.field}`).toBe(true); expect(['unverified', 'insufficient', 'outdated']).toContain(b.status); if (b.field === 'troubleshooting' && !b.sources?.length) expect(b.claim, e.id).toBe('hypothesis'); } }
  });
});
test('sourced topics have their own ids', () => { const ids = Object.values(areas).flatMap(a => a.entries.map(e => e.id)), s = Object.values(areas).flatMap(a => a.sources.map(x => x.id)); expect(new Set(ids).size).toBe(ids.length); expect(new Set(s).size).toBe(s.length); });
