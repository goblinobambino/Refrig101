/** Spec values: the list on a model page, and the form for adding and changing one. */
import {useEffect, useState} from 'react';
import {docRoute, documentModels, getDocument, listDocuments, listModels, listRevisions, revName, type DocRow, type ModelRow} from '../../db/documents';
import {addSpec, deleteSpec, editSpec, groupSpecs, listSpecs, type SpecRow, type SpecSource} from '../../db/specs';
import {Btn, Callout, Empty, Pick, Row, Section, Seg, StatusBadge, Text, useUi} from '../../ui/kit';
import {useRoute} from '../../ui/router';
import {useLive, Verify} from '../shared';
import {ModelForm} from './forms';
import {Failed, LinkBtn, plural, Sure, useLoad, useSaving} from './parts';
import './library.css';

const COPY = 'Copy figures exactly from the maker’s document for this model and revision.';
/** For text that must stay as typed: the phone is told not to correct, capitalize or complete it. */
const Exact = ({label, value, onChange, hint, required, mode}: {label: string; value: string; onChange: (v: string) => void; hint?: string; required?: boolean; mode?: 'numeric'}) => <label className="field"><span>{label}{required && ' (needed)'}</span><input type="text" inputMode={mode} value={value} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} onChange={e => onChange(e.target.value)} />{hint && <small>{hint}</small>}</label>;
const cite = (s: Pick<SpecRow, 'source' | 'publisher' | 'doc_number' | 'source_revision' | 'pub_date'>) => [s.source, s.publisher, s.doc_number, s.source_revision && revName(s.source_revision), s.pub_date].filter(Boolean).join(', ');

type Maker = {id: string; name: string};
type Typed = {title: string; publisher: string; docNumber: string; revision: string; pubDate: string; locator: string};
/** The page being read when the form was opened from a document. */
export type FromPage = {doc: DocRow; revisionId: string; revision: string; old: boolean; page: number};
/** `model` when it is opened from a model page, `from` when it is opened from a document, `spec` to change one. */
export function SpecForm({model, from, spec, done}: {model?: {id: string; name: string; maker: Maker}; from?: FromPage; spec?: SpecRow; done: (say: string) => void}) {
  const s = useSaving(), ui = useUi(), [v, setV] = useState({name: spec?.name ?? '', value: spec?.value ?? '', unit: spec?.unit ?? '', conditions: spec?.conditions ?? ''}), up = (p: Partial<typeof v>) => setV(o => ({...o, ...p}));
  const [to, setTo] = useState(model?.id ?? ''), [adding, setAdding] = useState(false), [keep, setKeep] = useState(!!spec), [kind, setKind] = useState<'document' | 'typed'>('document'), [docId, setDocId] = useState(from?.doc.id ?? ''), [revId, setRevId] = useState(from?.revisionId ?? ''), [page, setPage] = useState(from ? String(from.page) : ''), [t, setT] = useState<Typed>({title: '', publisher: '', docNumber: '', revision: '', pubDate: '', locator: ''}), type = (k: keyof Typed) => (x: string) => setT(o => ({...o, [k]: x}));
  const maker = model?.maker.id, docs = useLoad(async () => maker ? (await listDocuments()).filter(d => !d.is_sample && (!d.manufacturer_id || d.manufacturer_id === maker)) : [], [maker]).data, linked = useLoad(async () => new Set(model ? (await listDocuments({model: model.id})).map(d => d.id) : []), [model?.id]).data, revs = useLoad(async () => docId && !from ? listRevisions(docId) : [], [docId]).data?.filter(r => r.document_id === docId) ?? [];
  const models = useLoad(async () => { if (!from) return null; const own = from.doc.manufacturer_id, covers = new Set((await documentModels(from.doc.id)).map(m => m.id)), list = (await listModels(own ?? undefined)).filter(m => !m.is_sample); return {covers, list: [...list].sort((a, b) => +covers.has(b.id) - +covers.has(a.id))}; }, [from?.doc.id]);
  useEffect(() => { const c = models.data; if (c?.covers.size === 1 && !to) setTo([...c.covers][0]); }, [models.data]); // the document is for one model only, so there is nothing to choose
  useEffect(() => { if (docs && !docs.length) setKind('typed'); }, [docs]);
  useEffect(() => { if (revs.length && !revs.some(r => r.id === revId)) setRevId(revs.find(r => r.state === 'current')?.id ?? revs[0].id); }, [revs]);
  const rev = revs.find(r => r.id === revId), own = from?.doc.manufacturer_id ? {id: from.doc.manufacturer_id, name: from.doc.maker!} : null, name = (m: ModelRow) => own ? m.model : `${m.model} · ${m.maker}`, unlinked = from ? !!to && !!models.data && !models.data.covers.has(to) : !keep && kind === 'document' && !!docId && !!linked && !linked.has(docId);
  const save = () => s.save(async () => {
    const source: SpecSource | undefined = keep ? undefined : from || kind === 'document' ? {kind: 'document', revisionId: from ? revId : rev?.id ?? '', page: /^\d+$/.test(page.trim()) ? +page : 0} : {kind: 'typed', ...t};
    if (spec) { await editSpec(spec.id, v, source); done('Spec changed.'); } else { await addSpec(to, v, source!); done('Spec saved as unverified. Check it against the page.'); } });
  if (adding && own) return <><ModelForm maker={own} equipmentType={from?.doc.equipment_type_id ?? ''} done={id => { models.reload(); setTo(id); setAdding(false); }} /><Btn onClick={() => setAdding(false)}>Back to the spec</Btn></>;
  return <form onSubmit={e => { e.preventDefault(); void save(); }}><h2>{spec ? 'Change this spec' : 'Add a spec'}</h2>{model && <p className="sub">{model.maker.name} {model.name}</p>}<p>{COPY}</p>
    {from && <><Callout kind="info" title="From this page">{[from.doc.title, from.doc.doc_number, revName(from.revision)].filter(Boolean).join(', ')}. Page {from.page} of the file.</Callout>{from.old && <Callout kind="warn">This is an old revision. The spec will show as outdated.</Callout>}
      {models.data && !models.data.list.length ? <Callout kind="confirm" title="No model to put it under">{own ? `There are no models saved for ${own.name} yet.` : 'There are no models on this phone yet.'} A spec always belongs to one model.{own ? <Btn onClick={() => setAdding(true)}>Add a model</Btn> : <LinkBtn to="#/makers">Go to Makers</LinkBtn>}</Callout>
        : <><Pick label="Model (needed)" value={to} none="Choose one" options={(models.data?.list ?? []).map(m => [m.id, name(m)])} onChange={setTo} />{own && <Btn onClick={() => setAdding(true)}>Add a model not in the list</Btn>}</>}</>}
    <Exact label="Name" required value={v.name} onChange={name => up({name})} hint="What the value is, as the document names it." />
    <Exact label="Value" required value={v.value} onChange={value => up({value})} hint="Exactly as printed, with any range or plus and minus." />
    <Exact label="Unit" value={v.unit} onChange={unit => up({unit})} hint="As printed. Leave empty if there is none." />
    <Text label="Conditions" area value={v.conditions} onChange={conditions => up({conditions})} hint="Anything the document says it depends on, such as size, load, temperature or refrigerant." />
    {!from && <><h3>Where it is printed</h3>{keep && spec ? <><div className="src"><p>{cite(spec)}</p><p><b>{spec.locator}</b></p></div><Btn onClick={() => { setKeep(false); setDocId(spec.document_id ?? ''); setRevId(''); if (!spec.document_id) { setKind('typed'); setT({title: spec.source, publisher: spec.publisher, docNumber: spec.doc_number, revision: spec.source_revision, pubDate: spec.pub_date, locator: spec.locator}); } }}>Change the source</Btn></>
      : <><Seg label="Kind of source" value={kind} options={[['document', 'On this phone'], ['typed', 'Type it in']]} onPick={setKind} />
        {kind === 'document' ? docs && !docs.length ? <Empty>No document here for {model?.maker.name}. Type the source in, or add the document first.</Empty> : <>
          <Pick label="Document (needed)" value={docId} none="Choose one" onChange={d => { setDocId(d); setRevId(''); setPage(''); }} options={[...docs ?? []].sort((a, b) => +!!linked?.has(b.id) - +!!linked?.has(a.id)).map(d => [d.id, [d.title, d.doc_number].filter(Boolean).join(' · ')])} />
          {revs.length > 1 ? <Pick label="Revision" value={revId} onChange={r => { setRevId(r); setPage(''); }} options={revs.map(r => [r.id, `${revName(r.revision)}, ${r.state === 'current' ? 'current' : 'superseded'}`])} /> : rev && <p className="small">{revName(rev.revision)}, current.</p>}{rev?.state === 'superseded' && <Callout kind="warn">This is an old revision. The spec will show as outdated.</Callout>}
          <Exact label="Page" required mode="numeric" value={page} onChange={setPage} hint={`Count from the front of the file, the way the viewer here does. The number printed on the page can be different.${rev?.pages ? ` This file has ${plural(rev.pages, 'page')}.` : ''}`} /></>
        : <><Exact label="Title" required value={t.title} onChange={type('title')} hint="As printed on the cover." /><Exact label="Publisher or maker" value={t.publisher} onChange={type('publisher')} /><Exact label="Document number" value={t.docNumber} onChange={type('docNumber')} /><Exact label="Revision" value={t.revision} onChange={type('revision')} hint="Letter, number or edition, as printed. Leave empty if there is none." /><Exact label="Publication date" value={t.pubDate} onChange={type('pubDate')} hint="Year, year-month or full date: YYYY, YYYY-MM or YYYY-MM-DD." /><Exact label="Page or section" required value={t.locator} onChange={type('locator')} hint="Where someone else would find it." /></>}</>}</>}
    {unlinked && <Callout kind="confirm">This document is not marked as covering that model. Make sure it does.</Callout>}
    {s.error && <Callout kind="warn" title="Not saved yet">{s.error}</Callout>}<Btn main type="submit" disabled={s.busy}>{s.busy ? 'Saving…' : 'Save spec'}</Btn>
    {spec && <Btn danger disabled={s.busy} onClick={() => ui.open(<Sure title="Delete this spec?" yes="Delete spec" run={async () => { await deleteSpec(spec.id); ui.close(); ui.toast('Spec deleted.'); }}><p><b>{spec.name}: {spec.value} {spec.unit}</b> for {spec.maker} {spec.model}.</p><p>Any check you made on it goes too. This cannot be undone.</p></Sure>)}>Delete this spec</Btn>}<Btn disabled={s.busy} onClick={ui.close}>Cancel</Btn></form>;
}

function Spec({s, edit}: {s: SpecRow; edit: () => void}) {
  return <div className="spec" id={'spec-' + s.id}><p className="v">{s.value} {s.unit}</p>{s.conditions && <p className="cond">{s.conditions}</p>}
    {!!s.stale && <Callout kind="warn" title="Out of date">This came from {revName(s.source_revision)}. {revName(s.current_revision ?? '')} has taken over, so look it up there.<LinkBtn to={docRoute(s.document_id!)}>Open {revName(s.current_revision ?? '')}</LinkBtn></Callout>}
    <div className="src"><p>{cite(s)}</p><p><b>{s.locator}</b></p>{!!s.gone && <p><b>This document has been deleted from this phone.</b></p>}{!!s.stale && !s.revision_id && <p>That revision has been deleted from this phone.</p>}</div>
    <Verify blockId={'spec:' + s.id} quiet={!!s.stale} />
    <div className="acts">{s.revision_id && s.document_id && <LinkBtn to={docRoute(s.document_id, s.revision_id, s.page)}>Open page {s.page}</LinkBtn>}<Btn onClick={edit}>Change</Btn></div></div>;
}
export function Specs({model}: {model: ModelRow}) {
  const ui = useUi(), {q} = useRoute(), at = q.get('spec'), {data, error} = useLive(() => listSpecs(model.id), [model.id]), m = {id: model.id, name: model.model, maker: {id: model.manufacturer_id, name: model.maker}};
  const open = (spec?: SpecRow) => ui.open(<SpecForm model={m} spec={spec} done={say => { ui.close(); ui.toast(say); }} />), there = !!at && !!data?.some(s => s.id === at);
  useEffect(() => { if (there) document.getElementById('spec-' + at)?.scrollIntoView({block: 'center'}); }, [at, there]);
  return <Section title="Specs">{!model.is_sample && <p>{COPY}</p>}<Failed text={error ? 'The specs could not be read from the phone. Close the app, open it again and retry.' : ''} />
    {data && !data.length && <Empty>{model.is_sample ? 'No specs.' : `No specs saved for ${model.model}. The app does not fill in figures. Add the ones you need from its documents, each with its page.`}</Empty>}
    {!!data?.length && <p className="muted small">For {model.maker} {model.model} only. Each one comes from the source shown with it.</p>}
    {data && groupSpecs(data).map(g => <div className="specs" key={g.rows[0].id}><h3>{g.name}</h3>
      {g.clash === 'sources' && <Callout kind="confirm" title="These sources disagree">Both are kept as printed. Find out which one applies to your machine before using either.</Callout>}{g.clash === 'conditions' && <Callout kind="confirm" title="Different values for different conditions">Check which conditions match yours.</Callout>}
      <div className={g.rows.length > 1 ? 'side' : ''}>{g.rows.map(s => <Spec key={s.id} s={s} edit={() => open(s)} />)}</div></div>)}
    {!model.is_sample && <Btn onClick={() => open()}>Add a spec</Btn>}</Section>;
}
/** What was copied out of one document, on that document's page. */
export const SpecLinks = ({specs}: {specs: SpecRow[]}) => specs.length ? <Section title="Specs from this document">{specs.map(s => <Row key={s.id} to={`#/model/${encodeURIComponent(s.model_id)}?spec=${encodeURIComponent(s.id)}`} title={`${s.name}: ${s.value} ${s.unit}`} badge={<StatusBadge s={s.status} short />} sub={[`${s.maker} ${s.model}`, s.conditions, revName(s.source_revision), s.locator].filter(Boolean).join(' · ')} />)}</Section> : null;
/** Opens the form for the page on the screen. */
export function useAddFromPage() {
  const ui = useUi(); return async (docId: string, revisionId: string, page: number, done: () => void) => {
    const [doc, rev] = [await getDocument(docId), (await listRevisions(docId)).find(r => r.id === revisionId)]; if (!doc || !rev) return ui.toast('That revision is no longer on this phone.');
    ui.open(<SpecForm from={{doc, revisionId, revision: rev.revision, old: rev.state === 'superseded', page}} done={say => { ui.close(); ui.toast(say); done(); }} />); };
}
