/** The pages made from an isometric: plan, front and side views, and the cut and material lists. Nothing is changed here. */
import {useMemo, type ReactNode} from 'react';
import {Btn, Callout, Empty, Page, Row, Section, Seg, Svg, useUi} from '../../ui/kit';
import {dec, len, mm} from '../../ui/format';
import {go} from '../../ui/router';
import {useSettings} from '../../ui/settings';
import {work} from '../../domain/iso/engine';
import {renderOrtho, VIEW_NAMES, type OrthoView} from '../../domain/iso/ortho';
import {toSvg} from '../../domain/iso/output';
import type {Iso} from '../../domain/iso/types';
import {ExportSheet} from './Export';
import {schedule} from './iso';
import {itemRow, listText, pieceRow} from './listText';
import type {Open} from './session';
import {trouble} from './words';

const Tabs = ({id, at}: {id: string; at: 'views' | 'materials'}) => <Seg label="What to show" value={at as 'draw' | 'views' | 'materials'} options={[['draw', 'Drawing'], ['views', 'Views'], ['materials', 'Lists']]} onPick={t => go(`#/draw/${id}${t === 'draw' ? '' : '/' + t}`, true)} />;
const Shell = ({o, at, children}: {o: Open; at: 'views' | 'materials'; children: ReactNode}) => { const ui = useUi(), iso = o.hist!.now as Iso; return <Page title={o.row!.title} sub={o.job} up={`#/draw/${o.id}`}><Tabs id={o.id} at={at} />{iso.runs.length ? <>{children}<Btn onClick={() => ui.open(<ExportSheet o={o} />)}>Send or save a copy</Btn></> : <Empty>Nothing is drawn yet.</Empty>}</Page>; };

export function ViewsPage({o}: {o: Open}) {
  const iso = o.hist!.now as Iso, views = useMemo(() => { const w = work(iso); return (['plan', 'front', 'side'] as OrthoView[]).map(v => ({v, s: renderOrtho(iso, w, v)})); }, [iso]), true_ = views.every(x => x.s.perInch);
  return <Shell o={o} at="views">{true_ ? <p className="small muted">Worked out from the lengths you typed.</p> : <Callout kind="confirm" title="Not to scale">Some lengths are missing, so these show how it runs, not how far.</Callout>}
    {views.map(({v, s}) => <Section key={v} title={{plan: 'Plan', front: 'Front', side: 'Side'}[v]}><p className="small muted">{VIEW_NAMES[v].from}</p><Svg svg={toSvg(s, {title: `${v} view`})} /></Section>)}</Shell>;
}

export function MaterialsPage({o}: {o: Open}) {
  const iso = o.hist!.now as Iso, ui = useUi(), units = useSettings().units, w = useMemo(() => work(iso), [iso]), t = trouble(iso, w), show = (v: number) => ({text: len(v), exact: units === 'mm' ? dec(v) : `${dec(v)} · ${mm(v)}`});
  const copy = async () => { const text = listText({title: iso.title.drawing.trim() || o.row!.title, job: iso.title.job.trim() || o.job, iso, worked: w, trouble: t.short}, v => `${len(v)} (${units === 'mm' ? dec(v) : mm(v)})`); try { await navigator.clipboard.writeText(text); ui.toast('Lists copied.'); } catch { ui.open(<><h2>Copy this</h2><p className="small">The phone did not allow copying. Press and hold the text to copy it.</p><textarea className="copybox" readOnly value={text} onFocus={e => e.target.select()} /><Btn onClick={ui.close}>Close</Btn></>); } };
  return <Shell o={o} at="materials">{t.problems.length > 0 && <Callout kind="confirm" title={t.short}>Where there is no cut length, it says why. <a href={`#/draw/${o.id}`}>Go to the drawing</a></Callout>}
    <Section title="Cut list"><p className="small muted">Tap a piece to see it on the drawing. Measure before you cut.</p>{w.pieces.map(p => { const r = pieceRow(p, show); return <Row key={p.run} to={`#/draw/${o.id}?run=${p.run}`} title={`Piece ${p.mark}: ${p.size}" ${schedule(p.sch)}`} sub={<>{r.notes.map(n => <span key={n} style={{display: 'block'}}>{n}</span>)}</>} right={r.cut ?? 'Not known'} />; })}</Section>
    {w.direct.size > 0 && <Section title="Fitting to fitting, no pipe">{[...w.direct.values()].map(x => <Row key={x.run} to={`#/draw/${o.id}?run=${x.run}`} title={`${x.size}"`} sub={<>{[x.centre == null ? x.why : 'Centre to centre, worked out from the fittings', ...x.warnings].map(n => <span key={n} style={{display: 'block'}}>{n}</span>)}</>} right={x.centre == null ? 'Not known' : len(x.centre)} />)}</Section>}
    <Section title="Materials">{w.items.map((i, k) => { const r = itemRow(i, show); return <div key={k} className="row still"><span className="row-t">{r.name}{r.note && <small>{r.note}</small>}</span><b>{r.qty}</b></div>; })}</Section>
    <Btn main onClick={() => void copy()}>Copy the lists as text</Btn></Shell>;
}
