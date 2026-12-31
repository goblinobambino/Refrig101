import type {ReactNode} from 'react';
import {Btn, Chips, Confirm, Page, Row, Section, Svg, useSizePicker} from '../../ui/kit';
import {fmt} from '../../ui/format';
import {set, useSettings} from '../../ui/settings';
import {calc, draw} from '../../domain/engine';
import {FAMILIES, FITTINGS, PIPE, SETS, pipeOf, rowsFor, schName, wallOf, type PipeSize, type Wall} from '../../data/tables';
import {SaveBar, TrackView, Verify} from '../shared';
import {FittingRow, Gaps, SizeBar, UnitSeg, Figs, fig, short, useSize, useStatuses} from './parts';

const KG_M = 1.488164; // 1 lb/ft in kg/m
const exact = (v: number, u: string) => fmt(v, u, true);
const scheduleChips = (p: PipeSize) => p.walls.map(w => [w.sch[0], w.sch.join(' / ')] as [string, string]);
const facts = (p: PipeSize, w: Wall) => ({od: p.od, wall: w.t, id: p.od - 2 * w.t, lb: calc.pipeWeight({od: p.od, wall: w.t}), vol: calc.pipeVolume({od: p.od, wall: w.t})});

export function PipePage() {
  const {size, pick} = useSize(), s = useSettings(), openSizes = useSizePicker(), status = useStatuses(), metric = s.units === 'mm';
  const p = pipeOf(size), w = wallOf(size, s.sch), f = facts(p, w), name = `${size}" ${schName(w)}`, ref = `entry:pipe@${size}`;
  const cp = s.cmp && pipeOf(s.cmp.size), cw = s.cmp && cp ? wallOf(s.cmp.size, s.cmp.sch) : null, thread = SETS.threads.tables.find(t => t.id === 'npt')?.rows[size];
  const weight = (lb: number) => [`${lb.toFixed(2)} lb/ft`, `${(lb * KG_M).toFixed(2)} kg/m`], volume = (v: typeof f.vol) => [`${v.galPerFt.toFixed(4)} US gal/ft`, `${v.litrePerM.toFixed(3)} L/m`], order = (a: string[]) => metric ? [a[1], a[0]] : a;
  const startCompare = () => { const other = p.walls.find(x => x.sch.includes('80') && x !== w) ?? p.walls.find(x => x !== w && x.t > w.t) ?? p.walls.find(x => x !== w) ?? w; set({cmp: {size, sch: other.sch[0]}}); };
  return <Page title={`${size}" pipe, ${schName(w)}`} sub={`Steel pipe, ${PIPE.std}`} up="#/">
    <TrackView refId={ref} />
    <SizeBar size={size} pick={pick} />
    <Chips label="Schedule" value={w.sch[0]} options={scheduleChips(p)} onPick={sch => set({sch})} />
    <UnitSeg />
    {s.cmp && cp && cw ? <Compare a={{name, p, w}} b={{name: `${s.cmp.size}" ${schName(cw)}`, p: cp, w: cw}} order={order} weight={weight} volume={volume}>
      <Section title="Second pipe"><Btn onClick={() => openSizes(s.cmp!.size, n => set({cmp: {size: n, sch: wallOf(n, s.cmp!.sch).sch[0]}}), 'Second pipe size')}>Size: {s.cmp.size}"</Btn>
        <Chips label="Second pipe schedule" value={cw.sch[0]} options={scheduleChips(cp)} onPick={sch => set({cmp: {...s.cmp!, sch}})} /><Btn onClick={() => set({cmp: null})}>Stop comparing</Btn></Section>
    </Compare> : <>
      <Svg svg={draw.drawPipeSection({od: p.od, wall: w.t, label: name}, exact)} />
      <Figs rows={[fig('Outside diameter', f.od, 'in', {exact: true}), fig('Wall', f.wall, 'in', {exact: true}), fig('Inside diameter', f.id, 'in', {exact: true}),
        {label: 'Weight, empty', text: order(weight(f.lb))[0], text2: order(weight(f.lb))[1]}, {label: 'Volume inside', text: order(volume(f.vol))[0], text2: `${order(volume(f.vol))[1]} · ${f.vol.ft3PerFt.toFixed(5)} ft³/ft`}]} />
      <Btn main onClick={startCompare}>Compare with another pipe</Btn></>}
    <SaveBar refId={ref} title={`${size}" pipe`} />
    <h2>Everything for {size}"</h2>
    {thread && <Row to="#/threads" title="NPT thread" sub={`${thread.TPI} threads per inch · normal make-up`} right={short(thread.EN)} />}
    <Row to="#/calc/support" title="Support spacing" sub="Tightest listed span and rod size" />
    {FAMILIES.map(fam => { const list = FITTINGS.filter(t => t.fam === fam.id && rowsFor(t, size).length); return list.length ? <Section key={fam.id} title={fam.name}>{list.map(t => <FittingRow key={t.id} t={t} size={size} status={status(`table-${fam.id}-${t.id}`)} />)}</Section> : null; })}
    <Section title="Have the pipe sizes been checked?"><p className="small">Weight is 10.69 × (outside diameter − wall) × wall. Volume is worked out from the inside diameter. Both are bare steel pipe at nominal wall.</p><Verify blockId="pipe.values" /></Section>
    <Confirm items={PIPE.confirm} /><Gaps items={PIPE.gaps} />
  </Page>;
}

type Side = {name: string; p: PipeSize; w: Wall};
function Compare({a, b, order, weight, volume, children}: {a: Side; b: Side; order: (x: string[]) => string[]; weight: (n: number) => string[]; volume: (v: ReturnType<typeof facts>['vol']) => string[]; children: ReactNode}) {
  const A = facts(a.p, a.w), B = facts(b.p, b.w), split = (t: string) => { const [n, u] = [t.split(' ')[0], t.split(' ').slice(1).join(' ')]; return <>{n}<br /><span className="small muted">{u}</span></>; };
  const rows: [string, ReactNode, ReactNode][] = [['OD', exact(A.od, 'in'), exact(B.od, 'in')], ['Wall', exact(A.wall, 'in'), exact(B.wall, 'in')], ['ID', exact(A.id, 'in'), exact(B.id, 'in')], ['Weight', split(order(weight(A.lb))[0]), split(order(weight(B.lb))[0])], ['Volume', split(order(volume(A.vol))[0]), split(order(volume(B.vol))[0])]];
  return <><Svg svg={draw.drawCompare({od: a.p.od, wall: a.w.t, label: a.name}, {od: b.p.od, wall: b.w.t, label: b.name}, exact)} />
    <table className="grid"><thead><tr><th scope="col"><span className="vh">Figure</span></th>{[a, b].map((x, i) => <th key={i} scope="col" style={{whiteSpace: 'normal'}}>{x.name}</th>)}</tr></thead><tbody>{rows.map(([l, x, y]) => <tr key={l}><td>{l}</td><td><b>{x}</b></td><td><b>{y}</b></td></tr>)}</tbody></table>{children}</>;
}
