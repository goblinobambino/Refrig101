import {test} from 'vitest';
import assert from 'node:assert/strict';
import {categories, equipmentTypes, manufacturers, models, refrigerants} from '../src/data/pack/taxonomy';
import {entries, sources} from '../src/data/pack/entries';
import {DRAWINGS} from '../src/domain/draw.js';
import {FIELDS, type SectionId} from '../src/db/types';

const SECTIONS: SectionId[] = ['systems', 'mechanical', 'equipment', 'troubleshooting', 'calculators', 'electrical', 'drawings', 'knowledge'];
const ids = (rows: {id: string}[]) => new Set(rows.map(r => r.id));
const blocks = entries.flatMap(e => e.blocks.map(b => ({...b, entry: e.id})));
/** Every piece of text the reader can see in an entry. */
const texts = entries.flatMap(e => [e.title, e.summary, ...(e.media ?? []).map(m => m.caption ?? ''), ...(e.applies ?? []).map(a => a.note ?? ''), ...(e.revisions ?? []).map(r => r.change), ...e.blocks.flatMap(b => [b.body, b.statusNote ?? ''])].map(text => ({entry: e.id, text})));

const UNIT = /\d\s*(?:-\s*)?(?:psi[ag]?|k?pa|mpa|bar|inhg|°\s*[cf]?|degrees?|ft|feet|foot|lbs?|n[·.\-\s]?m|rpm|hz|v|volts?|m?a|amps?|kw|hp|w|tr|tons?|gpm|cfm|in|inch(?:es)?|mm|cm|m|metres?|l|kg|g|ppm|s|sec(?:onds?)?|min(?:utes?)?|h|hours?|days?)(?![a-z])|\d\s*[%"'″′]/i;

/** Refrigerant names are the only place a digit is allowed. */
const noNames = (t: string) => t.replace(/\bR-\d+[A-Za-z]*(\(E\))?|\bCO2\b/g, '');

test('the unit check itself catches what it should', () => {
  for (const t of ['30 psi', '200kPa', '-40 °F', '5°C', '50 ft-lb', '60 N·m', '1750 rpm', '600 V', '20 A', '75 kW', '2 in', '50 mm', '30%', '1/2"', '10 minutes']) assert.match(noNames(t), UNIT);
  for (const t of ['R-717', 'CO2 systems', 'R-134a', 'R-1234ze(E)']) assert.doesNotMatch(noNames(t), /\d/);
});

test('ids are unique and safe in a web address', () => {
  for (const [name, rows] of Object.entries({categories, refrigerants, equipmentTypes, manufacturers, models, entries, sources})) {
    assert.equal(ids(rows).size, rows.length, `${name} has a repeated id`);
    for (const r of rows) assert.match(r.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, `${name}: ${r.id}`);
  }
  for (const e of entries) assert.ok(!/^(pipe|threads|r717|supports|calc-.*|table-.*)$/.test(e.id), `${e.id} is kept for a built-in tool`);
});

test('names the database needs to be unique are unique', () => {
  assert.equal(new Set(manufacturers.map(m => m.name.toLowerCase())).size, manufacturers.length);
  assert.equal(new Set(models.map(m => `${m.manufacturer}/${m.model}`)).size, models.length);
});

test('every reference resolves', () => {
  const cat = new Map(categories.map(c => [c.id, c])), ref = ids(refrigerants), type = ids(equipmentTypes), maker = ids(manufacturers), model = new Map(models.map(m => [m.id, m])), src = ids(sources), draw = new Set(DRAWINGS), seen = new Set<string>();
  for (const c of categories) {
    assert.ok(SECTIONS.includes(c.section), c.id);
    if (c.parent) assert.ok(seen.has(c.parent) && cat.get(c.parent)!.section === c.section, `${c.id}: parent must come first, in the same section`);
    seen.add(c.id);
  }
  for (const m of models) assert.ok(maker.has(m.manufacturer) && type.has(m.equipmentType), m.id);
  for (const e of entries) {
    assert.ok(e.category && cat.get(e.category)?.section === e.section, `${e.id}: category`);
    for (const r of e.refrigerants ?? []) assert.ok(ref.has(r), `${e.id}: ${r}`);
    for (const a of e.applies ?? []) {
      if (a.equipmentType) assert.ok(type.has(a.equipmentType), `${e.id}: ${a.equipmentType}`);
      if (a.manufacturer) assert.ok(maker.has(a.manufacturer), `${e.id}: ${a.manufacturer}`);
      if (a.model) {
        const m = model.get(a.model);
        assert.ok(m && m.manufacturer === a.manufacturer && m.equipmentType === a.equipmentType, `${e.id}: ${a.model}`);
      }
    }
    for (const m of e.media ?? []) assert.ok(m.kind === 'sketch' && draw.has(m.target), `${e.id}: ${m.target}`);
    for (const b of e.blocks) {
      assert.ok(b.field in FIELDS, `${e.id}: ${b.field}`);
      for (const s of b.sources ?? []) assert.ok(src.has(s.id), `${e.id}: ${s.id}`);
    }
  }
});

test('every section has categories, and every section except calculators has an entry', () => {
  for (const s of SECTIONS) {
    assert.ok(categories.some(c => c.section === s), `${s}: categories`);
    if (s !== 'calculators') assert.ok(entries.some(e => e.section === s), `${s}: entry`);
  }
});

test('the set uses every field, claim type and shipped status', () => {
  for (const f of Object.keys(FIELDS)) assert.ok(blocks.some(b => b.field === f), f);
  for (const c of ['fact', 'explanation', 'hypothesis']) assert.ok(blocks.some(b => b.claim === c), c);
  for (const s of ['unverified', 'insufficient', 'outdated']) assert.ok(blocks.some(b => b.status === s), s);
});

test('no numbers: no digit with a unit, and digits only in refrigerant names', () => {
  for (const {entry, text} of texts) {
    assert.doesNotMatch(noNames(text), UNIT, entry);
    assert.doesNotMatch(noNames(text), /\d/, `${entry}: ${text}`);
  }
  for (const e of entries) assert.doesNotMatch(noNames(e.keywords ?? ''), UNIT, `${e.id}: keywords`);
});

test('everything is marked as a sample and nothing claims to be verified', () => {
  for (const e of entries) {
    assert.equal(e.sample, true, e.id);
    assert.ok(e.blocks.length > 0, e.id);
  }
  for (const b of blocks) {
    assert.ok(['unverified', 'insufficient', 'outdated'].includes(b.status ?? ''), b.entry);
    assert.match(b.statusNote ?? '', /^Sample text, no source attached/, b.entry);
    if (b.claim === 'fact' && !b.sources?.length) assert.equal(b.status, 'insufficient', `${b.entry}: a fact with no source`);
    if (b.field === 'troubleshooting') assert.equal(b.claim, 'hypothesis', b.entry);
  }
  for (const {entry, text} of texts) assert.doesNotMatch(text, /verif|certified|confirmed|guarantee|proven/i, entry);
});

test('every entry has safety text that points to the documents that govern the work', () => {
  for (const e of entries) assert.ok(e.blocks.some(b => b.field === 'safety'), e.id);
  for (const b of blocks.filter(b => b.field === 'safety')) for (const w of ["site's procedures", "manufacturer's instructions", 'governing code']) assert.ok(b.body.includes(w), `${b.entry}: ${w}`);
});

test('nothing is said about a real maker', () => {
  const real = manufacturers.filter(m => !m.sample);
  for (const m of real) assert.equal(m.note, undefined, m.id);
  for (const m of models) assert.ok(m.sample && manufacturers.find(k => k.id === m.manufacturer)?.sample, m.id);
  for (const e of entries) {
    for (const a of e.applies ?? []) assert.ok(!real.some(m => m.id === a.manufacturer), e.id);
    const all = [e.keywords ?? '', ...texts.filter(t => t.entry === e.id).map(t => t.text)].join(' ');
    for (const m of real) assert.doesNotMatch(all, new RegExp(`\\b${m.name}\\b`, 'i'), `${e.id}: ${m.name}`);
  }
});
