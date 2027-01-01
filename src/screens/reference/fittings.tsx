import {useState} from 'react';
import {Callout, Chips, Confirm, Empty, Page, Row, Svg} from '../../ui/kit';
import {go, useRoute} from '../../ui/router';
import {set, useSettings} from '../../ui/settings';
import {draw} from '../../domain/engine';
import {FAMILIES, FITTINGS, SETS, fittingTitle, rowsFor, tableEntryId, type FamilyId} from '../../data/tables';
import {MAKEUP, cautions, isTee, takeoffs, used} from '../../domain/calculators';
import {SaveBar, TrackView} from '../shared';
import {Checked, FittingRow, Gaps, SizeBar, TableWarnings, UnitSeg, Figs, fig, isExact, short, takeoffLabel, takeoffNote, useSize, useStatuses} from './parts';

export function FittingsPage() {
  const {size, pick} = useSize(), {path} = useRoute(), s = useSettings(), status = useStatuses(), fam = FAMILIES.find(f => f.id === path[1])?.id ?? 'threaded', data = SETS[fam];
  const here = FITTINGS.filter(t => t.fam === fam), classes = [...new Set(here.map(t => t.cls).filter((c): c is string => !!c))], cls = classes.includes(s.cls[fam]) ? s.cls[fam] : '', list = here.filter(t => !cls || t.cls === cls);
  const has = list.filter(t => rowsFor(t, size).length), none = list.filter(t => !rowsFor(t, size).length);
  return <Page title={`Fittings for ${size}"`} up="#/">
    <SizeBar size={size} pick={pick} />
    <Chips label="Type of joint" value={fam} options={FAMILIES.map(f => [f.id, f.name])} onPick={(f: FamilyId) => go(`#/fittings/${f}`)} />
    {classes.length > 1 && <Chips label="Class" value={cls} options={[['', 'All classes'], ...classes.map(c => [c, `Class ${c}`] as [string, string])]} onPick={c => set({cls: {...s.cls, [fam]: c}})} />}
    <UnitSeg />
    {has.length ? has.map(t => <FittingRow key={t.id} t={t} size={size} status={status(tableEntryId(fam, t.id))} />) : <Empty>Nothing is listed for {size}" here. Pick another size or class.</Empty>}
    {fam === 'threaded' && <Row to="#/threads" title="NPT threads" sub="Threads per inch and make-up" />}
    {none.length > 0 && <p className="small muted">Not listed in {size}": {none.map(fittingTitle).join('; ')}</p>}
    <Confirm items={data.confirm} /><Gaps items={data.gaps} />
  </Page>;
}

export function FittingPage({entryId}: {entryId: string}) {
  const {size, pick} = useSize(), t = FITTINGS.find(f => tableEntryId(f.fam, f.id) === entryId), [sub, setSub] = useState('');
  useSettings();
  if (!t) return <Page title="Fitting not found" up="#/fittings/threaded"><Empty>This app has no fitting by that name. Go back and pick one from the list.</Empty></Page>;
  const keys = rowsFor(t, size), key = keys.includes(sub) ? sub : keys[0], row = key ? t.rows[key] : undefined, name = fittingTitle(t), ref = `entry:${entryId}@${size}`, takes = row ? takeoffs(t, key) : [], data = SETS[t.fam];
  return <Page title={name} sub={`${key ? key.replace('x', '" × ') : size}" · ${t.std}`} up={`#/fittings/${t.fam}`}>
    <TrackView refId={ref} />
    <SizeBar size={size} pick={pick} />
    {!row ? <Empty>No figures are listed for {size}". Pick another size.</Empty> : <>
      {keys.length > 1 && <Chips label="Second size" value={key} options={keys.map(k => [k, k.replace('x', ' × ')])} onPick={setSub} />}
      <TableWarnings tables={[t]} />
      {cautions(t, key).length > 0 && <Callout kind="warn" title="Measure first">{cautions(t, key).map(c => <p key={c}>{c}</p>)}</Callout>}
      {isTee(t) && t.fam !== 'buttweld' && <Callout kind="confirm" title="Straight tee only"><p>All three openings are the same size. A reducing tee is a different length, and is not listed here. Measure it.</p></Callout>}
      <UnitSeg />
      <Svg svg={draw.drawFitting(t.drawing, t.dims.map(d => isExact(t.fam, d.key) ? {...d, unit: 'exact'} : d), row, (v, u) => u === 'exact' ? short(v, 'in', true) : short(v, u))} />
      <Figs rows={[...takes.map(k => fig(takeoffLabel(k), k.take, 'in', {note: takeoffNote(k), key_: true})), ...t.dims.map(d => fig(<><b>{d.key}</b> {d.label}</>, row[d.key], d.unit, {exact: isExact(t.fam, d.key)}))]} />
      {takes.some(k => k.from === 'thd') && <Callout kind="confirm" title="Threaded takeoff is not fixed"><p>{MAKEUP}</p></Callout>}
      {t.fam === 'socketweld' && data.gap && <Callout kind="confirm" title="Gap at the socket bottom"><p>{data.gap.text}</p></Callout>}</>}
    <SaveBar refId={ref} title={`${name}, ${size}"`} />
    <Checked uses={[used(t.fam, t), ...(takes.some(k => k.from === 'thd') ? [used('threads', SETS.threads.tables[0])] : [])]} />
    <Confirm items={data.confirm} /><Gaps items={data.gaps} />
  </Page>;
}
