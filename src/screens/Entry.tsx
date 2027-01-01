import {Callout, Confirm, Empty, Page, Row, SampleTag, Section, StatusBadge, Svg} from '../ui/kit';
import {entry, SECTION_NAMES, type Block} from '../db/repo';
import {FIELDS, type FieldId} from '../db/types';
import {draw} from '../domain/engine';
import {notesFor} from '../data/pack';
import {claimName, CLAIMS, niceDate, Prose, SaveBar, SourceLine, TrackView, useBoot, useLive, Verify} from './shared';

export const sketch = (id: string) => draw.drawFitting(id, undefined as never, undefined as never, v => String(v)); // no figures: letters only
export function EntryPage({id}: {id: string}) {
  const {db, content} = useBoot(), {data, error} = useLive(() => db ? entry(id) : Promise.resolve(null), [id, db]);
  if (!db || error) return <Page title="Reference" up="#/"><Callout kind="warn" title="This page could not be opened">The app could not read its storage. <a href="#/pipe">Pipe tables</a> and <a href="#/calc">calculators</a> still work.</Callout></Page>;
  if (data === undefined) return <Page title="Reference" up="#/"><p className="sub">Opening…</p></Page>;
  if (!data) return <Page title="Not found" up="#/"><Empty>That page is not in this version of the app.</Empty></Page>;
  const {e, blocks, sources, refrigerants, applies, media, revisions} = data, groups: [FieldId, Block[]][] = [], extra = notesFor(id), tool = !e.route.startsWith('#/e/');
  for (const b of blocks) { const g = groups.find(x => x[0] === b.field); if (g) g[1].push(b); else groups.push([b.field, [b]]); }
  const uniq = [...new Map(sources.map(s => [s.id + s.locator, s])).values()], backed = (b: Block) => b.status === 'verified' || sources.some(s => s.block_id === b.id), used = [...new Set(blocks.map(b => b.claim))];
  return <Page title={e.title} up={e.category_id ? `#/s/${e.section}/${e.category_id}` : `#/s/${e.section}`} sub={e.category ?? SECTION_NAMES[e.section]}>
    <TrackView refId={'entry:' + id} />
    {!!e.is_sample && <Callout kind="sample" title="Sample text"><p>Written by AI to show how a page works. It has no source behind it. Do not work from it.</p></Callout>}
    <p className="lead">{e.summary}</p>
    <p className="small"><StatusBadge s={e.status} /> <span className="muted">{content ? 'Checks cannot be shown until the app’s content updates.' : e.total ? e.checked === e.total ? 'You have checked every part of this page.' : `${e.checked} of ${e.total} parts checked by you` : 'Nothing is written here yet.'}</span></p>
    {tool && <a className="btn main" href={e.route}>{e.kind === 'table' ? 'Open the table' : 'Open the tool'}</a>}
    <SaveBar refId={'entry:' + id} title={e.title} />
    {used.length > 1 && <details className="key"><summary>What the labels mean</summary>{used.map(c => <p key={c} className="small"><b className={'claim ' + c}>{claimName(c, blocks.some(b => b.claim === c && backed(b)))}</b> {CLAIMS[c][1]}</p>)}</details>}
    {groups.map(([field, list]) => <Section key={field} title={FIELDS[field] ?? field}>{list.map(b => <div key={b.id} className={'claimbox ' + b.claim}><span className={'claim ' + b.claim}>{claimName(b.claim, backed(b))}</span><Prose text={b.body} /><Verify blockId={b.id} quiet={!!e.is_sample} /></div>)}</Section>)}
    {media.length > 0 && <Section title="Drawings and documents">{media.map(m => m.kind === 'sketch' && draw.DRAWINGS.includes(m.target) ? <figure key={m.id}><Svg svg={sketch(m.target)} />{m.caption && <figcaption className="small muted">{m.caption}</figcaption>}</figure> : m.kind === 'document' ? <Row key={m.id} to={`#/doc/${m.target}`} title={m.caption || 'Document'} /> : m.kind === 'image' ? <figure key={m.id}><img src={m.target} alt={m.caption} style={{maxWidth: '100%'}} />{m.caption && <figcaption className="small muted">{m.caption}</figcaption>}</figure> : null)}</Section>}
    {(refrigerants.length > 0 || applies.length > 0) && <Section title="Applies to"><ul>{refrigerants.map(r => <li key={r.id}>{r.name}</li>)}{applies.map((a, i) => <li key={i}>{[a.type, a.maker_id && <a key="m" href={`#/maker/${a.maker_id}`}>{a.maker}</a>, a.model_id && <a key="x" href={`#/model/${a.model_id}`}>{a.model}</a>].filter(Boolean).map((x, k) => <span key={k}>{k > 0 && ' · '}{x}</span>)}{a.note && <small className="muted"> {a.note}</small>}</li>)}</ul></Section>}
    <Section title="Sources">{uniq.length ? uniq.map(s => <SourceLine key={s.id + s.locator} s={s} />) : <p className="muted">No source is attached to this page.</p>}</Section>
    {extra && <><Confirm items={extra.confirm} />{extra.gaps.length > 0 && <Section title="Known gaps">{extra.gaps.map(g => <p key={g} className="small">{g}</p>)}</Section>}</>}
    <Section title="Revision history">{revisions.length ? revisions.map(r => <p key={r.revision} className="small"><b>Revision {r.revision}</b>, {niceDate(r.changed_on)}. {r.change}</p>) : <p className="small muted">First version.</p>}{e.is_sample ? <p><SampleTag /></p> : null}</Section>
  </Page>;
}
