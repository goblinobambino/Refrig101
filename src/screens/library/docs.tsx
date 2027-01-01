/** The document library, the add form and one document with its viewer. */
import {useEffect, useRef, useState} from 'react';
import {DOC_TYPES} from '../../db/types';
import {deleteDocument, deleteRevision, docRoute, documentModels, getDocument, listDocuments, listEquipmentTypes, listMakers, listModels, listRevisions, makeCurrent, rereadWords, revisionFile, revName, type RevRow} from '../../db/documents';
import {Btn, Callout, Empty, Page, Pair, Pick, Row, Section, useUi} from '../../ui/kit';
import {fileSize} from '../../ui/format';
import {go, useRoute} from '../../ui/router';
import {SaveBar, TrackView} from '../shared';
import {AddDocument, AddRevision, EditDocument} from './forms';
import {Missing} from './makers';
import {DocList, Facts, Failed, LinkBtn, plural, Sure, useLoad} from './parts';
import {SpecLinks, useAddFromPage} from './specs';
import {specsFrom} from '../../db/specs';
import {Viewer} from './viewer';

/** The list as last filtered, so Back from a document returns to it. */
let list = '#/docs';
export function DocsPage() {
  const {q} = useRoute(), g = (k: string) => q.get(k) ?? '';
  const add = q.has('add'), was = useRef(add); useEffect(() => { if (was.current !== add) scrollTo(0, 0); was.current = add; }, [add]);
  return add ? <AddDocument key={q.toString()} maker={g('maker')} model={g('model')} type={g('type')} /> : <Library />;
}
function Library() {
  const {q, raw} = useRoute(), g = (k: string) => q.get(k) ?? '', maker = g('maker'), type = g('type'), model = g('model'), kind = g('kind'), [words, setWords] = useState(g('q'));
  const lists = useLoad(async () => ({makers: await listMakers(), types: await listEquipmentTypes(), models: await listModels()}), []).data, {data: docs, error} = useLoad(() => listDocuments({maker, equipmentType: type, model, type: kind, words}), [maker, type, model, kind, words]);
  const kept = useLoad(async () => navigator.storage?.persisted?.() ?? true, []).data;
  useEffect(() => { list = raw; }, [raw]); // filters live in the address
  const put = (p: Record<string, string>) => { const n = new URLSearchParams({maker, type, model, kind, q: words, ...p}); for (const [k, v] of [...n]) if (!v) n.delete(k); go('#/docs' + (n.size ? '?' + n : ''), true); };
  useEffect(() => { const t = setTimeout(() => { if (words !== g('q')) put({q: words}); }, 400); return () => clearTimeout(t); }, [words]);
  const fits = (id: string, m: string, t: string) => { const x = lists?.models.find(y => y.id === id); return !!x && (!m || x.manufacturer_id === m) && (!t || x.equipment_type_id === t); };
  const models = (lists?.models ?? []).filter(m => fits(m.id, maker, type)), any = !!(maker || type || model || kind || words.trim());
  return <Page title="Documents" up="#/" sub="Manuals, drawings and bulletins stored on this phone."><Failed text={error} />{kept === false && !!docs?.some(d => d.origin === 'user') && <Callout kind="confirm" title="Keep a backup">This phone has not agreed to protect the app’s storage, so it could clear your documents if space runs low. Make a backup in <a href="#/settings">Settings</a>.</Callout>}
    <LinkBtn main to={`#/docs?add=1${maker ? '&maker=' + encodeURIComponent(maker) : ''}`}>Add a document</LinkBtn>
    <label className="field"><span>Words in the title or document number</span><input type="search" value={words} autoComplete="off" onChange={e => setWords(e.target.value)} /></label>
    <Pair><Pick label="Maker" value={maker} none="All makers" options={(lists?.makers ?? []).map(m => [m.id, m.name])} onChange={v => put({maker: v, model: fits(model, v, type) ? model : ''})} />
    <Pick label="Equipment type" value={type} none="All types" options={(lists?.types ?? []).map(t => [t.id, t.name])} onChange={v => put({type: v, model: fits(model, maker, v) ? model : ''})} /></Pair>
    <Pair><Pick label="Model" value={model} none="All models" options={models.map(m => [m.id, maker ? m.model : `${m.model} · ${m.maker}`])} onChange={v => put({model: v})} />
    <Pick label="Document type" value={kind} none="All types" options={Object.entries(DOC_TYPES)} onChange={v => put({kind: v})} /></Pair>
    {any && <Btn onClick={() => { setWords(''); go('#/docs', true); }}>Clear filters</Btn>}
    {docs && <><p className="muted" role="status">{plural(docs.length, 'document')}{any ? ' match' + (docs.length === 1 ? 'es' : '') : ''}</p><DocList docs={docs} />{!docs.length && <Empty>{any ? 'No document matches all of those together. Clear one and try again.' : 'No documents yet. Add a PDF or picture from this phone.'}</Empty>}
      <p className="muted small">To find words inside a manual, use <a href={'#/search' + (words.trim() ? '?q=' + encodeURIComponent(words.trim()) : '')}>Search</a>.</p></>}</Page>;
}

export function DocPage({id}: {id: string}) {
  const {q} = useRoute(), ui = useUi(), addFrom = useAddFromPage(), {data, error, reload} = useLoad(async () => ({id, doc: await getDocument(id), revs: await listRevisions(id), models: await documentModels(id), specs: await specsFrom(id)}), [id, q.has('add'), q.has('edit')]);
  const at = [id, q.has('add'), q.has('edit'), q.get('rev') ?? data?.revs.find(r => r.state === 'current')?.id ?? ''].join(), was = useRef('');
  useEffect(() => { if (!data) return; if (was.current && was.current !== at) scrollTo(0, 0); was.current = at; }, [at, !data]); // same address path, but a different thing to read. Turning a page does not count.
  if (!data || data.id !== id) return <Page title="Document" up={list}><Failed text={error} /></Page>; const {doc, revs, models, specs} = data; if (!doc) return <Missing title="Document" up={list} what="This document" />;
  if (q.has('add') && doc.origin === 'user') return <AddRevision doc={doc} revs={revs} />; if (q.has('edit') && doc.origin === 'user') return <EditDocument doc={doc} revs={revs} models={models.map(m => m.id)} />;
  const cur = revs.find(r => r.state === 'current'), asked = q.get('rev'), rev = asked ? revs.find(r => r.id === asked) : cur, page = Math.max(1, Math.floor(+(q.get('page') ?? 1)) || 1), old = rev?.state === 'superseded', mine = doc.origin === 'user';
  const words = (r: RevRow) => r.text_state === 'no-text' ? 'No. This file is a picture or a scan with no words in it. You can find it by its title, maker, model or document number, but not by words inside it.' : r.text_state === 'none' ? 'Not yet' : r.pages && r.text_pages < r.pages ? `Partly. ${r.text_pages} of ${r.pages} pages have words in them.${r.pages - r.text_pages > r.unread_pages ? ` ${r.unread_pages ? plural(r.pages - r.text_pages - r.unread_pages, 'page is', 'pages are') + ' blank or pictures' : 'The rest are blank or pictures'}.` : ''}` : 'Yes, every page';
  return <Page title={doc.title} up={list} sub={[DOC_TYPES[doc.doc_type], rev && revName(rev.revision)].filter(Boolean).join(' · ')}><TrackView refId={'doc:' + id} />
    {!!doc.is_sample && <Callout kind="sample" title="Sample">Not a real manual. It shows how documents work.</Callout>}
    {!rev ? <Callout kind="warn" title="That revision is not on this phone">{cur ? 'It may have been replaced.' : 'This document has no file.'}{cur && <LinkBtn to={docRoute(id)}>Open the current revision</LinkBtn>}</Callout>
      : <Viewer id={rev.id} load={() => revisionFile(rev)} mime={rev.mime} name={`${doc.title}, ${revName(rev.revision)}`} page={page} onPage={n => go(docRoute(id, rev.id, n), true)} onAddSpec={doc.is_sample ? undefined : n => { void addFrom(id, rev.id, n, reload); }}
          old={old ? {text: cur ? `${revName(rev.revision)} was replaced by ${revName(cur.revision)}.` : `${revName(rev.revision)} is out of date.`, to: docRoute(id, cur?.id), label: `Open the current revision${cur?.revision ? ' (' + revName(cur.revision) + ')' : ''}`} : null} />}
    <SaveBar refId={'doc:' + id} title={doc.title} />
    <Section title="Details"><Facts rows={[['Maker', doc.maker && <a href={`#/maker/${encodeURIComponent(doc.manufacturer_id!)}`}>{doc.maker}</a>], ['Equipment type', doc.equipment_type], ['Models', models.length ? models.map(m => <span key={m.id} style={{display: 'block'}}><a href={`#/model/${encodeURIComponent(m.id)}`}>{m.model}</a></span>) : ''], ['Document number', doc.doc_number],
      ...(rev ? [['Revision', `${revName(rev.revision)}, ${old ? 'superseded' : 'current'}`], ['Publication date', rev.pub_date || 'Not recorded'], ['Pages', rev.pages ?? ''], ['Words searchable', words(rev)], ['File', rev.file_name ? `${rev.file_name}, ${fileSize(rev.size ?? 0)}` : ''], ['Added', mine ? rev.added_at.slice(0, 10) : '']] as [string, any][] : [])]} /></Section>
    {!!rev?.unread_pages && <Callout kind="confirm" title="Not every page can be searched">The words on {plural(rev.unread_pages, 'page')} could not be read when this was added, so search does not find them.<Btn onClick={() => ui.open(<Sure title="Read the words again?" yes="Read again" plain run={async () => { await rereadWords(rev.id); ui.close(); reload(); ui.toast('Done. More pages can be searched now.'); }}><p>The document itself does not change.</p></Sure>)}>Try reading them again</Btn></Callout>}
    <SpecLinks specs={specs} />
    <Section title="Revisions">{revs.map(r => <Row key={r.id} to={docRoute(id, r.id)} title={revName(r.revision)} sub={[r.state === 'current' ? 'Current' : 'Superseded, do not work from this', r.pub_date, r.id === rev?.id ? 'open now' : ''].filter(Boolean).join(' · ')} />)}
      {mine && <LinkBtn to={docRoute(id) + '?add=1'}>Add a revision</LinkBtn>}
      {mine && old && <Btn onClick={() => ui.open(<Sure title={`Make ${revName(rev!.revision)} the current revision?`} yes={`Make ${revName(rev!.revision)} current`} run={async () => { await makeCurrent(id, rev!.id); ui.close(); reload(); ui.toast(`${revName(rev!.revision)} is now current.`); }}><p>Only do this if the wrong one was marked current. {cur && `${revName(cur.revision)} will be marked superseded.`}</p></Sure>)}>This one should be current</Btn>}
      {mine && old && <Btn danger onClick={() => ui.open(<Sure title={`Delete ${revName(rev!.revision)}?`} yes="Delete this revision" run={async () => { await deleteRevision(id, rev!.id); ui.close(); go(docRoute(id), true); reload(); ui.toast('Revision deleted.'); }}><p>Only this old revision and its file are removed from this phone. {cur && `${revName(cur.revision)} stays.`} This cannot be undone.</p></Sure>)}>Delete this revision</Btn>}</Section>
    {mine ? <Section title="Change"><LinkBtn to={docRoute(id) + '?edit=1'}>Edit details</LinkBtn><Btn danger onClick={() => ui.open(<Sure title="Delete this document?" yes="Delete document" run={async () => { await deleteDocument(id); ui.close(); ui.toast('Document deleted.'); go(list, true); }}><p><b>{doc.title}</b> and {revs.length === 1 ? 'its file' : `all ${revs.length} revisions`} will be removed from this phone. This cannot be undone.</p><p>Notes you wrote about it are kept in Saved. Anything you checked against it keeps the title, page and date you recorded.</p>{specs.length > 0 && <p>{plural(specs.length, 'spec')} taken from it {specs.length === 1 ? 'stays' : 'stay'} on the model’s page, with this title, revision and page as text.</p>}</Sure>)}>Delete document</Btn></Section>
      : <p className="muted small">This sample comes with the app and cannot be changed or deleted.</p>}</Page>;
}
