import {Callout, Page, Row, Section, StatusBadge} from '../ui/kit';
import {all} from '../db/client';
import {NOTES} from '../data/pack';
import {useBoot, useLive} from './shared';
import type {Status} from '../db/types';

export function SourcesPage() {
  const {db, content} = useBoot(), {data} = useLive(async () => db && !content ? Object.fromEntries((await all<{status: Status; n: number}>('SELECT status,count(*) AS n FROM v_block GROUP BY status')).map(r => [r.status, r.n])) as Record<Status, number> : null, [db, content]);
  return <Page title="Sources and gaps" up="#/settings">
    <Callout kind="confirm" title="Nothing here is verified until you verify it"><p>The tables were gathered from public documents and compared by software. No person had checked them against the printed standards when this app was made. Confirm a figure before you cut, order or pressurize.</p></Callout>
    {data && <Section title="Where it stands"><p>{(['verified', 'unverified', 'insufficient', 'outdated'] as Status[]).map(s => <span key={s} style={{display: 'block', margin: '8px 0'}}><StatusBadge s={s} /> {data[s] ?? 0} {data[s] === 1 ? 'statement' : 'statements'}</span>)}</p></Section>}
    {NOTES.map(n => <Section key={n.id} title={n.name}>
      {n.confirm.length > 0 && <><h3>Confirm</h3>{n.confirm.map(t => <p key={t} className="small">{t}</p>)}</>}{n.gaps.length > 0 && <><h3>Gaps</h3>{n.gaps.map(t => <p key={t} className="small">{t}</p>)}</>}
      <details><summary>Sources ({Object.keys(n.sources).length})</summary>{Object.entries(n.sources).map(([k, s]) => <div className="src" key={k}><p><b>{s.title}</b></p><p>{[s.publisher, s.edition].filter(Boolean).join(' · ')}</p>{s.how && <p>{s.how}</p>}{s.url && <p><a href={s.url} target="_blank" rel="noreferrer">Open the source (needs internet)</a></p>}</div>)}</details>
      <Row to={n.route} title="Open these tables" /></Section>)}
  </Page>;
}
