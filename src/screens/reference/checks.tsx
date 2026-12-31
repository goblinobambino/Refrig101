import {useMemo} from 'react';
import {Callout, Page, Section} from '../../ui/kit';
import {EXAMPLES, calc, checkExample, isRefusal} from '../../domain/engine';
import {R717} from '../../data/tables';
import {TrackView} from '../shared';

const NAMES: Record<string, string> = {set: 'set', run: 'run', travel: 'travel', angle: 'angle', rise: 'rise', roll: 'roll', trueOffset: 'true offset', rollAngle: 'roll angle', rollFromVertical: 'roll from vertical', radius: 'radius', od: 'OD', takeoff: 'takeoff', back: 'outside', centre: 'centre', throat: 'inside', centreToEnd: 'centre to end', engagement: 'make-up', centreToBottom: 'centre to socket bottom', gap: 'gap', rootGap: 'root gap', centreToCentre: 'centre to centre', takeoffA: 'takeoff A', takeoffB: 'takeoff B', extra: 'extra', cut: 'cut', deductions: 'taken off', drop: 'drop', inPerFt: 'in per ft', percent: 'percent', degrees: 'degrees', ratio: '1 in', length: 'length', lengthFt: 'length, ft', inPer100ftFrom: 'table value at start', inPer100ftTo: 'table value at end', change: 'change', direction: 'direction', psig: 'psig', elevFt: 'elevation, ft', lineF: 'line, °F', satF: 'saturation, °F', psia: 'psia', superheat: 'superheat', subcooling: 'subcooling', wall: 'wall', id: 'ID', areaIn2: 'area, in²', ft3PerFt: 'ft³/ft', galPerFt: 'US gal/ft', litrePerM: 'L/m'};
const show = (v: unknown): string => v == null ? 'no value' : typeof v === 'number' ? String(+v.toFixed(4)) : typeof v === 'string' ? v : typeof v === 'object' ? 'error' in v ? v.error === true ? 'a refusal, not a number' : `refused: ${v.error}` : Object.entries(v).filter(([, x]) => x !== '').map(([k, x]) => `${NAMES[k] ?? k} ${x == null ? 'blank' : show(x)}`).join(', ') : String(v);
/** Published ammonia values against the table in this app, worked out now rather than copied from a file. */
function ammonia() {
  return R717.checks.map(c => { const p = calc.satPress(c.tF, R717.sat), abs = isRefusal(p) ? null : p;
    const ours = abs == null ? null : c.unit === 'psia' ? abs : c.unit === 'psig' ? abs - calc.atmPsia(0) : c.unit === 'kPa abs' ? calc.psiToKpa(abs) : c.unit === 'MPa abs' ? calc.psiToKpa(abs) / 1000 : null;
    return {...c, ours, off: ours == null ? null : (ours / c.published - 1) * 100}; });
}
export function ChecksPage() {
  const rows = useMemo(() => EXAMPLES.map(e => ({e, ...checkExample(e)})), []), nh3 = useMemo(ammonia, []), good = rows.filter(r => r.pass).length, worst = nh3.reduce((m, r) => Math.max(m, Math.abs(r.off ?? Infinity)), 0);
  const digits = (n: number, like: number) => n.toFixed(Math.min(5, (String(like).split('.')[1] ?? '').length + 1));
  return <Page title="Calculator checks" up="#/calc">
    <TrackView refId="entry:checks" />
    <Callout kind={good === rows.length ? 'info' : 'warn'} title={`${good} of ${rows.length} worked examples match`}><p>{good === rows.length ? 'Run just now on this phone.' : 'At least one calculator is giving a wrong answer on this phone. Do not use the calculators until this is fixed.'} This tests the sums only. It does not verify the fitting and pipe tables.</p></Callout>
    {rows.map(({e, pass, actual}, i) => <div className="block" key={i}><h3>{e.name}</h3><p><b>{pass ? 'Match' : 'NO MATCH'}</b></p><p className="small">Given: {show(e.inputs)}<br />Expected: {show(e.expected)}<br />App gives: {show(actual)}</p><p className="small muted">{e.basis}</p></div>)}
    <Section title="Ammonia table against published values"><p className="small">Largest difference: {Number.isFinite(worst) ? `${worst.toFixed(2)} %` : 'not worked out'}. Published gauge values are taken at sea level.</p>
      <div className="scroll" tabIndex={0} role="region" aria-label="Ammonia comparison"><table className="grid"><thead><tr><th scope="col">°F</th><th scope="col">Published</th><th scope="col">App</th><th scope="col">Off by</th></tr></thead><tbody>{nh3.map((c, i) => <tr key={i}><td>{c.tF}</td><td>{c.published} {c.unit}</td><td>{c.ours == null ? '—' : digits(c.ours, c.published)}</td><td>{c.off == null ? '—' : `${c.off.toFixed(2)} %`}</td></tr>)}</tbody></table></div>
      {R717.gaps.map(g => <p key={g} className="small muted">{g}</p>)}</Section>
  </Page>;
}
