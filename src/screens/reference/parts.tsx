/** Pieces the reference screens share: the size bar, how a published figure is shown, and the "has this been checked" block. */
import {Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode} from 'react';
import {Callout, Row, Section, Seg, useSizePicker, useUi, StatusBadge, type Fig} from '../../ui/kit';
import {dec, fmt, len, mm, second} from '../../ui/format';
import {go, useRoute} from '../../ui/router';
import {getSettings, set, useSettings, type Settings} from '../../ui/settings';
import {calc} from '../../domain/engine';
import {DN, SETS, SIZES, fittingTitle, pipeOf, rowsFor, schName, tableEntryId, wallOf, type Fitting, type Table} from '../../data/tables';
import {cautions, takeoffs, type Takeoff, type Used, type Value} from '../../domain/calculators';
import type {Status} from '../../db/types';
import {all} from '../../db/client';
import {Verify} from '../shared';

// ---- pipe size
/** The size this page is about. `?size=2` in the address wins once, when the page opens; after that the size bar is in charge. */
export function useSize(): {size: string; pick: (s: string) => void} {
  const s = useSettings(), route = useRoute(), ui = useUi(), done = useRef(''), asked = route.q.get('size') ?? '';
  const fresh = SIZES.includes(asked) && done.current !== route.raw, size = fresh ? asked : s.size;
  const apply = (n: string) => { const now = getSettings(), walls = pipeOf(n).walls;
    if (walls.some(w => w.sch.includes(now.sch))) return set({size: n});
    const w = wallOf(n, now.sch); ui.toast(`${schName({sch: [now.sch], t: 0})} is not listed at ${n}". Showing ${schName(w)}.`); set({size: n, sch: w.sch[0]}); };
  useLayoutEffect(() => { if (!fresh) return; done.current = route.raw; if (asked !== getSettings().size) apply(asked); });
  return {size, pick: n => { apply(n); if (route.q.has('size')) { const q = new URLSearchParams(route.q); q.set('size', n); const to = `${route.raw.split('?')[0]}?${q}`; done.current = to; go(to, true); } }};
}
export function SizeBar({size, pick}: {size: string; pick: (s: string) => void}) {
  const open = useSizePicker(), i = SIZES.indexOf(size);
  return <div className="sizebar"><button aria-label="Smaller pipe" disabled={i <= 0} onClick={() => pick(SIZES[i - 1])}>‹</button>
    <button className="size" aria-label={`Pipe size ${size} inch. Change`} onClick={() => open(size, pick)}>{size}"<small>DN {DN[size]} · change</small></button>
    <button aria-label="Larger pipe" disabled={i >= SIZES.length - 1} onClick={() => pick(SIZES[i + 1])}>›</button></div>;
}
export const UnitSeg = () => <Seg label="Length units" value={useSettings().units} options={[['frac', 'Fraction'], ['dec', 'Decimal'], ['mm', 'mm']]} onPick={(units: Settings['units']) => set({units})} />;

// ---- figures
/** Published tables print 5/8 as 0.62, so half a hundredth still counts as that fraction. Anything further off must not be shown as a sixteenth. */
const onGrid = (v: number, den: number, slack = .0051) => Math.abs(v - Math.round(v * den) / den) <= slack;
/** A length as [big, small]. In fraction mode a figure that is not on a 1/16 (17/32, thread make-up) leads with the decimal. */
export function figure(v: number | null | undefined, unit = 'in', exact = false): [string, string] {
  if (unit === 'count') return [v == null ? '—' : String(v), ''];
  if (v == null || unit !== 'in' || getSettings().units !== 'frac' || (!exact && onGrid(v, 16))) return [fmt(v, unit, exact), second(v, unit, exact)];
  return [dec(v), exact ? mm(v) : `${onGrid(v, 32, .0006) ? '' : 'about '}${calc.fmtFrac(v, 32)} · ${mm(v)}`];
}
/** One line, for list rows and drawings. */
export const short = (v: number | null | undefined, unit = 'in', exact = false) => figure(v, unit, exact)[0];
export const fig = (label: ReactNode, v: number | null | undefined, unit = 'in', o: {exact?: boolean; note?: ReactNode; key_?: boolean} = {}): Fig => { const [text, text2] = figure(v, unit, o.exact); return {label, note: o.note, text, text2, key_: o.key_}; };
/** A typed length shown back. Rounds to 1/16 only when it already is one. */
export const typedLength = (v: number) => getSettings().units === 'frac' && !onGrid(v, 16, 1e-6) ? dec(v) : len(v);
export function valueFig(r: Value, key_ = false): Fig {
  if (r.as === 'deg') return {label: r.label, note: r.note, text: fmt(r.v, 'deg'), key_};
  if (r.as === 'percent') return {label: r.label, note: r.note, text: `${r.v.toFixed(2)} %`, key_};
  if (r.as !== 'in') return fig(r.label, r.v, 'in', {exact: r.as === 'exact', note: r.note, key_});
  const u = getSettings().units;
  return {label: r.label, note: r.note ?? (key_ && u === 'frac' && !onGrid(r.v, 16, 1e-6) ? 'to the nearest 1/16"' : undefined), text: len(r.v), text2: u === 'mm' ? dec(r.v) : mm(r.v), key_};
}
/** Socket bore and pipe wall: a rounded 1/16 would mislead. */
export const isExact = (fam: string, key: string) => fam === 'socketweld' && key === 'B';

/** The figures table, with each number kept on one line. A length split across two lines (8- / 13/16) can be misread. The small line may break only between its parts. */
export const Figs = ({rows}: {rows: Fig[]}) => <table className="figs"><tbody>{rows.map((r, i) => <tr key={i} className={r.key_ ? 'key' : ''}><th scope="row">{r.label}{r.note && <small>{r.note}</small>}</th>
  <td style={{overflowWrap: 'normal'}}><span style={{whiteSpace: 'nowrap'}}>{r.text}</span>{r.text2 && <small>{r.text2.split(' · ').map((p, k) => <Fragment key={k}>{k > 0 && ' · '}<span style={{whiteSpace: 'nowrap'}}>{p}</span></Fragment>)}</small>}</td></tr>)}</tbody></table>;
/** The thread table carries "NPT" where fittings carry a pressure class. */
export const tableTitle = (t: Table) => t.cls === 'NPT' ? t.name : fittingTitle(t);
/** Notes that carry a safety limit (malleable iron on ammonia) go above the figures as a warning, not under them. */
export const isWarning = (t: Table) => !!t.note && (/^SAFETY/.test(t.note) || /malleable/i.test(`${t.name} ${t.std}`));
export const TableWarnings = ({tables, named}: {tables: Table[]; named?: boolean}) => <>{tables.filter(isWarning).map(t => <Callout key={t.id} kind="warn" title={named ? tableTitle(t) : 'Read this before using these figures'}><p>{t.note}</p></Callout>)}</>;

// ---- takeoffs in words
export const takeoffLabel = (t: Takeoff) => `Takeoff${t.end ? `, ${t.end}` : ''}`;
export const takeoffNote = (t: Takeoff) => t.from === 'thd' ? t.take == null ? t.why : `centre to end ${short(t.dim)} less ${short(t.engagement)} thread make-up` : t.from === 'sw' ? 'centre to socket bottom. Add your gap at the bottom' : t.from === 'flange' ? 'gasket face to weld end. Gasket and root gap not included' : 'centre to weld face. Root gap not included';

/** Checked status of every table entry. Undefined while loading, so a row never flashes the wrong mark. */
export function useStatuses(): (entryId: string) => Status | undefined {
  const [m, setM] = useState<Record<string, Status> | null>(null);
  useEffect(() => { let on = true; all("SELECT entry_id,status FROM v_entry_status WHERE entry_id LIKE 'table-%'").then((r: any[]) => on && setM(Object.fromEntries(r.map(x => [x.entry_id, x.status])))).catch(() => on && setM({})); return () => { on = false; }; }, []);
  return id => m ? m[id] ?? 'unverified' : undefined;
}
export function FittingRow({t, size, status}: {t: Fitting; size: string; status?: Status}) {
  const keys = rowsFor(t, size), r = t.rows[keys[0]], tk = keys.length === 1 ? takeoffs(t, keys[0]).find(x => x.take != null) : undefined, first = t.dims.find(d => r[d.key] != null);
  const [right, what] = keys.length > 1 ? [`${keys.length} sizes`, 'pick the second size'] : tk ? [short(tk.take), tk.from === 'thd' ? 'takeoff, depends on make-up' : tk.from === 'flange' ? 'face to weld' : tk.from === 'sw' ? 'takeoff before the gap' : 'takeoff'] : r.N && r.BD ? [`${r.N} × ${short(r.BD)}`, 'studs'] : first ? [short(r[first.key], first.unit, isExact(t.fam, first.key)), first.label.toLowerCase()] : ['—', 'blank'];
  return <Row to={`#/fitting/${tableEntryId(t.fam, t.id)}`} title={fittingTitle(t)} badge={status && <StatusBadge s={status} short />} sub={`${t.std} · ${what}${keys.length === 1 && cautions(t, keys[0]).length ? ', measure it first' : ''}`} right={right} />;
}

// ---- has this been checked
const FROM = {'two-source': '', 'one-source': 'Only one published source was found for these figures. Confirm them before cutting or ordering.', computed: ''};
export const SourceWarning = ({check}: {check: keyof typeof FROM}) => FROM[check] ? <Callout kind="confirm" title="One source only"><p>{FROM[check]}</p></Callout> : null;
/** For each table behind a page: what it is, whether a person has checked it, and the note that belongs to it and nothing else. */
export function Checked({uses, title = 'Have these figures been checked?'}: {uses: Used[]; title?: string}) {
  return uses.length ? <Section title={title}>{uses.map(u => <div key={u.block}><h3>{tableTitle(u.table)}</h3><p className="small muted">{u.table.std}</p>{u.table.note && !isWarning(u.table) && <p className="small">{u.table.note}</p>}<SourceWarning check={u.table.check} /><Verify blockId={u.block} /></div>)}</Section> : null;
}
export const Gaps = ({items}: {items: string[]}) => items.length ? <Section title="Left blank or not certain">{items.map(g => <p key={g} className="small">{g}</p>)}</Section> : null;
export const setConfirms = (uses: Used[]) => [...new Set(uses.flatMap(u => SETS[u.setId].confirm))];
