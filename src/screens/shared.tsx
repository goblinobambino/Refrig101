/** Pieces every screen uses that need the database: saving, notes, history, and the check on a single claim. */
import {createContext, useCallback, useContext, useEffect, useState, type ReactNode} from 'react';
import {Btn, Callout, Pair, Pick, SampleTag, StatusBadge, Text, useUi} from '../ui/kit';
import {all, today, type OpenState} from '../db/client';
import {block, checkProblem, isFavourite, noteFor, onChange, revName, saveCheck, saveNote, toggleFavourite, trackView, undoCheck, type Block, type BlockSource, type Check, type Note} from '../db/repo';
import type {Claim, Status} from '../db/types';

// ---- is the database there?
export type Boot = {/** the database is open */ db: boolean; /** and it keeps what is saved */ keeps: boolean; why: string; open?: OpenState; /** the content could not be installed */ content: string};
export const BootCtx = createContext<Boot>({db: true, keeps: true, why: '', content: ''});
export const useBoot = () => useContext(BootCtx);

/** Runs a database read and runs it again whenever something is saved. */
export function useLive<T>(read: () => Promise<T>, deps: unknown[]): {data?: T; error?: string} {
  const [r, setR] = useState<{data?: T; error?: string}>({}), f = useCallback(read, deps); // eslint-disable-line
  useEffect(() => { let on = true; const go = () => { f().then(data => on && setR({data}), e => { if (on) setR(o => ({...o, error: String((e as Error).message ?? e)})); }); }; go(); const off = onChange(go); return () => { on = false; off(); }; }, [f]);
  return r;
}
export const niceDate = (iso: string) => { const d = new Date(/^\d{4}-\d\d-\d\d$/.test(iso) ? iso + 'T12:00' : iso); return Number.isNaN(+d) ? iso : d.toLocaleDateString('en-CA', {year: 'numeric', month: 'short', day: 'numeric'}); };
/** What kind of statement it is. Text with no source behind it is never called a fact outright. */
export const claimName = (c: Claim, backed: boolean) => c === 'fact' && !backed ? 'Meant as a fact, not backed by a source' : CLAIMS[c][0];
export const CLAIMS: Record<Claim, [name: string, meaning: string]> = {fact: ['Stated as fact', 'States how something is. It needs a source behind it.'], explanation: ['Engineering explanation', 'Reasoning about why it works that way. Not a specification.'], hypothesis: ['Possible cause', 'Something to test on the equipment, not a finding.']};

// ---- favourite and note
export function NoteSheet({refId, title, note}: {refId: string; title: string; note?: Note}) {
  const ui = useUi(), [body, setBody] = useState(note?.body ?? ''), save = async (b: string) => { try { await saveNote({id: note?.id, ref: refId, body: b}); ui.close(); ui.toast(b.trim() ? 'Note saved.' : 'Note removed.'); } catch { ui.toast('The note could not be saved.'); } };
  return <><h2>{note ? 'Edit note' : 'New note'}</h2><p className="small muted">{title}</p><Text label="Note" area value={body} onChange={setBody} /><Pair><Btn onClick={ui.close}>Cancel</Btn><Btn main disabled={!body.trim() && !note} onClick={() => save(body)}>Save note</Btn></Pair>{note && <Btn danger onClick={() => save('')}>Delete note</Btn>}</>;
}
export function SaveBar({refId, title}: {refId: string; title: string}) {
  const ui = useUi(), boot = useBoot(), {data} = useLive(async () => boot.db ? {fav: await isFavourite(refId), note: await noteFor(refId)} : null, [refId, boot.db]);
  if (!boot.db) return <p className="small muted">Favourites and notes are off because the app could not open its storage.</p>;
  const fav = !!data?.fav, note = data?.note;
  return <div className="savebar"><Pair><Btn aria-pressed={fav} onClick={() => { toggleFavourite(refId).then(on => ui.toast(on ? 'Added to favourites.' : 'Removed from favourites.'), () => ui.toast('That could not be saved.')); }}><Star on={fav} />{fav ? 'Saved' : 'Favourite'}</Btn><Btn onClick={() => ui.open(<NoteSheet refId={refId} title={title} note={note} />)}>{note ? 'Edit note' : 'Add note'}</Btn></Pair>
    {note && <div className="note"><b>Your note</b><p>{note.body}</p></div>}</div>;
}
const Star = ({on}: {on: boolean}) => <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{width: 22, height: 22, fill: on ? 'currentColor' : 'none'}}><path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z" /></svg>;
/** Records that a page was looked at. Draws nothing. */
export function TrackView({refId}: {refId: string}) { const {db} = useBoot(); useEffect(() => { if (!db) return; const t = setTimeout(() => { trackView(refId).catch(() => {}); }, 400); return () => clearTimeout(t); }, [refId, db]); return null; }

const MEANS: [Status, string][] = [['verified', 'You checked it against a source and recorded the page and the date.'], ['unverified', 'It has not been checked by a person. Confirm it before relying on it.'], ['insufficient', 'There is no source, or not enough to go on.'], ['outdated', 'It has been replaced or is known to be out of date.']];
/** What the marks beside a title mean. */
export const MarkList = () => <>{MEANS.map(([s, m]) => <p key={s} className="small"><StatusBadge s={s} legend /> {m}</p>)}<p className="small"><SampleTag /> Placeholder text that shows how a page works. Do not work from it.</p></>;
export const Marks = () => <details><summary>What the marks mean</summary><MarkList /></details>;

// ---- the check on one claim
export const SourceLine = ({s}: {s: Pick<BlockSource, 'title' | 'publisher' | 'doc_number' | 'revision' | 'pub_date' | 'how_read' | 'url' | 'locator'>}) => <div className="src"><p><b>{s.title}</b></p><p>{[s.publisher, s.doc_number, s.revision, s.pub_date].filter(Boolean).join(' · ')}</p><p>{s.locator ? `Page or section: ${s.locator}` : 'No page or section recorded'}</p>{s.how_read && <p>{cap(s.how_read)}</p>}{/^https?:/.test(s.url) && <p><a href={s.url} target="_blank" rel="noreferrer">Open the source (needs internet)</a></p>}</div>;
const CheckedBy = ({b}: {b: Block}) => b.verified_on && !b.check_lapsed ? <p className="small">{b.status === 'verified' ? <>You checked this on {niceDate(b.verified_on)} against <b>{b.v_title}</b>{[b.v_doc, b.v_rev && revName(b.v_rev)].filter(Boolean).map(x => ', ' + x)}, {b.v_locator}.{b.v_applies && ` Applies to: ${b.v_applies}.`}</> : <>You marked this on {niceDate(b.verified_on)}.</>}{b.v_note && ` ${b.v_note}`}</p> : null;
const bare = (note: string) => note.replace(/\s*Not yet checked by a person\.?/, ''), cap = (s: string) => s && s[0].toUpperCase() + s.slice(1);
/** `quiet` leaves out the note on how it was gathered, for pages that already say it at the top. */
export function Verify({blockId, quiet}: {blockId: string; quiet?: boolean}) {
  const ui = useUi(), boot = useBoot(), {data, error} = useLive(() => boot.db ? block(blockId) : Promise.resolve(null), [blockId, boot.db]);
  if (boot.content) return <div className="check"><StatusBadge s="unverified" /><p className="small muted">The app’s content did not update, so checks cannot be shown or made until it does.</p></div>;
  if (!boot.db || error || data === null) return <div className="check"><StatusBadge s="unverified" /><p className="small muted">Its record could not be opened, so treat it as not checked.</p></div>; if (!data) return null; const {b, sources} = data;
  return <div className="check"><div className="check-top"><StatusBadge s={b.status} /><button className="linkbtn" onClick={() => ui.open(<CheckSheet b={b} sources={sources} />)}>{sources.length ? `Sources (${sources.length}) and checking` : 'Check this'}</button></div>
    {b.check_lapsed ? <p className="small"><b>This changed after you checked it, so your check no longer counts.</b> Check it again.</p> : <CheckedBy b={b} />}{!b.verified_on || b.check_lapsed ? !quiet && b.status_note && <p className="small muted">{b.status_note}</p> : null}</div>;
}
type Doc = {id: string; title: string; doc_number: string; revision: string | null; pub_date: string | null; maker: string | null};
function CheckSheet({b, sources}: {b: Block; sources: BlockSource[]}) {
  const ui = useUi(), [form, setForm] = useState(false), [c, setC] = useState<Check>({status: 'verified', date: today(), seenHash: b.content_hash}), [from, setFrom] = useState(''), [docs, setDocs] = useState<Doc[]>([]), [err, setErr] = useState('');
  useEffect(() => { all<Doc>("SELECT d.id,d.title,d.doc_number,r.revision,r.pub_date,m.name AS maker FROM document d LEFT JOIN document_revision r ON r.document_id=d.id AND r.state='current' LEFT JOIN manufacturer m ON m.id=d.manufacturer_id WHERE d.is_sample=0 ORDER BY d.title").then(setDocs, () => {}); }, []);
  const up = (p: Partial<Check>) => { setErr(''); setC(o => ({...o, ...p})); };
  const pick = (v: string) => { setFrom(v); const s = sources.find(x => 's:' + x.id === v), d = docs.find(x => 'd:' + x.id === v), locator = !from && c.locator ? c.locator : s?.locator ?? ''; // a page number never carries over from one source to another
    up(s ? {title: s.title, publisher: s.publisher, docNumber: s.doc_number, revision: s.revision, pubDate: s.pub_date, locator, documentId: null} : d ? {title: d.title, publisher: d.maker ?? '', docNumber: d.doc_number, revision: d.revision ?? '', pubDate: d.pub_date ?? '', locator, documentId: d.id} : {title: '', publisher: '', docNumber: '', revision: '', pubDate: '', locator, documentId: null}); };
  const save = async (x: Check, done: string) => { const bad = checkProblem(x); if (bad) return setErr(bad); try { await saveCheck(b.id, x); ui.close(); ui.toast(done); } catch (e) { setErr((e as Error).message); } };
  const undo = async () => { try { await undoCheck(b.id); ui.close(); ui.toast('Your last check was removed.'); } catch { ui.toast('That could not be saved.'); } };
  const f = (k: keyof Check, label: string, o: {required?: boolean; hint?: string; type?: string} = {}) => <Text key={k} label={label} value={String(c[k] ?? '')} onChange={v => up({[k]: v})} {...o} />;
  const claim = <><p className="small muted">{claimName(b.claim, sources.length > 0 || b.status === 'verified')}. {CLAIMS[b.claim][1]}</p><Prose text={b.body} /></>;
  if (form) return <><h2>I checked this against a source</h2>{claim}
    {(sources.length > 0 || docs.length > 0) && <Pick label="Fill in from" value={from} none="Type it myself" options={[...sources.map((s): [string, string] => ['s:' + s.id, s.title]), ...docs.map((d): [string, string] => ['d:' + d.id, `My library: ${d.title}`])]} onChange={pick} />}
    {f('title', 'Source title', {required: true})}{f('locator', 'Page or section', {required: true, hint: 'Where someone else would find it'})}{f('docNumber', 'Document number')}{f('publisher', 'Publisher or maker')}{f('revision', 'Revision or edition')}{f('pubDate', 'Publication date')}{f('appliesTo', 'Applies to', {hint: 'Equipment, model or service it was checked for'})}{f('date', 'Date checked', {required: true, type: 'date'})}{f('note', 'Note')}
    {err && <Callout kind="warn">{err}</Callout>}<Pair><Btn onClick={() => setForm(false)}>Back</Btn><Btn main onClick={() => save(c, 'Marked verified.')}>Save as verified</Btn></Pair></>;
  return <><h2>Sources and checking</h2><StatusBadge s={b.status} />{claim}{b.status_note && <p className="small">{b.status === 'verified' ? bare(b.status_note) : b.status_note}</p>}<CheckedBy b={b} />{!!b.check_lapsed && <p className="small"><b>This changed after you checked it, so your check no longer counts.</b></p>}
    {sources.length ? <><h3>Sources</h3>{sources.map(s => <SourceLine key={s.id} s={s} />)}</> : <p className="small">No source is attached to this.</p>}
    <h3>Your check</h3><p className="small">Only you can mark something verified. You need the source title, the page or section, and the date.</p>
    <Btn main onClick={() => setForm(true)}>I checked this against a source</Btn><Pair><Btn onClick={() => save({...c, status: 'insufficient'}, 'Marked as insufficient information.')}>Not enough information</Btn><Btn onClick={() => save({...c, status: 'outdated'}, 'Marked outdated.')}>Out of date</Btn></Pair>
    {b.verification_id && <Btn danger onClick={undo}>Undo my last check</Btn>}{err && <Callout kind="warn">{err}</Callout>}<Btn onClick={ui.close}>Close</Btn></>;
}
/** Plain text with blank lines between paragraphs and "- " lists. Never treated as code. */
export const Prose = ({text}: {text: string}): ReactNode => text.split(/\n{2,}/).map((p, i) => { const l = p.split('\n'); return l.every(x => /^- /.test(x)) ? <ul key={i}>{l.map((x, k) => <li key={k}>{x.slice(2)}</li>)}</ul> : <p key={i} style={{whiteSpace: 'pre-line'}}>{p}</p>; });
