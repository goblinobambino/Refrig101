import * as C from './calc.js';
import {drawFitting, drawPipeSection, drawCompare} from './draw.js';
import {DB, SIZES, DN} from '../data/index.js';
import EXAMPLES, {checkExample} from './examples.js';
import {CALCS, SKETCH, calcById, engagement} from './calcs.js';
import {S, save, backupJson, restore, $, esc, toast, fmt, sub, vcell, len, atm, press, frac, dec, mm, sheet, closeSheet, pickSize, keypad} from './ui.js';

const FAM = {threaded:'Threaded', buttweld:'Butt weld', socketweld:'Socket weld', flanges:'Flanges'};
const ICON = {
  pipe:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.5"/>', fit:'<path d="M3 8h7a6 6 0 0 1 6 6v7M3 3h9a9 9 0 0 1 9 9v9M3 3v5M16 21h5"/>',
  calc:'<path d="M3 19h18L3 6zM7 19v-4h4"/>', r717:'<path d="M12 3v11.5M9 5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0z"/>', more:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>', left:'<path d="m15 4-8 8 8 8"/>', right:'<path d="m9 4 8 8-8 8"/>'};
const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true" ${'search left right'.includes(n) ? 'width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle"' : ''}>${ICON[n]}</svg>`;
const pipeOf = n => DB.pipe.sizes.find(s => s.nps === n);
const wallOf = (n, sch) => { const p = pipeOf(n); return p.walls.find(w => w.sch.includes(sch)) || p.walls.find(w => w.sch.includes('STD')) || p.walls[0]; };
const schName = w => w.sch.map(s => /^\d/.test(s) ? 'Sch ' + s : s).join(' / ');
const go = h => { location.hash = h; };

// ---- lookup helpers
const allTables = Object.keys(FAM).flatMap(f => DB[f].tables.map(t => ({...t, fam:f})));
const tableById = id => allTables.find(t => t.id === id);
const rowsFor = (t, size) => Object.keys(t.rows).filter(k => k === size || k.startsWith(size + 'x'));
const title = t => `${t.name}${t.cls ? `, Class ${t.cls}` : ''}`;
const isFine = (fam, k) => fam === 'socketweld' && k === 'B'; // bore: a rounded 1/16 would mislead
function takeoffText(t, row) {
  if (t.fam === 'threaded' && (row.A ?? row.C) != null) { const e = engagement(S.size), v = row.A ?? row.C;
    return e == null ? ['Takeoff', null, 'thread make-up for this size is not verified yet'] : ['Takeoff', v - e, `${frac(v)} less ${frac(e)} thread make-up`]; }
  if (t.fam === 'socketweld' && row.A != null) return ['Takeoff', row.A, 'centre to socket bottom. Add your bottom gap'];
  if (t.fam === 'buttweld' && (row.A ?? row.B ?? row.C) != null) return ['Takeoff', row.A ?? row.B ?? row.C, 'centre to weld face. Root gap comes off the pipe'];
  return null;
}
const CHECK = {'two-source':'<span class="good">Checked against two sources</span>', 'one-source':'<span class="badt">One source only. Confirm before cutting</span>', computed:'<span class="good">Calculated, then checked against published values</span>'};
function sourceBlock(mod, t) {
  const keys = t?.sources || Object.keys(mod.sources || {});
  return `<div class="src">${t?.check ? CHECK[t.check] + '<br>' : ''}${t?.std ? `Standard: ${esc(t.std)}<br>` : ''}${keys.map(k => { const s = mod.sources[k]; return s ? `Source: ${esc(s.title)}${s.publisher ? ', ' + esc(s.publisher) : ''}${s.edition ? ' (' + esc(s.edition) + ')' : ''}` : ''; }).filter(Boolean).join('<br>')}</div>`;
}
const confirmBox = list => list?.length ? `<div class="confirm"><b>Confirm first</b>${list.map(c => `<p>${esc(c)}</p>`).join('')}</div>` : '';
function favBtns(key, name) {
  const on = S.favs.includes(key), n = S.notes[key];
  return `<div class="pair"><button class="btn" data-fav="${esc(key)}" aria-pressed="${on}">${on ? '★ Saved' : '☆ Favourite'}</button><button class="btn" data-note="${esc(key)}" data-name="${esc(name)}">${n ? 'Edit note' : 'Add note'}</button></div>${n ? `<div class="confirm"><b>My note</b><p style="white-space:pre-wrap">${esc(n)}</p></div>` : ''}`;
}
const unitSeg = () => `<div class="seg" role="group" aria-label="Units">${[['frac','Fraction'],['dec','Decimal'],['mm','mm']].map(([k, n]) => `<button data-units="${k}" aria-pressed="${S.units === k}">${n}</button>`).join('')}</div>`;

// ---- screens
function vPipe() {
  const p = pipeOf(S.size), w = wallOf(S.size, S.sch), id = p.od - 2 * w.t, vol = C.pipeVolume({od:p.od, wall:w.t});
  const lb = C.pipeWeight({od:p.od, wall:w.t}), kgm = lb * 1.488164, metric = S.units === 'mm';
  const cmp = S.cmp && pipeOf(S.cmp.size), cw = cmp && wallOf(S.cmp.size, S.cmp.sch);
  const col = (q, x) => { const v = C.pipeVolume({od:q.od, wall:x.t}); return [q.od, x.t, q.od - 2 * x.t, C.pipeWeight({od:q.od, wall:x.t}), v.galPerFt]; };
  let html = `<h1>${S.size}" pipe, ${schName(w)}</h1>${unitSeg()}
   <div class="chips" role="group" aria-label="Schedule">${p.walls.map(x => `<button class="chip" data-sch="${x.sch[0]}" aria-pressed="${x === w}">${x.sch.join('/')}</button>`).join('')}</div>`;
  if (cmp) {
    const a = col(p, w), b = col(cmp, cw), lab = ['OD', 'Wall', 'ID', metric ? 'kg/m' : 'lb/ft', metric ? 'L/m' : 'US gal/ft'];
    const show = (v, i) => i < 3 ? fmt(v, 'in', i > 0) : i === 3 ? (metric ? v * 1.488164 : v).toFixed(2) : (metric ? v * 12.4193 : v).toFixed(v < 1 ? 4 : 3);
    html += `<div class="draw">${drawCompare({od:p.od, wall:w.t, label:`${S.size}" ${schName(w)}`}, {od:cmp.od, wall:cw.t, label:`${S.cmp.size}" ${schName(cw)}`}, (v, u) => fmt(v, u, true))}</div>
     <table><tr><th></th><th style="text-align:right">${S.size}" ${schName(w)}</th><th style="text-align:right">${S.cmp.size}" ${schName(cw)}</th></tr>${lab.map((l, i) => `<tr><th>${l}</th><td class="v">${show(a[i], i)}</td><td class="v">${show(b[i], i)}</td></tr>`).join('')}</table>
     <h2>Second pipe</h2><button class="btn" data-act="cmp-size">Size: ${S.cmp.size}"</button><div class="chips">${cmp.walls.map(x => `<button class="chip" data-cmpsch="${x.sch[0]}" aria-pressed="${x === cw}">${x.sch.join('/')}</button>`).join('')}</div>
     <button class="btn" data-act="cmp-off">Stop comparing</button>`;
  } else html += `<div class="draw">${drawPipeSection({od:p.od, wall:w.t, label:`${S.size}" ${schName(w)}`}, (v, u) => fmt(v, u, true))}</div>
     <table><tr><th>Outside dia.</th>${vcell(p.od, 'in')}</tr><tr><th>Wall</th>${vcell(w.t, 'in', true)}</tr><tr><th>Inside dia.</th>${vcell(id, 'in', true)}</tr>
     <tr><th>Weight</th><td class="v">${metric ? kgm.toFixed(2) + ' kg/m' : lb.toFixed(2) + ' lb/ft'}<small>${metric ? lb.toFixed(2) + ' lb/ft' : kgm.toFixed(2) + ' kg/m'}</small></td></tr>
     <tr><th>Volume inside</th><td class="v">${metric ? vol.litrePerM.toFixed(3) + ' L/m' : vol.galPerFt.toFixed(4) + ' US gal/ft'}<small>${vol.ft3PerFt.toFixed(5)} ft³/ft</small></td></tr></table>
     <button class="btn main" data-act="cmp-on">Compare with another pipe</button>`;
  html += favBtns(`pipe:${S.size}`, `${S.size}" pipe`);
  // everything for this size
  html += `<h2>Everything for ${S.size}"</h2>`;
  const th = DB.threads.tables.find(t => t.id === 'npt')?.rows[S.size];
  if (th) html += `<a class="row" href="#/threads"><span>NPT thread<small>${th.TPI} threads per inch</small></span><b>${fmt(th.EN)}</b></a>`;
  for (const f of Object.keys(FAM)) {
    const list = allTables.filter(t => t.fam === f && rowsFor(t, S.size).length);
    if (list.length) html += `<h2>${FAM[f]}</h2>` + list.map(fitRow).join('');
  }
  for (const c of CALCS.filter(c => c.sized)) html += c.id === 'support' ? `<a class="row" href="#/calc/support"><span>Support spacing</span><b>›</b></a>` : '';
  return html + `<h2>Pipe data source</h2>${sourceBlock(DB.pipe, {check:'two-source', std:DB.pipe.std, sources:Object.keys(DB.pipe.sources)})}<p class="src">Weight = 10.69 × (OD − wall) × wall. Volume is from the ID.</p>${confirmBox(DB.pipe.confirm)}`;
}
function fitRow(t) {
  const ks = rowsFor(t, S.size), r = t.rows[ks[0]], tk = takeoffText(t, r), first = t.dims.find(d => r[d.key] != null);
  const right = ks.length > 1 ? `${ks.length} sizes` : tk && tk[1] != null ? fmt(tk[1]) : r.N && r.BD ? `${r.N} × ${frac(r.BD)}` : t.drawing === 'fl-wn' && r.Y != null ? fmt(r.Y) : first ? fmt(r[first.key], first.unit) : '—';
  const small = ks.length > 1 ? t.std : tk && tk[1] != null ? `${t.std} · takeoff` : r.N && r.BD ? `${t.std} · studs` : t.drawing === 'fl-wn' && r.Y != null ? `${t.std} · face to weld` : first ? `${t.std} · ${first.label}` : t.std;
  return `<a class="row" href="#/fit/${t.fam}/${t.id}"><span>${esc(title(t))}<small>${esc(small)}</small></span><b>${esc(right)}</b></a>`;
}
function vFit(fam = 'threaded', id) {
  if (!FAM[fam]) fam = 'threaded';
  if (id) return vFitOne(fam, id);
  const mod = DB[fam], here = allTables.filter(t => t.fam === fam), cls = [...new Set(here.map(t => t.cls).filter(Boolean))];
  const pick = cls.includes(S['cls_' + fam]) ? S['cls_' + fam] : null, list = here.filter(t => !pick || t.cls === pick);
  const has = list.filter(t => rowsFor(t, S.size).length), none = list.filter(t => !rowsFor(t, S.size).length);
  return `<h1>Fittings for ${S.size}"</h1><div class="chips" role="group" aria-label="Type">${Object.entries(FAM).map(([k, n]) => `<button class="chip" data-go="#/fit/${k}" aria-pressed="${k === fam}">${n}</button>`).join('')}</div>
   ${cls.length > 1 ? `<div class="chips" role="group" aria-label="Class"><button class="chip" data-cls="" data-fam="${fam}" aria-pressed="${!pick}">All</button>${cls.map(c => `<button class="chip" data-cls="${c}" data-fam="${fam}" aria-pressed="${c === pick}">Class ${c}</button>`).join('')}</div>` : ''}
   ${unitSeg()}${has.map(fitRow).join('') || `<div class="warn">Nothing verified for ${S.size}" here yet.</div>`}
   ${none.length ? `<p class="muted small">Not listed in ${S.size}": ${none.map(t => esc(title(t))).join('; ')}</p>` : ''}
   ${fam === 'threaded' ? '<a class="row" href="#/threads"><span>NPT thread data<small>TPI, engagement</small></span><b>›</b></a>' : ''}
   ${mod.gaps.length ? `<h2>Left blank</h2>${mod.gaps.map(g => `<p class="small">${esc(g)}</p>`).join('')}` : ''}${confirmBox(mod.confirm)}`;
}
let subKey = '';
function vFitOne(fam, id) {
  const t = tableById(id); if (!t) return '<h1>Not found</h1>';
  const ks = rowsFor(t, S.size), k = ks.includes(subKey) ? subKey : ks[0], r = t.rows[k];
  let html = `<h1>${esc(title(t))}</h1><p class="muted">${esc(k ? k.replace('x', '" × ') : S.size)}" · ${esc(t.std)}</p>`;
  if (!r) html += `<div class="warn">No verified data for ${S.size}". Pick another size.</div>`;
  else {
    if (ks.length > 1) html += `<div class="chips">${ks.map(x => `<button class="chip" data-sub="${x}" aria-pressed="${x === k}">${x.replace('x', ' × ')}</button>`).join('')}</div>`;
    const tk = takeoffText({...t, fam}, r);
    html += `${unitSeg()}<div class="draw">${drawFitting(t.drawing, t.dims.map(d => isFine(fam, d.key) ? {...d, unit:'in-exact'} : d), r, (v, u) => u === 'in-exact' ? fmt(v, 'in', true) : fmt(v, u))}</div><table>
     ${tk ? `<tr class="key"><th><b>${tk[0]}</b><br><span class="small">${esc(tk[2])}</span></th>${vcell(tk[1])}</tr>` : ''}
     ${t.dims.map(d => `<tr><th><b>${d.key}</b> &nbsp;${esc(d.label)}</th>${vcell(r[d.key], d.unit, isFine(fam, d.key))}</tr>`).join('')}</table>`;
    if (t.note) html += `<p class="small">${esc(t.note)}</p>`;
  }
  return html + favBtns(`fit:${fam}/${id}`, title(t)) + sourceBlock(DB[fam], t) + confirmBox(DB[fam].confirm);
}
function vThreads() {
  const m = DB.threads, t = m.tables.find(x => x.id === 'npt');
  let h = `<h1>NPT threads</h1>${unitSeg()}`;
  if (!t) return h + `<div class="warn">${m.gaps.map(esc).join(' ')}</div>`;
  const r = t.rows[S.size];
  h += r ? `<table>${t.dims.map(d => `<tr><th>${esc(d.label)}</th>${vcell(r[d.key], d.unit, d.unit === 'in' && d.key !== 'EN')}</tr>`).join('')}</table>` : `<div class="warn">No verified NPT data for ${S.size}".</div>`;
  h += `<h2>All sizes</h2><div class="scroll"><table><tr><th>Size</th>${t.dims.map(d => `<th>${esc(d.label)}</th>`).join('')}</tr>${SIZES.filter(k => t.rows[k]).map(k => [k, t.rows[k]]).map(([k, v]) => `<tr><td><b>${k}"</b></td>${t.dims.map(d => `<td>${esc(fmt(v[d.key], d.unit, d.key !== 'EN'))}</td>`).join('')}</tr>`).join('')}</table></div>`;
  return h + (t.note ? `<p class="small">${esc(t.note)}</p>` : '') + favBtns('threads', 'NPT threads') + sourceBlock(m, t) + confirmBox(m.confirm);
}
const vCalcs = () => `<h1>Calculators</h1>${CALCS.map(c => `<a class="row" href="#/calc/${c.id}"><span>${c.name}<small>${c.hint}</small></span><b>›</b></a>`).join('')}
  <a class="row" href="#/r717"><span>R-717 pressure and temperature<small>Superheat and subcooling</small></span><b>›</b></a><a class="row" href="#/more/checks"><span>Calculator checks<small>Worked examples, run on this phone</small></span><b>›</b></a>`;

// calculator values are kept as typed text, parsed on use
const raw = id => (S.calc[id] ??= {});
function parsed(c) {
  const t = raw(c.id), s = {size:S.size, v:{...t}};
  let fs = c.fields(s); for (const f of fs) if (f.kind === 'opt' && !f.opts.includes(t[f.k])) { t[f.k] = f.opts[f.d ?? 0]; s.v[f.k] = t[f.k]; }
  fs = c.fields(s); const v = {};
  for (const f of fs) { const x = t[f.k] ?? f.d; v[f.k] = f.kind === 'opt' ? t[f.k] : x == null || x === '' ? null : f.kind === 'len' ? C.parseLen(String(x)) : +x; }
  return {fs, v, s};
}
function vCalc(id) {
  const c = calcById(id); if (!c) return vCalcs();
  const {fs, v, s} = parsed(c), t = raw(id); let r; try { r = c.run(v, s); } catch (e) { r = {error:'This calculation could not be done with those numbers.'}; console.error(e); }
  return `<h1>${c.name}${c.sized ? `, ${S.size}"` : ''}</h1>${SKETCH[c.drawing] ? `<div class="draw">${drawFitting(c.drawing, SKETCH[c.drawing].map(k => ({key:k, label:k, unit:/angle|degrees/i.test(k) ? 'deg' : 'in'})), r.raw || {}, (x, u) => u === 'in' && x != null ? len(x) : fmt(x, u))}</div>` : ''}
   ${fs.map(f => f.kind === 'opt' ? (f.opts.length > 6 ? `<div class="field"><span>${f.label}</span><button class="inp" data-opt="${f.k}">${esc(t[f.k])}<i>Change</i></button></div>` : `<div class="field"><span>${f.label}</span><div class="chips" role="group" aria-label="${f.label}">${f.opts.map(o => `<button class="chip" data-set="${f.k}" data-val="${esc(o)}" aria-pressed="${t[f.k] === o}">${esc(o)}</button>`).join('')}</div></div>`)
     : `<div class="field"><span>${f.label}</span><button class="inp ${(t[f.k] ?? f.d ?? '') === '' ? 'empty' : ''}" data-key="${f.k}">${(t[f.k] ?? f.d ?? '') === '' ? (f.ph || 'Tap to enter') : f.kind === 'len' ? esc(len(v[f.k])) : esc(t[f.k] ?? f.d)}<i>${f.kind === 'len' ? (v[f.k] != null ? esc(S.units === 'mm' ? dec(v[f.k]) : mm(v[f.k])) : '') : esc(f.unit || '')}</i></button></div>`).join('')}
   <div aria-live="polite" ${r.main || r.error ? 'data-res' : ''}>${r.error ? `<div class="warn">${esc(r.error)}</div>` : r.wait ? `<p class="muted">${esc(r.wait)}</p>` : r.groups ? supportBlock(r) : `<table><tr class="key"><th><b>${esc(r.main[0])}</b></th><td class="v" style="font-size:28px">${esc(r.main[1])}</td></tr>${r.rows.map(([a, b]) => `<tr><th>${esc(a)}</th><td class="v">${esc(b)}</td></tr>`).join('')}</table>${r.note ? `<p class="small">${esc(r.note)}</p>` : ''}`}</div>
   ${unitSeg()}<button class="btn" data-clear="${id}">Clear</button>${favBtns('calc:' + id, c.name)}
   ${id === 'expansion' ? sourceBlock(DB.expansion, DB.expansion.tables[0]) + confirmBox(DB.expansion.confirm) : id === 'support' ? confirmBox(DB.supports.confirm) : ''}${c.confirm ? confirmBox([c.confirm]) : ''}`;
}
function supportBlock({groups, wide}) { // each table keeps its own name, note and check, so a value is never read under the wrong document
  return (wide ? '<div class="warn">ASHRAE\u2019s ammonia guidance is tighter than the spans below: hangers no more than 8 to 10 ft apart, and one within 2 ft of any change in direction.</div>' : '') +
    groups.map(({t, r}, i) => `<h2>${esc(t.std)}</h2><table>${t.dims.map(d => `<tr${i === 0 && d.key === 'S' ? ' class="key"' : ''}><th><b>${esc(d.label)}</b></th>${d.unit === 'ft' ? `<td class="v">${r[d.key]} ft<small>${(r[d.key] * 0.3048).toFixed(1)} m</small></td>` : vcell(r[d.key], d.unit)}</tr>`).join('')}</table><p class="small">${esc(t.note)}</p>${sourceBlock(DB.supports, t)}`).join('');
}
function vR717() {
  const t = raw('r717'), T = DB.r717.sat, set = S.elev != null, a = atm(), num = k => t[k] == null || t[k] === '' ? null : +t[k];
  const kpa = S.press === 'kPa', pIn = k => { const v = num(k); return v == null ? null : kpa ? v / 6.894757 : v; };
  const inp = (k, l, u) => `<div class="field"><span>${l}</span><button class="inp ${num(k) == null ? 'empty' : ''}" data-key="${k}">${num(k) == null ? 'Tap to enter' : esc(t[k])}<i>${u}</i></button></div>`;
  const pu = kpa ? 'kPa gauge' : 'psig', out = (l, v, s = '') => `<table><tr class="key"><th><b>${l}</b></th><td class="v" style="font-size:28px">${v}${s ? `<small>${s}</small>` : ''}</td></tr></table>`;
  const bad = r => `<div class="warn">${esc(r.error)}</div>`, c = f => ((f - 32) / 1.8).toFixed(1) + ' °C';
  let A = '', B = '', D = '', E = '';
  if (num('t') != null) { const p = C.satPress(num('t'), T); A = p?.error ? bad(p) : out('Saturation pressure', press(p - a), `${p.toFixed(2)} psia`); }
  if (pIn('p') != null) { const x = C.satTemp(C.psigToPsia(pIn('p'), S.elev), T); B = x?.error ? bad(x) : out('Saturation temperature', x.toFixed(1) + ' °F', c(x)); }
  const heat = (fn, p, l, name) => { if (pIn(p) == null || num(l) == null) return ''; const r = fn({psig:pIn(p), lineF:num(l), elevFt:S.elev}, T); if (r.error) return bad(r); const v = r.superheat ?? r.subcooling;
    return out(name, v.toFixed(1) + ' °F', `saturation ${r.satF.toFixed(1)} °F`) + (r.warning ? `<div class="warn">${esc(r.warning)}</div>` : ''); };
  D = heat(C.superheat, 'sp', 'sl', 'Superheat'); E = heat(C.subcooling, 'lp', 'll', 'Subcooling');
  const steps = T.filter(r => r.tF % 5 === 0);
  if (!set) return `<h1>R-717 ammonia</h1><button class="btn main" data-act="elev">Set site elevation first</button><p>A gauge reads against the local air. Calgary is about 3,500 ft, Edmonton about 2,200 ft. At Calgary, a sea-level chart is about 2 °F out on the suction side.</p>${sourceBlock(DB.r717, {check:'computed'})}`;
  return `<h1>R-717 ammonia</h1><div class="seg" role="group" aria-label="Pressure units">${['psig','kPa'].map(u => `<button data-press="${u}" aria-pressed="${S.press === u}">${u === 'kPa' ? 'kPa gauge' : u}</button>`).join('')}</div>
   <button class="btn" data-act="elev">Site elevation: ${S.elev} ft (air ${a.toFixed(2)} psia)</button>
   <h2>Pressure from temperature</h2>${inp('t', 'Temperature', '°F')}${A}<h2>Temperature from pressure</h2>${inp('p', 'Gauge pressure', pu)}${B}
   <h2>Superheat</h2>${inp('sp', 'Suction pressure', pu)}${inp('sl', 'Suction line temperature', '°F')}${D}<h2>Subcooling</h2>${inp('lp', 'Liquid line pressure', pu)}${inp('ll', 'Liquid line temperature', '°F')}${E}
   <button class="btn" data-clear="r717">Clear all</button>${favBtns('r717', 'R-717 ammonia')}
   <h2>Saturation chart</h2><table><tr><th>°F</th><th>°C</th><th style="text-align:right">Gauge</th></tr>${steps.map(r => `<tr${r.tF % 20 === 0 ? ' class="key"' : ''}><td><b>${r.tF}</b></td><td>${((r.tF - 32) / 1.8).toFixed(1)}</td><td class="v" style="font-size:19px">${press(r.psia - a)}</td></tr>`).join('')}</table>
   ${sourceBlock(DB.r717, {check:'computed'})}${confirmBox([...DB.r717.confirm, 'The app assumes your gauge reads zero in open air at the elevation set above. A gauge zeroed at sea level reads differently.'])}`;
}
// ---- more
const mods = Object.values(DB);
function vMore(p) {
  if (p === 'favs') { const f = S.favs.map(k => [k, ...where(k)]).filter(x => x[1]);
    return `<h1>Favourites</h1>${f.map(([k, h, n]) => `<a class="row" data-size="${k.startsWith('pipe:') ? k.slice(5) : ''}" href="${h}"><span>${esc(n)}</span><b>›</b></a>`).join('') || '<p>Nothing saved yet. Tap ☆ Favourite on any page.</p>'}`; }
  if (p === 'notes') { const n = Object.entries(S.notes);
    return `<h1>Notes</h1><button class="btn main" data-note="job:${Date.now()}" data-name="New note">New note</button>${n.map(([k, v]) => { const w = where(k); return `<button class="row" data-note="${esc(k)}" data-name="${esc(w[1] || 'Note')}"><span>${esc(w[1] || 'Note')}<small style="white-space:pre-wrap">${esc(v)}</small></span></button>`; }).join('') || '<p>No notes yet.</p>'}`; }
  if (p === 'checks') { const rs = EXAMPLES.map(x => { try { const {pass, actual} = checkExample(x); return {...x, got:actual, ok:pass}; } catch (e) { return {...x, got:'failed: ' + e.message, ok:false}; } });
    const good = rs.filter(r => r.ok).length, sh = v => v === null ? 'no value (refused)' : typeof v === 'number' ? +v.toFixed(4) : typeof v === 'string' ? v : v?.error ? (v.error === true ? 'a refusal, not a number' : `refused: ${v.error}`) : v && typeof v === 'object' ? Object.entries(v).filter(([, y]) => y !== '').map(([k, y]) => `${k} ${typeof y === 'number' ? +y.toFixed(4) : y}`).join(', ') : String(v);
    return `<h1>Calculator checks</h1><p class="${good === rs.length ? 'good' : 'badt'}">${good} of ${rs.length} worked examples match, run just now on this phone.</p>${rs.map(r => `<div style="border-bottom:1px solid var(--line);padding:12px 0"><b>${esc(r.name)}</b> <span class="${r.ok ? 'good' : 'badt'}">${r.ok ? 'Match' : 'NO MATCH'}</span><div class="small">Given: ${esc(typeof r.inputs === 'string' ? r.inputs : JSON.stringify(r.inputs).replace(/["{}]/g, '').replace(/,/g, ', '))}<br>Expected ${esc(sh(r.expected))}, app gives ${esc(sh(r.got))}<br><span class="muted">${esc(r.basis)}</span></div></div>`).join('')}
     <h2>R-717 against published values</h2><div class="scroll"><table><tr><th>°F</th><th>Published</th><th>App</th></tr>${(DB.r717.checks || []).map(c => `<tr><td>${c.tF}</td><td>${c.published} ${esc(c.unit)}</td><td>${c.ours}</td></tr>`).join('')}</table></div>`; }
  if (p === 'sources') return `<h1>Sources and gaps</h1>${mods.map(m => `<h2>${esc(FAM[m.id] || {pipe:'Pipe', threads:'NPT threads', supports:'Support spacing', expansion:'Thermal expansion', r717:'R-717'}[m.id] || m.id)}</h2>
     ${Object.values(m.sources || {}).map(s => `<p class="src"><b>${esc(s.title)}</b>${s.publisher ? ', ' + esc(s.publisher) : ''}${s.edition ? ', ' + esc(s.edition) : ''}<br>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.url)}</a><br>` : ''}${esc(s.how || '')}</p>`).join('')}
     ${m.gaps?.length ? `<p><b>Left blank or not certain</b></p>${m.gaps.map(g => `<p class="small">${esc(g)}</p>`).join('')}` : ''}${confirmBox(m.confirm)}`).join('')}`;
  if (p === 'settings') return `<h1>Settings</h1><h2>Lengths</h2>${unitSeg()}<h2>Pressure</h2><div class="seg">${['psig','kPa'].map(u => `<button data-press="${u}" aria-pressed="${S.press === u}">${u}</button>`).join('')}</div><h2>Screen</h2><div class="seg">${[['auto','Auto'],['light','Light'],['dark','Dark']].map(([k, n]) => `<button data-theme-set="${k}" aria-pressed="${S.theme === k}">${n}</button>`).join('')}</div><h2>Site elevation</h2><button class="btn" data-act="elev">${S.elev == null ? 'Not set' : S.elev + ' ft'}</button><p class="small muted">Used for ammonia gauge readings. Calgary is about 3,500 ft, Edmonton about 2,200 ft.</p>`;
  if (p === 'backup') return `<h1>Backup and restore</h1><p>A backup holds your favourites, notes, settings and typed-in calculator values.</p><button class="btn main" data-act="backup">Save a backup file</button><button class="btn" data-act="restore">Restore from a file</button><input type="file" id="file" accept="application/json,.json" hidden><p class="small muted">Restoring replaces what is in the app now. Deleting the app from your home screen deletes your notes, so back up first.</p>`;
  return `<h1>More</h1><div id="off" class="confirm">Checking offline storage…</div>${[['favs','Favourites'],['notes','Notes'],['checks','Calculator checks'],['sources','Sources and gaps'],['backup','Backup and restore'],['settings','Settings']].map(([k, n]) => `<a class="row" href="#/more/${k}"><span>${n}</span><b>›</b></a>`).join('')}<p class="src">Frostline 1.0, stage 1. A field reference only. The governing codes, job spec and manufacturer data come first.</p>`;
}
function where(k) { // key -> [hash, name]
  const [a, b] = [k.slice(0, k.indexOf(':')), k.slice(k.indexOf(':') + 1)];
  if (a === 'pipe') return ['#/pipe', `${b}" pipe`]; if (a === 'calc') return ['#/calc/' + b, calcById(b)?.name];
  if (a === 'fit') { const t = tableById(b.split('/')[1]); return t ? ['#/fit/' + b, title(t)] : []; }
  if (k === 'r717') return ['#/r717', 'R-717 ammonia']; if (k === 'threads') return ['#/threads', 'NPT threads']; return [];
}
function search() {
  const items = [...SIZES.map(s => [`${s}" pipe`, '#/pipe', `${s} dn${DN[s]} pipe schedule od id wall`, s]), ...allTables.map(t => [title(t), `#/fit/${t.fam}/${t.id}`, `${t.std} ${FAM[t.fam]} fitting elbow ell takeoff`]),
    ...CALCS.map(c => [c.name, '#/calc/' + c.id, c.hint]), ['R-717 ammonia', '#/r717', 'nh3 pressure temperature superheat subcooling pt chart'], ['NPT threads', '#/threads', 'tpi engagement taper'],
    ['Sources and gaps', '#/more/sources', 'confirm blank'], ['Backup and restore', '#/more/backup', 'export'], ['Settings', '#/more/settings', 'dark mode units elevation'],
    ...Object.entries(S.notes).map(([k, v]) => ['Note: ' + v.slice(0, 40), where(k)[0] || '#/more/notes', v])];
  sheet(`<label class="field"><span>Search</span><input class="text" type="search" autocomplete="off" autocapitalize="off" placeholder="elbow, 2 inch, superheat"></label><div id="res"></div><button class="btn" data-x>Close</button>`, el => {
    const list = q => { const w = q.toLowerCase().replace(/["”]/g, '').replace(/\binch\b/g, '').split(/\s+/).filter(Boolean);
      const hit = w.length ? items.filter(i => { const hay = (i[0] + ' ' + i[2]).toLowerCase().replace(/"/g, ''); const words = hay.split(/[\s,]+/); return w.every(x => /^\d/.test(x) ? words.includes(x) : hay.includes(x)); }).slice(0, 25) : [];
      $('#res', el).innerHTML = hit.map(i => `<a class="row" href="${i[1]}" data-size="${i[3] || ''}"><span>${esc(i[0])}</span><b>›</b></a>`).join('') || (w.length ? '<p>Nothing found. Try a shorter word.</p>' : ''); };
    const inp = $('input', el); inp.oninput = () => list(inp.value); inp.focus();
    el.addEventListener('click', e => { const a = e.target.closest('a'); if (a) { setSize(a.dataset.size); closeSheet(); } else if (e.target.closest('[data-x]')) closeSheet(); });
  });
}
// ---- frame
function setSize(s) { if (s && SIZES.includes(s)) { S.size = s; if (!pipeOf(s).walls.some(w => w.sch.includes(S.sch))) S.sch = wallOf(s, S.sch).sch[0]; save(); } }
function theme() { const d = S.theme === 'dark' || S.theme === 'auto' && matchMedia('(prefers-color-scheme:dark)').matches; document.documentElement.dataset.theme = d ? 'dark' : 'light'; $('meta[name=theme-color]').content = d ? '#0e1216' : '#ffffff'; }
let lastPath = null;
function render() {
  theme(); const path = location.hash || '#/pipe', [, a, b, c] = path.split('/'), i = SIZES.indexOf(S.size);
  $('#bar').innerHTML = `<button data-act="prev" aria-label="Smaller pipe" ${i === 0 ? 'disabled style="opacity:.35"' : ''}>${icon('left')}</button><button class="size" data-act="size" aria-label="Pipe size ${S.size} inch. Change">${S.size}"<small>DN ${DN[S.size]} · tap to change</small></button><button data-act="next" aria-label="Larger pipe" ${i === SIZES.length - 1 ? 'disabled style="opacity:.35"' : ''}>${icon('right')}</button><button data-act="search" aria-label="Search">${icon('search')}</button>`;
  const tab = a === 'threads' ? 'fit' : a;
  $('#tabs').innerHTML = [['pipe','Pipe'],['fit','Fittings'],['calc','Calc'],['r717','R-717'],['more','More']].map(([k, n]) => `<a href="#/${k}" ${tab === k ? 'aria-current="page"' : ''}>${icon(k)}${n}</a>`).join('');
  $('#view').innerHTML = a === 'fit' ? vFit(b, c) : a === 'threads' ? vThreads() : a === 'calc' ? (b ? vCalc(b) : vCalcs()) : a === 'r717' ? vR717() : a === 'more' ? vMore(b) : vPipe();
  if (lastPath !== path) { scrollTo(0, 0); lastPath = path; }
  if (a === 'more' && !b) offlineStatus();
}
addEventListener('hashchange', render);
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', theme);
document.addEventListener('click', e => {
  if (e.target.closest('#sheet')) return;
  const b = e.target.closest('button,a[data-size]'); if (!b) return; const d = b.dataset, path = location.hash.split('/');
  if (b.tagName === 'A') { setSize(d.size); return; }
  const done = () => { save(); render(); };
  if (d.act === 'size') return pickSize(S.size, s => { setSize(s); render(); });
  if (d.act === 'prev' || d.act === 'next') { setSize(SIZES[SIZES.indexOf(S.size) + (d.act === 'next' ? 1 : -1)]); return render(); }
  if (d.act === 'search') return search();
  if (d.act === 'cmp-on') { S.cmp = {size:S.size, sch:(pipeOf(S.size).walls.find(w => w.sch.includes('80')) || pipeOf(S.size).walls.at(-1)).sch[0]}; done(); return scrollTo(0, 0); }
  if (d.act === 'cmp-off') { S.cmp = null; return done(); }
  if (d.act === 'cmp-size') return pickSize(S.cmp.size, s => { S.cmp = {size:s, sch:wallOf(s, S.cmp.sch).sch[0]}; done(); }, 'Second pipe size');
  if (d.act === 'elev') return keypad({label:'Site elevation', kind:'num', value:S.elev == null ? '' : String(S.elev), unit:'feet above sea level'}, v => { if (v === '') return; const n = +v; if (n < -1000 || n > 15000) return toast('Enter an elevation between -1000 and 15000 ft.'); S.elev = n; done(); });
  if (d.act === 'backup') return backup();
  if (d.act === 'restore') { const f = $('#file'); f.onchange = async () => { if (!f.files[0]) return; const er = restore(await f.files[0].text()); toast(er || 'Backup restored.'); render(); }; return f.click(); }
  if (d.act === 'reload') { navigator.serviceWorker.getRegistration().then(r => r?.waiting?.postMessage('update')); return; }
  if (d.units) { S.units = d.units; return done(); } if (d.press) { S.press = d.press; if (S.calc.r717) for (const k of ['p','sp','lp']) delete S.calc.r717[k]; return done(); }
  if (d.themeSet) { S.theme = d.themeSet; return done(); }
  if (d.sch) { S.sch = d.sch; return done(); } if (d.cmpsch) { S.cmp.sch = d.cmpsch; return done(); }
  if (d.go) return go(d.go); if (d.fam) { S['cls_' + d.fam] = d.cls; return done(); } if (d.sub) { subKey = d.sub; return render(); }
  if (d.fav) { S.favs = S.favs.includes(d.fav) ? S.favs.filter(x => x !== d.fav) : [...S.favs, d.fav]; return done(); }
  if (d.note) return note(d.note, d.name);
  if (d.clear) { S.calc[d.clear] = {}; return done(); }
  const id = path[1] === 'r717' ? 'r717' : path[2];
  if (d.set) { raw(id)[d.set] = d.val; return done(); }
  if (d.opt) { const f = parsed(calcById(id)).fs.find(x => x.k === d.opt); return sheet(`<h1>${esc(f.label)}</h1>${f.opts.map(o => `<button class="row" data-o="${esc(o)}"><span>${esc(o)}</span></button>`).join('')}`, el => el.onclick = ev => { const o = ev.target.closest('[data-o]'); if (o) { raw(id)[f.k] = o.dataset.o; closeSheet(); done(); } }); }
  if (d.key) { const f = id === 'r717' ? {label:b.previousElementSibling.textContent, kind:'num', unit:$('i', b).textContent} : parsed(calcById(id)).fs.find(x => x.k === d.key);
    return keypad({label:f.label, kind:f.kind, unit:f.unit, value:raw(id)[d.key] ?? f.d ?? ''}, v => { raw(id)[d.key] = v; done(); $('#view [data-res]')?.scrollIntoView({block:'nearest'}); }); }
});
function note(key, name) {
  sheet(`<h1>${esc(name)}</h1><label class="field"><span>Note</span><textarea>${esc(S.notes[key] || '')}</textarea></label><div class="pair"><button class="btn" data-x>Cancel</button><button class="btn main" data-ok>Save note</button></div>${S.notes[key] ? '<button class="btn" data-del>Delete note</button>' : ''}`, el => {
    $('textarea', el).focus(); el.onclick = e => { const b = e.target.closest('button'); if (!b) return; const v = $('textarea', el).value.trim();
      if ('ok' in b.dataset) { if (v) S.notes[key] = v; else delete S.notes[key]; save(); } else if ('del' in b.dataset) { delete S.notes[key]; save(); } closeSheet(); render(); }; });
}
async function backup() {
  const f = new File([backupJson()], `frostline-backup-${new Date().toISOString().slice(0, 10)}.json`, {type:'application/json'});
  if (navigator.canShare?.({files:[f]})) { try { await navigator.share({files:[f]}); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
function offlineStatus() {
  const el = () => $('#off'), sw = navigator.serviceWorker;
  if (!sw) { el().innerHTML = '<b>Not saved for offline.</b><p>Open this from a web address starting with https in Safari.</p>'; return; }
  sw.onmessage = e => { if (e.data?.type !== 'status' || !el()) return; const {have, need, version} = e.data;
    el().innerHTML = have === need ? `<span class="good">Ready for airplane mode</span><p>All ${need} files are on this phone. Version ${esc(version)}.</p>` : `<b>Not fully saved yet</b><p>${have} of ${need} files. Stay online and reopen the app.</p>`; };
  sw.ready.then(r => r.active.postMessage('status'));
  sw.getRegistration().then(r => { if (r?.waiting) toastUpdate(); });
}
function toastUpdate() { if ($('#upd')) return; $('#view').insertAdjacentHTML('afterbegin', '<div id="upd" class="confirm"><b>A new version is ready</b><button class="btn main" data-act="reload">Update now</button></div>'); }
render();
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) location.reload(); });
  navigator.serviceWorker.register('sw.js').then(r => { r.addEventListener('updatefound', () => r.installing?.addEventListener('statechange', function () { if (this.state === 'installed' && navigator.serviceWorker.controller) toastUpdate(); })); }).catch(e => console.warn('offline store not available', e));
}
