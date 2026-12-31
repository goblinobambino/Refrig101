// Machine check: every published cell must have evidence, and "two-source" must mean two independent sources that agree.
// Evidence marked `disagrees` never counts, and a reading that is off by more than print rounding must carry that mark.
// Evidence with a `basis` (raised face not included) is compared after adding the 1/16 in raised face.
import fs from 'fs';
const root = new URL('..', import.meta.url).pathname, TABLES = root + 'src/data/tables/', EVIDENCE = root + 'tools/evidence/', NOTE_WORDS = 60, RAISED_FACE = 1 / 16;
let bad = 0, cells = 0;
const say = m => { bad++; if (bad < 60) console.log('BAD', m); };
const num = s => { s = String(s).replace(/,/g, '').trim(); let m = s.match(/^(-?\d+)[\s-]+(\d+)\/(\d+)/); if (m) return +m[1] + m[2] / m[3]; m = s.match(/^(\d+)\/(\d+)/); if (m) return m[1] / m[2]; m = s.match(/-?\d*\.?\d+/); return m ? +m[0] : NaN; };
const publisher = src => /^etb\d*$/.test(src) ? 'etb' : /^(fpf|ferro)/.test(src) ? 'ferrobend' : /^pipeng/.test(src) ? 'pipeng' : src; // pages of one publisher are one witness
const strings = x => typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(strings) : [];
const {DRAWINGS} = await import(root + 'src/domain/draw.js');
const {default: pipe} = await import(TABLES + 'pipe.js'); const NPS = new Set(pipe.sizes.map(s => s.nps));
for (const id of ['threads', 'threaded', 'buttweld', 'socketweld', 'flanges', 'supports', 'expansion']) {
  const {default: d} = await import(`${TABLES}${id}.js`), ev = JSON.parse(fs.readFileSync(`${EVIDENCE}${id}.json`)), E = new Map(), ids = new Set(), used = new Set(); let n = 0;
  for (const e of ev) { const k = `${e.table}|${e.row}|${e.key}`; if (E.has(k)) say(`${id} duplicate evidence ${k}`); E.set(k, e); for (const s of e.seen) if (!d.sources[s.src]) say(`${k}: evidence from unknown source ${s.src}`); }
  for (const s of strings(d)) if (!/^https?:/.test(s) && /\bcenter/i.test(s)) say(`${id}: "center" in "${s.slice(0, 60)}"`);
  for (const t of d.tables) {
    if (ids.has(t.id)) say(`${id} duplicate table ${t.id}`); ids.add(t.id);
    if (!['threads', 'supports', 'expansion'].includes(id) && !DRAWINGS.includes(t.drawing)) say(`${t.id}: no drawing ${t.drawing}`);
    if (!['two-source', 'one-source', 'computed'].includes(t.check)) say(`${t.id}: check=${t.check}`);
    for (const k of t.sources) if (!d.sources[k]) say(`${t.id}: unknown source ${k}`);
    const words = (t.note ?? '').split(/\s+/).filter(Boolean).length; if (words > NOTE_WORDS) say(`${t.id}: note is ${words} words`);
    for (const [r, row] of Object.entries(t.rows)) {
      if (id !== 'expansion' && !r.split('x').every(x => NPS.has(x))) say(`${t.id}: size ${r}`);
      for (const [k, v] of Object.entries(row)) {
        const dim = t.dims.find(x => x.key === k), at = `${t.id} ${r} ${k}`; if (!dim) { say(`${at}: not in dims`); continue; }
        const e = E.get(`${t.id}|${r}|${k}`); if (v == null) { if (e) say(`${at}: blank, but has evidence`); continue; }
        n++; if (!e) { say(`${at}=${v}: no evidence`); continue; } used.add(e); if (e.value !== v) say(`${at}: data ${v} evidence ${e.value}`);
        const agrees = s => { let x = num(s.printed); if (s.unit === 'mm' && dim.unit === 'in') x /= 25.4; if (s.basis) x += RAISED_FACE; return Math.abs(x - v) <= (dim.unit === 'in' ? 0.0325 : Math.max(0.02, Math.abs(v) * 0.01)); };
        if (t.check !== 'computed') for (const s of e.seen) if (!s.disagrees && !agrees(s)) say(`${at}=${v}: ${s.src} prints ${s.printed} ${s.unit} and is not marked as disagreeing`);
        for (const s of e.seen) if (!t.sources.includes(s.src)) say(`${at}: ${s.src} is in the evidence but not in the table's sources`);
        const agree = new Set(e.seen.filter(s => !s.disagrees && (t.check === 'computed' || agrees(s))).map(s => publisher(s.src)));
        if (agree.size < (t.check === 'two-source' ? 2 : 1)) say(`${at}=${v}: only ${agree.size} agreeing source(s): ${JSON.stringify(e.seen.map(s => s.src + ':' + s.printed + s.unit))}`);
      } } }
  for (const e of ev) if (!used.has(e) && e.table !== 'gap') say(`${id}: evidence for a cell that is not published: ${e.table} ${e.row} ${e.key}`);
  cells += n; console.log(id, d.tables.length, 'tables', n, 'cells'); }
console.log(cells, 'cells,', bad, 'problems'); process.exit(bad ? 1 : 0);
