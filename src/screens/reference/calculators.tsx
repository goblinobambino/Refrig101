import {useEffect, useMemo, useRef} from 'react';
import {Btn, Callout, Chips, Confirm, Empty, NumField, Page, Row, Section, Svg, useUi} from '../../ui/kit';
import {dec, len, mm, fmt} from '../../ui/format';
import {clearCalc, setCalc, useSettings} from '../../ui/settings';
import {calc, draw, isRefusal} from '../../domain/engine';
import {SETS, fittingTitle} from '../../data/tables';
import {CALCS, calcById, packReading, readReading, readingIn, type Field, type Result, type SupportGroup, type Supports as SupportResult, type Text} from '../../domain/calculators';
import {SaveBar, TrackView, Verify} from '../shared';
import {Checked, Figs, Gaps, SizeBar, SourceWarning, TableWarnings, UnitSeg, fig, setConfirms, short, typedLength, useSize, valueFig} from './parts';

export const CalcListPage = () => <Page title="Calculators" up="#/">
  {CALCS.map(c => <Row key={c.id} to={`#/calc/${c.id}`} title={c.name} sub={c.hint} />)}
  <Row to="#/r717" title="R-717 pressure and temperature" sub="Superheat and subcooling" />
  <Row to="#/checks" title="Calculator checks" sub="Worked examples, run on this phone" />
</Page>;

export function CalcPage({id}: {id: string}) {
  const c = calcById(id), {size, pick} = useSize(), s = useSettings(), t: Text = s.calc[id] ?? {}, box = useRef<HTMLDivElement>(null), last = useRef('');
  const result: Result | null = useMemo(() => { if (!c) return null; try { return c.run(t, size); } catch (e) { console.error(e); return {error: 'This could not be worked out with those numbers.'}; } }, [c, t, size]);
  const typed = id + JSON.stringify(t), done = !!result && 'main' in result;
  // Bring a new answer into view, but never move the page just because it opened.
  useEffect(() => { if (last.current.startsWith(id + '{') && last.current !== typed && done) box.current?.scrollIntoView({block: 'nearest'}); last.current = typed; }, [typed, done]);
  if (!c || !result) return <Page title="Calculator not found" up="#/calc"><Empty>There is no calculator by that name.</Empty></Page>;
  const ref = `entry:calc-${id}${c.sized ? `@${size}` : ''}`, uses = 'uses' in result ? result.uses : [], fields = c.fields(t, size), drawing = 'main' in result ? result.drawing : undefined;
  return <Page title={c.name + (c.sized ? `, ${size}"` : '')} up="#/calc">
    <TrackView refId={ref} />
    {c.sized && <SizeBar size={size} pick={pick} />}
    {c.drawing && c.sketch && <Svg svg={draw.drawFitting(c.drawing, c.sketch.map(k => ({key: k, label: k, unit: k === 'angle' || k === 'degrees' ? 'deg' : 'in'})), drawing ?? {}, (v, u) => u === 'in' ? (id === 'odd' ? short(v) : len(v)) : fmt(v, u))} />}
    {fields.map(f => <Input key={f.k} id={id} f={f} t={t} />)}
    <div ref={box} aria-live="polite">{isRefusal(result) ? <Callout kind="warn"><p>{result.error}</p></Callout> : 'wait' in result ? <Empty>{result.wait}</Empty> : 'groups' in result ? <Supports r={result} /> :
      <><TableWarnings tables={uses.map(u => u.table)} named />{result.warnings?.map(w => <Callout key={w} kind="warn"><p>{w}</p></Callout>)}<Figs rows={[valueFig(result.main, true), ...result.rows.map(r => valueFig(r))]} />{result.note && <p className="small">{result.note}</p>}</>}</div>
    <UnitSeg />{fields.length > 0 && <Btn onClick={() => clearCalc(id)}>Clear</Btn>}
    <SaveBar refId={ref} title={c.name + (c.sized ? `, ${size}"` : '')} />
    {'groups' in result ? null : uses.length ? <Checked uses={uses} title="Have the figures behind this been checked?" /> : 'main' in result && <p className="small muted">This answer comes only from what you typed. No table was used. The sum itself is tested under <a href="#/checks">Calculator checks</a>.</p>}
    <Confirm items={[...(c.confirm ? [c.confirm] : []), ...setConfirms(uses)]} />{'groups' in result && <Gaps items={SETS.supports.gaps} />}
  </Page>;
}

function Input({id, f, t}: {id: string; f: Field; t: Text}) {
  const ui = useUi(), {units, temp} = useSettings(), save = (v: string) => setCalc(id, f.k, v), hint = f.hint && <p className="small muted">{f.hint}</p>;
  if (f.kind === 'opt') {
    const v = t[f.k] ?? f.preset ?? null, name = f.options.find(o => o[0] === v)?.[1];
    if (f.options.length <= 6 && f.options.every(o => o[1].length < 17)) return <div className="field"><span>{f.label}</span><Chips label={f.label} value={v} options={f.options} onPick={save} />{hint}</div>;
    const open = () => ui.open(<><h2>{f.label}</h2>{f.options.map(([k, n]) => <Btn key={k} aria-pressed={k === v} onClick={() => { ui.close(); save(k); }}>{n}</Btn>)}<Btn onClick={ui.close}>Cancel</Btn></>);
    return <div className="field"><span>{f.label}</span><button className={'inp' + (name ? '' : ' none')} data-field={f.label} style={name ? {fontSize: 18} : undefined} aria-label={`${f.label}: ${name ?? 'not picked'}. Change`} onClick={open}>{name ?? 'Tap to pick'}<i style={{whiteSpace: 'nowrap', marginLeft: 10}}>Change</i></button>{hint}</div>;
  }
  if (f.kind === 'temp') { const r = readReading(t[f.k], 'temp'); return <><NumField label={f.label} kind="num" value={r ? readingIn(r, temp) : ''} unit={`°${temp}`} placeholder={f.placeholder} onChange={v => save(packReading(v, temp))} />{hint}</>; }
  const value = t[f.k] ?? (f.kind === 'len' ? f.preset : '') ?? '';
  if (f.kind === 'num') return <><NumField label={f.label} kind="num" value={value} unit={f.unit} placeholder={f.placeholder} onChange={save} />{hint}</>;
  const v = value ? calc.parseLen(value) : null;
  return <><NumField label={f.label} kind="len" inches={f.inches} value={value} placeholder={f.placeholder} show={v == null ? value : typedLength(v)} side={v == null ? '' : units === 'mm' ? dec(v) : mm(v)} onChange={save} />{hint}</>;
}

/** Leads with ASHRAE's ammonia spacing when every table allows more, otherwise with the tightest span. Each document then keeps its own number, note and checked mark together, so none can be read under another's name. */
function Supports({r: {groups, tightest, from, overAshrae, ashraeLeads}}: {r: SupportResult}) {
  const allLonger = tightest > 10;
  const table = fig('Tightest span in the tables', tightest, 'ft', {key_: !ashraeLeads, note: `from ${from.map(documentName).join(', and ')}`});
  return <>{ashraeLeads
    ? <><Figs rows={[{label: 'Ammonia piping, most between hangers', note: 'ASHRAE Refrigeration Handbook, ammonia chapter', text: '8 to 10 ft', text2: '2.4 to 3 m', key_: true}, table]} />
      <Callout kind="warn" title="On ammonia, use the ASHRAE spacing"><p>8 to 10 ft apart, depending on pipe size, and one hanger within 2 ft of any change in direction. The tables below allow longer spans, but {allLonger ? 'every one of them' : 'some of them'} may be too long for ammonia. The job spec can be tighter still.</p></Callout></>
    : <><Figs rows={[table]} />{overAshrae
      ? <Callout kind="warn" title="Use the tightest one on ammonia"><p>Other tables below allow longer spans. ASHRAE's ammonia chapter says no more than 8 to 10 ft on any size, with a hanger within 2 ft of any change in direction. The job spec can be tighter still.</p></Callout>
      : <p className="small">Start from this one, with a hanger within 2 ft of any change in direction (ASHRAE, ammonia chapter).</p>}</>}
    {groups.map(g => <Section key={g.block} title={g.table.std}><p className="sub">{fittingTitle(g.table)}</p><Figs rows={g.table.dims.map(d => fig(d.label, g.row[d.key], d.unit))} />{g.table.note && <p className="small">{g.table.note}</p>}<SourceWarning check={g.table.check} /><Verify blockId={g.block} /></Section>)}</>;
}
const documentName = (g: SupportGroup) => `${g.table.std} (${g.table.name.toLowerCase().includes('gas') ? 'gas' : g.table.name.toLowerCase().includes('liquid') ? 'liquid' : 'ammonia pipe'})`;
