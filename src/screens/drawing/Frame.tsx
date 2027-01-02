/** The full-screen shell both editors sit in: name, menu, whether it is being saved, undo and redo. */
import {useEffect, useLayoutEffect, type ReactNode} from 'react';
import {Row, useUi} from '../../ui/kit';
import {go} from '../../ui/router';
import {SaveBar, TrackView, useBoot} from '../shared';
import {RenameDrawing} from './Jobs';
import type {Open} from './session';
import {TitleSheet} from './TitleSheet';
import {ExportSheet} from './Export';

const P = {undo: 'M9 6 4 11l5 5M4 11h10a5.500 5.500 0 0 1 0 9H9', redo: 'M15 6l5 5-5 5M20 11H10a5.500 5.500 0 0 0 0 9h5', back: 'M15 4l-8 8 8 8', more: 'M5 12h.01M12 12h.01M19 12h.01', fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'} as const;
export const Glyph = ({n}: {n: keyof typeof P}) => <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={n === 'more' ? {strokeWidth: 4} : undefined}><path d={P[n]} /></svg>;
export const Tool = ({label, on, main, danger, bad, grow, disabled, onClick, children}: {/** what a screen reader says, when the button shows a picture or an abbreviation */ label?: string; on?: boolean; main?: boolean; danger?: boolean; bad?: boolean; grow?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode}) =>
  <button type="button" className={['tool', main && 'main', danger && 'danger', bad && 'bad', grow && 'grow'].filter(Boolean).join(' ')} aria-label={label} aria-pressed={on} disabled={disabled} onClick={onClick}>{children}</button>;

function Saving({o}: {o: Open}) {
  const {keeps} = useBoot();
  if (!keeps) return <div className="ed-warn" role="alert"><span>This window is not saving. What you draw is lost when it closes.</span></div>;
  return o.save === 'failed' ? <div className="ed-warn" role="alert"><span>Not saved. The phone may be out of space. Keep this open. It keeps trying.</span><Tool onClick={o.retry}>Try again</Tool></div> : o.refused ? <div className="ed-warn" role="alert"><span>That change could not be kept, so it was not made. Text may be too long.</span></div> : null;
}
export const UndoRedo = ({o, moved}: {o: Open; moved: (way: 'undo' | 'redo') => void}) => <><Tool label="Undo" disabled={!o.hist?.past.length} onClick={() => { o.undo(); moved('undo'); }}><Glyph n="undo" /></Tool><Tool label="Redo" disabled={!o.hist?.next.length} onClick={() => { o.redo(); moved('redo'); }}><Glyph n="redo" /></Tool></>;

/** `menu` is what this kind of drawing adds to the list. */
export function Frame({o, menu, top, bottom, children}: {o: Open; menu: ReactNode; top: ReactNode; bottom: ReactNode; children: ReactNode}) {
  const ui = useUi(), {keeps} = useBoot(), row = o.row!;
  useLayoutEffect(() => { document.documentElement.classList.add('drawing'); return () => document.documentElement.classList.remove('drawing'); }, []);
  useEffect(() => { document.title = `${row.title} · Refrigeration`; }, [row.title]);
  const open = () => ui.open(<><h2>{row.title}</h2>{menu}<Row onClick={() => ui.open(<ExportSheet o={o} />)} title="Send or save a copy" sub="PDF or picture" /><Row onClick={() => ui.open(<TitleSheet o={o} />)} title="Title block" sub="Line, service, drawn by, revision" />
    <Row onClick={() => ui.open(<RenameDrawing d={row} done={o.reload} />)} title="Rename" /><SaveBar refId={'drawing:' + o.id} title={row.title} /><button type="button" className="btn" onClick={ui.close}>Close</button></>);
  return <div className="ed"><TrackView refId={'drawing:' + o.id} /><header className="ed-top"><div className="ed-row"><Tool label={`Back to ${o.job}`} onClick={() => go('#/job/' + row.job_id)}><Glyph n="back" /></Tool><div className="ed-name"><h1>{row.title}</h1><small role="status">{!keeps ? 'Not saving' : o.save === 'failed' ? 'Not saved' : o.save === 'saving' ? 'Saving…' : 'Saved'} · {o.job}</small></div><Tool label="Menu" onClick={open}><Glyph n="more" /></Tool></div>{top}<Saving o={o} /></header>
    {children}<footer className="ed-bot">{bottom}</footer></div>;
}
