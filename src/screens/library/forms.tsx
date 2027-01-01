/** Forms for adding and editing makers, models, documents and revisions. */
import {useEffect, useRef, useState} from 'react';
import {DOC_TYPES, type DocType} from '../../db/types';
import {addDocument, addMaker, addModel, addRevision, docRoute, editDocument, getMaker, listDocuments, listEquipmentTypes, listMakers, listModels, revName, type DocInput, type DocRow, type RevRow, type Saved} from '../../db/documents';
import {Btn, Callout, Empty, Page, Pick, Seg, Text, useUi} from '../../ui/kit';
import {fileSize} from '../../ui/format';
import {go} from '../../ui/router';
import {Failed, LinkBtn, useLoad, useSaving} from './parts';
import './library.css';

const TYPES = Object.entries(DOC_TYPES) as [DocType, string][];

export function MakerForm({done}: {done: (id: string) => void}) {
  const [name, setName] = useState(''), [note, setNote] = useState(''), s = useSaving();
  return <form onSubmit={e => { e.preventDefault(); s.save(async () => done(await addMaker(name, note))); }}><h2>Add a maker</h2><Text label="Name" required value={name} onChange={setName} /><Text label="Note" area value={note} onChange={setNote} hint="For example your local rep, or what of theirs is on site." /><Failed text={s.error} /><Btn main type="submit" disabled={s.busy}>Save maker</Btn></form>;
}
export function ModelForm({maker, equipmentType = '', done}: {maker: {id: string; name: string}; equipmentType?: string; done: (id: string) => void}) {
  const [type, setType] = useState(equipmentType), [series, setSeries] = useState(''), [model, setModel] = useState(''), [note, setNote] = useState(''), s = useSaving(), types = useLoad(listEquipmentTypes, []).data ?? [];
  return <form onSubmit={e => { e.preventDefault(); s.save(async () => done(await addModel({maker: maker.id, equipmentType: type, series, model, note}))); }}><h2>Add a model</h2><p className="sub">{maker.name}</p>
    <Text label="Model" required value={model} onChange={setModel} hint="Copy it exactly from the nameplate." /><Pick label="Equipment type (needed)" value={type} onChange={setType} none="Choose one" options={types.map(t => [t.id, t.name])} /><Text label="Series" value={series} onChange={setSeries} /><Text label="Note" area value={note} onChange={setNote} />
    <Failed text={s.error} /><Btn main type="submit" disabled={s.busy}>Save model</Btn></form>;
}

// ---- the parts of a document form
function DocFields({v, set}: {v: DocInput; set: (p: Partial<DocInput>) => void}) {
  const ui = useUi(), makers = useLoad(listMakers, []), types = useLoad(listEquipmentTypes, []).data ?? [], models = useLoad(() => v.maker ? listModels(v.maker) : Promise.resolve([]), [v.maker]);
  const maker = makers.data?.find(m => m.id === v.maker), list = (models.data ?? []).filter(m => m.manufacturer_id === v.maker), shown = v.equipmentType ? list.filter(m => m.equipment_type_id === v.equipmentType || v.models.includes(m.id)) : list;
  return <><Text label="Title" required value={v.title} onChange={title => set({title})} hint="As printed on the cover." /><Pick label="Document type" value={v.type} onChange={t => set({type: t as DocType})} options={TYPES} />
    <Pick label="Maker" value={v.maker ?? ''} onChange={m => set({maker: m || null, models: []})} none="No maker, or not known" options={(makers.data ?? []).filter(m => !m.is_sample || m.id === v.maker).map(m => [m.id, m.name])} />
    <Btn onClick={() => ui.open(<MakerForm done={id => { ui.close(); makers.reload(); set({maker: id, models: []}); }} />)}>Add a maker not in the list</Btn>
    <Pick label="Equipment type" value={v.equipmentType ?? ''} onChange={t => set({equipmentType: t || null})} none="Several, or not known" options={types.map(t => [t.id, t.name])} />
    {maker && <fieldset className="ticks"><legend>Models it covers</legend>
      {shown.map(m => <label className="tick" key={m.id}><input type="checkbox" checked={v.models.includes(m.id)} onChange={e => set({models: e.target.checked ? [...v.models, m.id] : v.models.filter(x => x !== m.id)})} /><span>{m.model}<small>{[m.equipment_type, m.series].filter(Boolean).join(' · ')}</small></span></label>)}
      {models.data && !shown.length && <p className="muted small">No {v.equipmentType ? 'models of this type' : 'models'} saved for {maker.name} yet. You can leave this empty and link models later.</p>}
      <Btn onClick={() => ui.open(<ModelForm maker={maker} equipmentType={v.equipmentType ?? ''} done={id => { ui.close(); models.reload(); set({models: [...v.models, id]}); }} />)}>Add a model</Btn></fieldset>}
    <Text label="Document number" value={v.docNumber} onChange={docNumber => set({docNumber})} hint="Usually on the cover or in the footer." /></>;
}
const RevFields = ({rev, date, setRev, setDate}: {rev: string; date: string; setRev: (v: string) => void; setDate: (v: string) => void}) => <><Text label="Revision" value={rev} onChange={setRev} hint="Letter, number or edition, as printed. Leave empty if there is none." /><Text label="Publication date" value={date} onChange={setDate} placeholder="2019-06" hint="Year, year-month or full date: 2019, 2019-06 or 2019-06-15." /></>;
function FilePick({file, pick, disabled}: {file: File | null; pick: (f: File) => void; disabled: boolean}) {
  return <div className="field"><span>File (needed)</span><label className="filepick"><span className="vh">Choose a PDF, PNG or JPG</span><input type="file" disabled={disabled} accept="application/pdf,image/png,image/jpeg,.pdf,.png,.jpg,.jpeg" onChange={e => { const f = e.target.files?.[0]; if (f) pick(f); }} /><span className={'btn' + (file ? '' : ' main')} aria-hidden="true">{file ? 'Choose a different file' : 'Choose a PDF or picture'}</span></label>
    {file ? <small><b>{file.name}</b> · {fileSize(file.size)}</small> : <small>From the Files app, your photos or the camera. It is copied into this app and stays on this phone.</small>}</div>;
}
function useImport() {
  const ui = useUi(), [step, setStep] = useState(''), stop = useRef<AbortController | null>(null), here = useRef(true), again = useRef(() => {}), s = useSaving();
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  type Opts = {onStep: (s: string) => void; signal: AbortSignal; allowShort: boolean};
  /** `add` does the saving, `to` says where to go next and what to say. */
  const run = (name: string, add: (o: Opts) => Promise<Saved>, to: (r: Saved) => [route: string, say: string], allowShort = false): void => { again.current = () => run(name, add, to, true); void s.save(async () => {
    const c = stop.current = new AbortController();
    try {
      const r = await add({onStep: setStep, signal: c.signal, allowShort}), [route, say] = r.restored ? [docRoute(r.documentId, r.revisionId), 'That file was already listed but had gone missing. It has been put back.'] : to(r);
      if (r.unread) ui.open(<><h2>Saved, but not every page can be searched</h2><p>The words on {r.unread} {r.unread === 1 ? 'page' : 'pages'} of {name} could not be read, so search will not find them. Check that those pages open. If they are blank, download the file again.</p><Btn main onClick={ui.close}>Close</Btn></>); else ui.toast(say);
      if (here.current) go(route, true);
    } catch (e) { // the person may have left this page, and must still hear that it did not save
      if (!here.current && (e as {kind?: string}).kind !== 'cancelled') ui.open(<><h2>{name} was not saved</h2><p>{(e as Error).message}</p><Btn main onClick={ui.close}>Close</Btn></>); throw e;
    } finally { setStep(''); } }); };
  return {...s, step, run, view: <><Failed text={s.error} />{s.kind === 'short' && !s.busy && <Btn onClick={() => again.current()}>Save it anyway</Btn>}{s.busy && <Callout kind="info" title="Saving. Keep the app open.">{step || 'Starting'}<Btn onClick={() => stop.current?.abort()}>Stop</Btn></Callout>}</>};
}
/** -1, 0 or 1 when two revision names can be put in order (A and B, 3 and 12), otherwise null. */
const order = (a: string, b: string) => { const x = a.trim().toUpperCase(), y = b.trim().toUpperCase(); return /^\d+$/.test(x) && /^\d+$/.test(y) ? Math.sign(+x - +y) : /^[A-Z]$/.test(x) && /^[A-Z]$/.test(y) ? Math.sign(x.charCodeAt(0) - y.charCodeAt(0)) : null; };
const nice = (n: string) => n.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_]+/g, ' ').trim();

export function AddDocument({maker, model, type}: {maker?: string; model?: string; type?: string}) {
  const [v, setV] = useState<DocInput>({title: '', type: 'service', maker: maker || null, equipmentType: type || null, models: model ? [model] : [], docNumber: ''}), [file, setFile] = useState<File | null>(null), [rev, setRev] = useState(''), [date, setDate] = useState(''), im = useImport();
  useEffect(() => { if (maker) void getMaker(maker).then(m => { if (m?.is_sample) setV(o => o.maker === maker ? {...o, maker: null, models: []} : o); }, () => {}); }, [maker]); // a real manual is never filed under the made-up maker by default
  const set = (p: Partial<DocInput>) => setV(o => ({...o, ...p})), num = v.docNumber.trim().toLowerCase();
  const twin = useLoad(async () => num.length < 3 ? undefined : (await listDocuments({words: num, maker: v.maker ?? undefined})).find(d => d.doc_number.trim().toLowerCase() === num && d.origin === 'user'), [num, v.maker]).data;
  return <Page title="Add a document" up={model ? `#/model/${model}` : maker ? `#/maker/${maker}` : '#/docs'}>
    <form onSubmit={e => { e.preventDefault(); if (!file) return im.setError('Choose a PDF or picture first.'); im.run(v.title.trim() || file.name, o => addDocument(v, {revision: rev, pubDate: date}, file, o), r => [docRoute(r.documentId), 'Document saved on this phone.']); }}>
      <FilePick file={file} disabled={im.busy} pick={f => { setFile(f); im.setError(''); if (!v.title.trim() && !/^(image|img[_-]?\d*|photo|document|scan)$/i.test(nice(f.name))) set({title: nice(f.name)}); }} />
      <DocFields v={v} set={set} />
      {twin && <Callout kind="confirm" title="You may already have this one">{twin.title} has the same document number. If this file is another revision of it, add it there so the app can warn you about the old one.<LinkBtn to={docRoute(twin.id) + '?add=1'}>Add it as a revision of that document</LinkBtn></Callout>}
      <RevFields rev={rev} date={date} setRev={setRev} setDate={setDate} />
      <p className="muted small">This file is saved as the current revision. If you have older or newer ones as well, open the document afterwards and add them there.</p>
      {im.view}<Btn main type="submit" disabled={im.busy}>{im.busy ? 'Saving…' : 'Save document'}</Btn></form></Page>;
}
export function AddRevision({doc, revs}: {doc: DocRow; revs: RevRow[]}) {
  const cur = revs.find(r => r.state === 'current'), [file, setFile] = useState<File | null>(null), [rev, setRev] = useState(''), [date, setDate] = useState(''), [age, setAge] = useState<'' | 'new' | 'old'>(''), [sure, setSure] = useState(false), im = useImport(), now = revName(cur?.revision ?? '');
  const older = age === 'old', p = Math.min(date.trim().length, cur?.pub_date.length ?? 0), a = date.trim().slice(0, p), b = cur?.pub_date.slice(0, p) ?? '', byDate = p >= 4 && a !== b ? (a < b ? -1 : 1) : 0, byName = order(rev, cur?.revision ?? '') ?? 0, way = older ? 1 : -1;
  const odd = !age ? '' : byDate === way ? `The date you entered is ${older ? 'after' : 'before'} the date of ${now} (${cur!.pub_date}), but you chose ${older ? 'Older' : 'Newer'}.` : byName === way ? `${revName(rev)} normally comes ${older ? 'after' : 'before'} ${now}, but you chose ${older ? 'Older' : 'Newer'}.` : '';
  return <Page title="Add a revision" sub={doc.title} up={docRoute(doc.id)}>
    <form onSubmit={e => { e.preventDefault(); if (!file) return im.setError('Choose a PDF or picture first.'); if (!age) return im.setError(`Say whether this file is newer or older than ${now}.`); if (odd && !sure) return im.setError('Check newer or older, then tick the box to confirm it.');
      im.run(`${doc.title}, ${revName(rev)}`, o => addRevision(doc.id, {revision: rev, pubDate: date}, file, older, o), r => older ? [docRoute(doc.id, r.revisionId), 'Older revision saved. The current one has not changed.'] : [docRoute(doc.id), 'New revision saved. It is now the current one.']); }}>
      <p>Current on this phone: <b>{revName(cur?.revision ?? '')}</b>{cur?.pub_date && `, ${cur.pub_date}`}</p>
      <FilePick file={file} disabled={im.busy} pick={f => { setFile(f); im.setError(''); }} />
      <div className="field"><span>Is this file newer or older than {revName(cur?.revision ?? '')}?</span><Seg label="Newer or older" value={age} onPick={v => { setAge(v); setSure(false); }} options={[['new', 'Newer'], ['old', 'Older']]} /><small>{!age ? 'This decides which one the app treats as current.' : older ? 'It is saved as superseded, with a warning on every page. The current revision does not change.' : `It becomes the current revision. ${revName(cur?.revision ?? '')} is kept and marked superseded.`}</small></div>
      <RevFields rev={rev} date={date} setRev={setRev} setDate={setDate} />
      {odd && <Callout kind="confirm" title="Check newer or older">{odd}<label className="tick"><input type="checkbox" checked={sure} onChange={e => setSure(e.target.checked)} /><span>I checked. {older ? 'It is older.' : 'It is newer, and replaces ' + now + '.'}</span></label></Callout>}
      {im.view}<Btn main type="submit" disabled={im.busy}>{im.busy ? 'Saving…' : 'Save revision'}</Btn></form></Page>;
}
export function EditDocument({doc, revs, models}: {doc: DocRow; revs: RevRow[]; models: string[]}) {
  const [v, setV] = useState<DocInput>({title: doc.title, type: doc.doc_type, maker: doc.manufacturer_id, equipmentType: doc.equipment_type_id, models, docNumber: doc.doc_number}), [r, setR] = useState(revs.map(x => ({id: x.id, revision: x.revision, pubDate: x.pub_date, state: x.state}))), s = useSaving(), ui = useUi();
  const fix = (id: string, p: {revision?: string; pubDate?: string}) => setR(o => o.map(x => x.id === id ? {...x, ...p} : x));
  return <Page title="Edit details" sub={doc.title} up={docRoute(doc.id)}><form onSubmit={e => { e.preventDefault(); s.save(async () => { await editDocument(doc.id, v, r); ui.toast('Details saved.'); go(docRoute(doc.id), true); }); }}>
    <DocFields v={v} set={p => setV(o => ({...o, ...p}))} />
    {r.map(x => <section key={x.id}><h2>{x.state === 'current' ? 'Current revision' : 'Superseded revision'}</h2><RevFields rev={x.revision} date={x.pubDate} setRev={n => fix(x.id, {revision: n})} setDate={n => fix(x.id, {pubDate: n})} /></section>)}
    <Failed text={s.error} /><Btn main type="submit" disabled={s.busy}>Save details</Btn></form></Page>;
}
export const NoDocs = ({who, to}: {who: string; to: string}) => <><Empty><p><b>No documents for {who} on this phone yet.</b></p><p>The app does not come with makers’ manuals and will not guess at their figures. Get the manual from the maker, their rep or the plant office, save it to this phone, then add it here. PDF, PNG and JPG files work.</p></Empty><LinkBtn main to={to}>Add a document</LinkBtn></>;
