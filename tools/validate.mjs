// Machine check: every published cell must have evidence, and "two-source" must mean two independent sources that agree.
import fs from 'fs'; const root = new URL('..', import.meta.url).pathname; let bad = 0, cells = 0; const say = m => { bad++; if (bad < 60) console.log('BAD', m); };
const num = s => { s = String(s).replace(/,/g, '').trim(); let m = s.match(/^(-?\d+)[\s-]+(\d+)\/(\d+)/); if (m) return +m[1] + m[2] / m[3]; m = s.match(/^(\d+)\/(\d+)/); if (m) return m[1] / m[2]; m = s.match(/-?\d*\.?\d+/); return m ? +m[0] : NaN; };
const {DRAWINGS} = fs.existsSync(root + 'app/js/draw.js') ? await import(root + 'app/js/draw.js') : {};
const {default: pipe} = await import(root + 'app/data/pipe.js'); const NPS = new Set(pipe.sizes.map(s => s.nps));
for (const id of ['threads','threaded','buttweld','socketweld','flanges','supports','expansion']) {
  const {default: d} = await import(`${root}app/data/${id}.js`); const ev = fs.existsSync(`${root}tools/evidence/${id}.json`) ? JSON.parse(fs.readFileSync(`${root}tools/evidence/${id}.json`)) : []; const E = new Map(ev.map(e => [`${e.table}|${e.row}|${e.key}`, e])); let n = 0; const ids = new Set();
  for (const t of d.tables) { if (ids.has(t.id)) say(`${id} duplicate table ${t.id}`); ids.add(t.id);
    if (DRAWINGS && !['threads','supports','expansion'].includes(id) && !DRAWINGS.includes(t.drawing)) say(`${t.id}: no drawing ${t.drawing}`);
    if (!['two-source','one-source','computed'].includes(t.check)) say(`${t.id}: check=${t.check}`); for (const k of t.sources) if (!d.sources[k]) say(`${t.id}: unknown source ${k}`);
    for (const [r, row] of Object.entries(t.rows)) { if (id !== 'expansion' && !r.split('x').every(x => NPS.has(x))) say(`${t.id}: size ${r}`);
      for (const [k, v] of Object.entries(row)) { if (!t.dims.some(x => x.key === k)) say(`${t.id} ${r} ${k}: not in dims`); if (v == null) continue; n++; const e = E.get(`${t.id}|${r}|${k}`), u = t.dims.find(x => x.key === k)?.unit;
        if (!e) { say(`${t.id} ${r} ${k}=${v}: no evidence`); continue; } if (e.value !== v) say(`${t.id} ${r} ${k}: data ${v} evidence ${e.value}`);
        const agree = new Set(e.seen.filter(s => { if (typeof v !== 'number') return true; let x = num(s.printed); if (s.unit === 'mm' && u === 'in') x /= 25.4; return Math.abs(x - v) <= (u === 'in' ? 0.0325 : Math.max(0.02, Math.abs(v) * 0.01)); }).map(s => s.src));
        if (agree.size < (t.check === 'two-source' ? 2 : t.check === 'one-source' ? 1 : 0)) say(`${t.id} ${r} ${k}=${v}: only ${agree.size} agreeing source(s): ${JSON.stringify(e.seen.map(s => s.src + ':' + s.printed + s.unit))}`); } } }
  cells += n; console.log(id, d.tables.length, 'tables', n, 'cells'); }
console.log(cells, 'cells,', bad, 'problems'); process.exit(bad ? 1 : 0);
