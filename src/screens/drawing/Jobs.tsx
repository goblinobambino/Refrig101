/** Jobs, and the drawings in each. */
import {useState} from 'react';
import {Btn, Empty, Page, Pair, Row, Section, Seg, Text, useUi} from '../../ui/kit';
import {go} from '../../ui/router';
import {today} from '../../db/client';
import {addDrawing, addJob, deleteDrawing, deleteJob, drawingsIn, duplicateDrawing, editJob, job, jobs, type DrawingRow, type Job} from '../../db/drawings';
import {newIso} from '../../domain/iso/edit';
import type {Sketch, TitleBlock} from '../../domain/iso/types';
import {Failed, Sure, useSaving} from '../library/parts';
import {niceDate, SaveBar, TrackView, useBoot, useLive} from '../shared';
import {storeFirst} from '../../db/unsaved';
import {forgetSession, rename} from './session';
import {newSketch} from './sketch';
import './drawing.css';

export const many = (n: number, one: string, more = one + 's') => `${n} ${n === 1 ? one : more}`;
const KIND = {iso: 'Isometric', sketch: 'Sketch'} as const;
export const drawingSub = (d: DrawingRow, job?: string) => [KIND[d.kind], job, niceDate(d.updated_at)].filter(Boolean).join(' · ');
export const NotKept = () => useBoot().keeps ? null : <div className="callout warn" role="alert"><b>This window is not saving</b>Anything you draw here is gone when you close it. Close the other window with this app, then open it again.</div>;

function JobForm({j, done}: {j?: Job; done?: (id: string) => void}) {
  const ui = useUi(), s = useSaving(), [name, setName] = useState(j?.name ?? ''), [note, setNote] = useState(j?.note ?? '');
  const save = async () => { if (j) { await editJob(j.id, name, note); ui.close(); ui.toast('Job saved.'); } else { const id = await addJob(name, note); ui.close(); done?.(id); } };
  return <form onSubmit={e => { e.preventDefault(); void s.save(save); }}><h2>{j ? 'Rename or edit job' : 'New job'}</h2><Text label="Job name" required value={name} onChange={setName} placeholder="Site, unit or job number" /><Text label="Note" area value={note} onChange={setNote} /><Failed text={s.error} /><Btn main type="submit" disabled={s.busy || !name.trim()}>{j ? 'Save' : 'Add job'}</Btn><Btn onClick={ui.close}>Cancel</Btn></form>;
}
export function JobsPage() {
  const ui = useUi(), {data, error} = useLive(jobs, []);
  return <Page title="Jobs" up="#/drawings" sub="Your isometrics and sketches, kept by job"><NotKept />
    <Btn main onClick={() => ui.open(<JobForm done={id => go('#/job/' + id)} />)}>New job</Btn><Failed text={error ? 'The jobs could not be read. Close the app and open it again.' : ''} />
    {data && (data.length ? data.map(j => <Row key={j.id} to={`#/job/${j.id}`} title={j.name} sub={`${many(j.drawings, 'drawing')} · ${niceDate(j.touched)}`} />) : <Empty>No jobs yet. Add one, then draw an isometric in it.</Empty>)}</Page>;
}

function NewDrawing({j, kind}: {j: Job; kind: 'iso' | 'sketch'}) {
  const ui = useUi(), s = useSaving(), [title, setTitle] = useState(''), [view, setView] = useState<Sketch['view']>('plan');
  const save = async () => { const block: TitleBlock = {job: j.name, drawing: title.trim(), line: '', service: '', by: '', date: today(), rev: '', notes: ''}, id = await addDrawing(j.id, title, kind === 'iso' ? newIso(block) : newSketch(view, block)); ui.close(); go('#/draw/' + id); };
  return <form onSubmit={e => { e.preventDefault(); void s.save(save); }}><h2>{kind === 'iso' ? 'New isometric' : 'New sketch'}</h2><Text label="Drawing name" required value={title} onChange={setTitle} placeholder={kind === 'iso' ? 'Line number, or what it feeds' : 'What it shows'} />
    {kind === 'sketch' && <Seg label="Kind of view" value={view} options={[['plan', 'Plan'], ['front', 'Front'], ['side', 'Side'], ['detail', 'Detail']]} onPick={setView} />}
    <Failed text={s.error} /><Btn main type="submit" disabled={s.busy || !title.trim()}>Start drawing</Btn><Btn onClick={ui.close}>Cancel</Btn></form>;
}
export function RenameDrawing({d, done}: {d: {id: string; title: string}; done?: () => void}) {
  const ui = useUi(), s = useSaving(), [title, setTitle] = useState(d.title);
  return <form onSubmit={e => { e.preventDefault(); void s.save(async () => { await rename(d.id, title); ui.close(); done?.(); ui.toast('Renamed.'); }); }}><h2>Rename drawing</h2><Text label="Drawing name" required value={title} onChange={setTitle} /><Failed text={s.error} /><Pair><Btn onClick={ui.close}>Cancel</Btn><Btn main type="submit" disabled={s.busy || !title.trim()}>Save</Btn></Pair></form>;
}
function DrawingSheet({d}: {d: DrawingRow}) {
  const ui = useUi(), s = useSaving();
  return <><h2>{d.title}</h2><p className="sub">{drawingSub(d)}</p><Btn main onClick={() => { ui.close(); go('#/draw/' + d.id); }}>Open</Btn><Btn onClick={() => ui.open(<RenameDrawing d={d} />)}>Rename</Btn>
    <Btn disabled={s.busy} onClick={() => void s.save(async () => { await storeFirst('It was not copied.', d.id); await duplicateDrawing(d.id); ui.close(); ui.toast('Copied. The copy is at the top.'); })}>Duplicate</Btn><Failed text={s.error} />
    <Btn danger onClick={() => ui.open(<Sure title={`Delete “${d.title}”?`} yes="Delete drawing" run={async () => { await deleteDrawing(d.id); forgetSession(d.id); ui.close(); ui.toast('Drawing deleted.'); }}><p>The drawing and its undo steps go for good. A note you wrote about it is kept under Saved.</p></Sure>)}>Delete</Btn><Btn onClick={ui.close}>Close</Btn></>;
}
export function JobPage({id}: {id: string}) {
  const ui = useUi(), {data, error} = useLive(async () => ({j: await job(id), list: await drawingsIn(id)}), [id]);
  if (error) return <Page title="Job" up="#/jobs"><Failed text="This job could not be read. Close the app and open it again." /></Page>; if (!data) return <Page title="Job" up="#/jobs">{null}</Page>;
  const {j, list} = data; if (!j) return <Page title="Not found" up="#/jobs"><Empty>That job is no longer on this phone.</Empty></Page>;
  const gone = async () => { await deleteJob(id); list.forEach(d => forgetSession(d.id)); ui.close(); go('#/jobs', true); ui.toast('Job deleted.'); };
  return <Page title={j.name} up="#/jobs" sub={j.note || undefined}><TrackView refId={'job:' + id} /><NotKept />
    <Pair><Btn main onClick={() => ui.open(<NewDrawing j={j} kind="iso" />)}>New isometric</Btn><Btn onClick={() => ui.open(<NewDrawing j={j} kind="sketch" />)}>New sketch</Btn></Pair>
    <Section title="Drawings">{list.length ? list.map(d => <div className="with-x" key={d.id}><Row to={`#/draw/${d.id}`} title={d.title} sub={drawingSub(d)} /><button type="button" className="x" aria-label={`Rename, copy or delete ${d.title}`} onClick={() => ui.open(<DrawingSheet d={d} />)}>⋯</button></div>) : <Empty>No drawings in this job yet.</Empty>}</Section>
    <SaveBar refId={'job:' + id} title={j.name} /><Pair><Btn onClick={() => ui.open(<JobForm j={j} />)}>Rename or edit</Btn><Btn danger onClick={() => ui.open(<Sure title={`Delete “${j.name}”?`} yes={list.length ? `Delete the job and ${many(list.length, 'drawing')}` : 'Delete job'} run={gone}><p>{list.length ? `Its ${many(list.length, 'drawing')} will be deleted for good.` : 'There are no drawings in it.'} Notes you wrote are kept under Saved.</p></Sure>)}>Delete job</Btn></Pair></Page>;
}
