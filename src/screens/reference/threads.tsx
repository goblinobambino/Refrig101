import {Callout, Confirm, Empty, Figures, Page, Section} from '../../ui/kit';
import {useSettings} from '../../ui/settings';
import {SETS, SIZES} from '../../data/tables';
import {MAKEUP, used} from '../../domain/calculators';
import {SaveBar, TrackView} from '../shared';
import {Checked, Gaps, SizeBar, UnitSeg, fig, short, useSize} from './parts';

const HEAD: Record<string, string> = {TPI: 'TPI', EN: 'Make-up', L1: 'L1', L3: 'L3', L2: 'L2'};
export function ThreadsPage() {
  const {size, pick} = useSize(), data = SETS.threads, t = data.tables.find(x => x.id === 'npt')!, row = t.rows[size], ref = `entry:threads@${size}`;
  useSettings();
  return <Page title="NPT threads" sub={t.std} up="#/fittings/threaded">
    <TrackView refId={ref} />
    <SizeBar size={size} pick={pick} /><UnitSeg />
    {row ? <Figures rows={t.dims.map(d => fig(d.label, row[d.key], d.unit, {exact: d.unit === 'in' && d.key !== 'EN', key_: d.key === 'EN'}))} /> : <Empty>No NPT figures are listed for {size}".</Empty>}
    <Callout kind="confirm" title="Make-up is an average"><p>{MAKEUP}</p></Callout>
    <SaveBar refId={ref} title={`NPT threads, ${size}"`} />
    <Section title="All sizes"><div className="scroll" tabIndex={0} role="region" aria-label="NPT threads, all sizes"><table className="grid"><thead><tr><th scope="col">Size</th>{t.dims.map(d => <th key={d.key} scope="col" title={d.label}>{HEAD[d.key] ?? d.key}</th>)}</tr></thead>
      <tbody>{SIZES.filter(k => t.rows[k]).map(k => <tr key={k}><td><b>{k}"</b></td>{t.dims.map(d => <td key={d.key}>{d.unit === 'tpi' ? t.rows[k][d.key] ?? '—' : short(t.rows[k][d.key], d.unit, true)}</td>)}</tr>)}</tbody></table></div>
      <p className="small muted">Make-up is L1 (hand tight) plus L3 (wrench). L2 is the effective thread length.</p></Section>
    <Checked uses={[used('threads', t)]} /><Confirm items={data.confirm} /><Gaps items={data.gaps} />
  </Page>;
}
