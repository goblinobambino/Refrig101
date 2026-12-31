// Calculator screens: field lists plus a compute step. All maths lives in calc.js.
import * as C from './calc.js';
import {DB} from '../data/index.js';
import {S, fmt, len, press, atm, frac, dec} from './ui.js';

const L = (k, label, ph = '') => ({k, label, kind:'len', ph});
const N = (k, label, unit, d) => ({k, label, kind:'num', unit, d});
const O = (k, label, opts, d) => ({k, label, kind:'opt', opts, d});
const tbl = (d, id) => DB[d].tables.find(t => t.id === id);
const row = (d, id, size) => tbl(d, id)?.rows[size] || {};
export const engagement = size => row('threads', 'npt', size).EN ?? null;
const other = s => s.v.ang === 'Other' ? [N('oa', 'Your angle', '°')] : [];
export const SKETCH = {'offset-simple':['set','run','travel','angle'], 'offset-rolling':['rise','roll','trueOffset','travel','angle'], 'elbow-odd':['angle','radius','takeoff','back','centre','throat'], slope:['run','drop','degrees']};
const deg = v => fmt(v, 'deg'), r2 = v => v.toFixed(2);
const inPer = v => `${frac(v)} (${dec(v)})`;

/** Fittings that can sit on the end of a cut piece, with centre-to-face takeoff for the joint type. */
export function ends(joint, size, gap = null) {
  const out = [], push = (t, k) => { const v = t.rows[size]?.[k]; if (v == null) return;
    const name = `${t.name}${t.cls ? ` · Cl ${t.cls}` : ''}`;
    if (joint === 'thd') { const e = engagement(size); if (e != null) out.push({name, take:C.takeoffThreaded({centreToEnd:v, engagement:e}), from:`${frac(v)} − ${frac(e)} thread`}); }
    else if (joint === 'sw') out.push({name, take:C.takeoffSocket({centreToBottom:v, gap:gap ?? 0}), from:`${frac(v)} + gap`});
    else out.push({name, take:v, from:'centre to weld face'}); };
  const src = {thd:DB.threaded, sw:DB.socketweld, bw:DB.buttweld}[joint];
  for (const t of src.tables) {
    if (!/90|45|tee/.test(t.drawing) || /redtee/.test(t.drawing)) continue;
    push(t, 'A' in (t.rows[size] || {}) ? 'A' : 'C' in (t.rows[size] || {}) ? 'C' : 'B');
    if (t.drawing === 'bw-tee') { const m = t.rows[size]?.M; if (m != null) out.push({name:'Tee, outlet side', take:m, from:'centre to weld face'}); }
  }
  if (joint === 'bw') for (const t of DB.flanges.tables) if (t.drawing === 'fl-wn') { const y = t.rows[size]?.Y; if (y != null) out.push({name:`Weld neck flange · Cl ${t.cls}`, take:y, from:'flange face to weld face'}); }
  return out;
}

const cut = joint => ({
  fields: s => {
    const names = ends(joint, s.size).map(e => e.name), opts = ['None (plain end)', ...names, 'Type my own'];
    return [L('cc', 'Centre to centre'), O('a', 'Fitting at end A', opts, 0), ...(s.v.a === 'Type my own' ? [L('ta', 'Takeoff A')] : []),
      O('b', 'Fitting at end B', opts, 0), ...(s.v.b === 'Type my own' ? [L('tb', 'Takeoff B')] : []),
      ...(joint === 'thd' ? [] : [joint === 'sw' ? {...L('gap', 'Gap at bottom of each socket', 'per WPS'), d:DB.socketweld.gap ? '1/16' : undefined} : L('gap', 'Root gap at each weld', 'per WPS')])];
  },
  run: (v, s) => {
    const list = ends(joint, s.size, v.gap ?? 0);
    const end = (pick, own) => pick === 'None (plain end)' || !pick ? {take:0, plain:true} : pick === 'Type my own' ? (own == null ? null : {take:own}) : list.find(e => e.name === pick);
    const A = end(v.a, v.ta), B = end(v.b, v.tb);
    if (v.cc == null) return {wait:'Enter the centre to centre length.'};
    if (!A || !B) return {wait:'Enter the takeoff for each end.'};
    const joints = [A, B].filter(e => !e.plain).length;
    if (joint !== 'thd' && joints && v.gap == null) return {wait:'Enter the gap. Use 0 if there is none.'};
    const extra = joint === 'bw' ? v.gap * joints || 0 : 0;
    const r = C.cutLength({centreToCentre:v.cc, takeoffA:A.take, takeoffB:B.take, extra:-extra});
    if (r.error) return r;
    return {main:['Cut length', len(r.cut)], rows:[['Exact', `${dec(r.cut)}`], ['Takeoff A', inPer(A.take)], ['Takeoff B', inPer(B.take)], ...(joint === 'bw' && joints ? [[`Root gaps (${joints})`, inPer(extra)]] : [])],
      note: joint === 'thd' ? 'Takeoff is centre-to-end less thread make-up. Make-up changes with how hard you pull it and how deep the die was set, so check one joint on your own threads.' : joint === 'sw' ? 'The gap starts at 1/16" and is taken once per socket. Change it if your WPS says otherwise.' : 'The root gap is taken once per weld. Use your WPS.'};
  }
});

export const CALCS = [
  {id:'offset', name:'Simple offset', hint:'Set, run, travel', drawing:'offset-simple',
    fields:s => [O('ang', 'Fitting angle', ['45°','60°','22.5°','30°','90°','Other'], 0), ...other(s), L('set', 'Set (offset)'), L('run', 'Run, if known'), L('travel', 'Travel, if known')],
    run: v => { const a = v.ang === 'Other' ? v.oa : parseFloat(v.ang); const known = [v.set, v.run, v.travel].filter(x => x != null).length;
      if (!known) return {wait:'Enter the set, run or travel.'}; if (a == null && known < 2) return {wait:'Enter the angle, or two lengths.'};
      if (known === 3) return {error:'Enter only two of set, run and travel. Clear one and the app works it out.'};
      const q = known >= 2 ? {set:v.set ?? undefined, run:v.run ?? undefined, travel:v.travel ?? undefined} : {set:v.set ?? undefined, run:v.run ?? undefined, travel:v.travel ?? undefined, angle:a};
      const r = C.simpleOffset(q); if (r.error) return r;
      return {raw:r, main:['Travel, centre to centre', len(r.travel)], rows:[['Set', len(r.set)], ['Run', len(r.run)], ['Angle', deg(r.angle)]], note:known >= 2 ? 'Two lengths entered, so the angle is worked out from them.' : ''}; }},
  {id:'rolling', name:'Rolling offset', hint:'Rise, roll, travel', drawing:'offset-rolling',
    fields:s => [L('rise', 'Rise (up or down)'), L('roll', 'Roll (side to side)'), O('ang', 'Fitting angle', ['45°','60°','22.5°','30°','Other'], 0), ...other(s)],
    run: v => { const a = v.ang === 'Other' ? v.oa : parseFloat(v.ang); if (v.rise == null || v.roll == null || a == null) return {wait:'Enter the rise, roll and angle.'};
      const r = C.rollingOffset({rise:v.rise, roll:v.roll, angle:a}); if (r.error) return r;
      return {raw:{...r, rise:v.rise, roll:v.roll}, main:['Travel, centre to centre', len(r.travel)], rows:[['True offset', len(r.trueOffset)], ['Run (advance)', len(r.run)], ['Roll angle from level', deg(r.rollAngle)]]}; }},
  {id:'odd', name:'Odd-angle elbow', hint:'Cut any angle from a 90', drawing:'elbow-odd', sized:true,
    fields:s => [N('ang', 'Angle you need', '°'), O('rad', 'Cut from', ['Long radius 90','Short radius 90','Type the radius'], 0), ...(s.v.rad === 'Type the radius' ? [L('own', 'Radius')] : [])],
    run: (v, s) => { if (v.ang == null) return {wait:'Enter the angle.'};
      const t = v.rad === 'Short radius 90' ? 'bw-90sr' : 'bw-90lr', R = v.rad === 'Type the radius' ? v.own : DB.buttweld.tables.find(x => x.drawing === t)?.rows[s.size]?.A;
      const od = DB.pipe.sizes.find(x => x.nps === s.size).od;
      if (R == null) return {wait:v.rad === 'Type the radius' ? 'Enter the radius.' : 'The elbow radius for this size is not verified yet. Pick “Type the radius” and measure it.'};
      const r = C.oddElbow({angle:v.ang, radius:R, od}); if (r.error) return r;
      return {raw:{...r, angle:v.ang, radius:R, od}, main:['Takeoff', len(r.takeoff)], rows:[['Mark on outside (heel)', inPer(r.back)], ['Mark on centreline', inPer(r.centre)], ['Mark on inside (throat)', inPer(r.throat)], ['Radius used', inPer(R)], ['Pipe OD used', dec(od)]], note:'Measure the marks from the good face of the 90. No allowance is made for kerf or grinding.'}; }},
  {id:'cut-thd', name:'Cut length, threaded', hint:'Takeoff less thread make-up', drawing:'thd-90', sized:true, ...cut('thd')},
  {id:'cut-sw', name:'Cut length, socket weld', hint:'With bottom gap', drawing:'sw-90', sized:true, ...cut('sw')},
  {id:'cut-bw', name:'Cut length, butt weld', hint:'With root gap', drawing:'bw-90lr', sized:true, ...cut('bw')},
  {id:'slope', name:'Slope', hint:'Per foot, percent, degrees', drawing:'slope',
    fields:s => [L('run', 'Length of run'), O('by', 'I know the', ['Inches per foot','Percent','Degrees','Total drop'], 0), s.v.by === 'Percent' ? N('num', 'Percent', '%') : s.v.by === 'Degrees' ? N('deg', 'Degrees', '°') : s.v.by === 'Total drop' ? L('tot', 'Total drop') : L('ipf', 'Inches per foot')],
    run: v => { if (v.run == null) return {wait:'Enter the run.'}; const by = v.by, x = {'Inches per foot':v.ipf, 'Total drop':v.tot, Percent:v.num, Degrees:v.deg}[by]; if (x == null) return {wait:`Enter the ${by.toLowerCase()}.`};
      const r = C.slope({run:v.run, [{'Inches per foot':'inPerFt', Percent:'percent', Degrees:'degrees', 'Total drop':'drop'}[by]]:x}); if (r.error) return r;
      return {raw:{run:r.run, drop:r.drop, degrees:r.degrees, inPerFt:r.inPerFt}, main:['Drop over the run', len(r.drop)], rows:[['Per foot', inPer(r.inPerFt)], ['Percent', r2(r.percent) + ' %'], ['Degrees', deg(r.degrees)]]}; },
    confirm:'Slope direction and amount for suction, oil and relief lines come from the job spec and drawings, not this app.'},
  {id:'expansion', name:'Thermal expansion', hint:'Carbon steel growth and shrink',
    fields:() => [L('run', 'Length of run'), N('t1', 'Installed at', '°F', '70'), N('t2', 'Operating at', '°F', '-40')],
    run: v => { if (v.run == null || v.t1 == null || v.t2 == null) return {wait:'Enter the run and both temperatures.'};
      const t = tbl('expansion', 'cs'); if (!t) return {wait:'The expansion table is not verified yet, so this is switched off.'};
      const at = x => { const k = Object.keys(t.rows).map(Number).sort((a, b) => a - b), hi = k.find(q => q >= x), lo = [...k].reverse().find(q => q <= x); if (hi == null || lo == null || t.rows[hi].E == null || t.rows[lo].E == null) return null; return hi === lo ? t.rows[hi].E : t.rows[lo].E + (t.rows[hi].E - t.rows[lo].E) * (x - lo) / (hi - lo); };
      const a = at(v.t1), b = at(v.t2); if (a == null || b == null) return {error:`The published table covers ${Math.min(...Object.keys(t.rows).map(Number))} to ${Math.max(...Object.keys(t.rows).map(Number))} °F.`};
      const r = C.expansion({lengthFt:v.run / 12, inPer100ftFrom:a, inPer100ftTo:b}); if (r.error) return r; const m = typeof r === 'number' ? r : r.change;
      return {main:[m < 0 ? 'Pipe gets shorter by' : 'Pipe gets longer by', len(Math.abs(m))], rows:[['Exact', dec(Math.abs(m))]], note:'Free movement only. This does not check stress, loops or anchor loads.'}; },
    confirm:'Flexibility and anchors must be checked to ASME B31.5 by the designer.'},
  {id:'support', name:'Support spacing', hint:'Maximum span and rod size', sized:true, fields:() => [],
    run: (v, s) => { const g = DB.supports.tables.filter(t => t.rows[s.size]?.S != null).map(t => ({t, r:t.rows[s.size]}));
      return g.length ? {groups:g, wide:g[0].r.S > 10} : {wait:'No support spacing for this size has been verified, so nothing is shown.'}; },
    confirm:'Confirm against ASME B31.5, CSA B52 and the job spec. Insulation, valves, frost and ice load all shorten the span.'},
];
export const calcById = id => CALCS.find(c => c.id === id);
