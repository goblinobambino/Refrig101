import {Btn, Empty, Page, Pair, Row, Seg, useUi} from '../ui/kit';
import {go, useRoute} from '../ui/router';
import {clearRecents, deleteNote, favourites, notes, recents, toggleFavourite, type Item} from '../db/repo';
import {ItemRow} from './Home';
import {niceDate, NoteSheet, useBoot, useLive} from './shared';

type Tab = 'favourites' | 'notes' | 'recent';
export function SavedPage() {
  const route = useRoute(), {db} = useBoot(), ui = useUi(), asked = route.q.get('tab') as Tab, tab: Tab = ['notes', 'recent'].includes(asked) ? asked : 'favourites';
  const {data} = useLive(async () => db ? {fav: await favourites(), notes: await notes(), recent: await recents()} : null, [db]);
  const fail = () => ui.toast('That could not be saved.');
  return <Page title="Saved">
    <Seg label="What to show" value={tab} options={[['favourites', 'Favourites'], ['notes', 'Notes'], ['recent', 'Recent']]} onPick={t => go(t === 'favourites' ? '#/saved' : `#/saved?tab=${t}`, true)} />
    {!db && <Empty>Favourites and notes are off because the app could not open its storage.</Empty>}
    {data && tab === 'favourites' && (data.fav.length ? data.fav.map(i => <div className="with-x" key={i.ref}>{i.missing ? <div className="row"><span className="row-t">{i.title}<small>{i.sub}</small></span></div> : <ItemRow i={i} />}<X label={`Remove ${i.title} from favourites`} onClick={() => { toggleFavourite(i.ref).then(() => ui.toast('Removed from favourites.'), fail); }} /></div>) : <Empty>No favourites yet. Open any page and tap Add favourite.</Empty>)}
    {data && tab === 'notes' && <><Btn main onClick={() => ui.open(<NoteSheet refId="" title="A note on its own" />)}>New note</Btn>
      {data.notes.length ? data.notes.map(n => <div className="note" key={n.id}><p>{n.body}</p><p className="small muted">{n.on && !n.on.missing ? <a href={n.on.route}>{n.on.title}</a> : n.ref ? 'About something no longer in the app' : 'On its own'} · {niceDate(n.updated_at)}</p><Pair><Btn onClick={() => ui.open(<NoteSheet refId={n.ref} title={n.on?.title ?? ''} note={n} />)}>Edit</Btn><Btn danger onClick={() => ui.open(<Sure title="Delete this note?" yes="Delete note" run={() => { deleteNote(n.id).then(() => ui.toast('Note deleted.'), fail); }}><p className="small">{n.body.slice(0, 200)}</p></Sure>)}>Delete</Btn></Pair></div>) : <Empty>No notes yet. Add one here, or on any page.</Empty>}</>}
    {data && tab === 'recent' && (data.recent.length ? <>{data.recent.map((i: Item) => <ItemRow key={i.ref} i={i} />)}<Btn onClick={() => { clearRecents().then(() => ui.toast('Recent list cleared.'), fail); }}>Clear this list</Btn></> : <Empty>Pages you open show up here.</Empty>)}
    {db && <Row to="#/settings" title="Back up what you saved" sub="Favourites, notes, checks and documents live only on this phone." />}
  </Page>;
}
const X = ({label, onClick}: {label: string; onClick: () => void}) => <button className="x" aria-label={label} onClick={onClick}>×</button>;
export function Sure({title, yes, run, children}: {title: string; yes: string; run: () => void; children?: React.ReactNode}) { const ui = useUi(); return <><h2>{title}</h2>{children}<Pair><Btn onClick={ui.close}>Cancel</Btn><Btn danger onClick={() => { ui.close(); run(); }}>{yes}</Btn></Pair></>; }
