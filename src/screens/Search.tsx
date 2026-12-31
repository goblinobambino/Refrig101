import {useEffect, useRef, useState} from 'react';
import {Callout, Empty, Page, SampleTag, Section, StatusBadge} from '../ui/kit';
import {go, useRoute} from '../ui/router';
import {search, type Hit, type Results} from '../db/search';
import {onChange} from '../db/repo';
import {Icon} from './icons';
import {Marks, useBoot} from './shared';

/** Matched words come back between two marker characters, never as HTML. */
const Marked = ({t}: {t: string}) => <>{t.split('\u0001').map((p, i) => { const [a, b] = p.split('\u0002'); return i && b != null ? <span key={i}><mark>{a}</mark>{b}</span> : <span key={i}>{p}</span>; })}</>;
const HitRow = ({h}: {h: Hit}) => <a className="row" href={h.route}><span className="row-t">{h.title} {h.status && <StatusBadge s={h.status} short />}{h.sample && <SampleTag />}{h.sub && <small>{h.sub}</small>}{h.snippet && <small className="snip"><Marked t={h.snippet} /></small>}</span><i aria-hidden="true">›</i></a>;
const TRY = ['2" elbow', 'NH3', 'evap', 'slip on flange', 'high head', 'cut length'];

export function SearchPage() {
  const route = useRoute(), {db} = useBoot(), [q, setQ] = useState(route.q.get('q') ?? ''), [r, setR] = useState<{q: string; res?: Results; error?: boolean}>({q: ''}), box = useRef<HTMLInputElement>(null), turn = useRef(0), [again, setAgain] = useState(0);
  useEffect(() => { if (!route.q.get('q')) box.current?.focus(); return onChange(() => setAgain(n => n + 1)); }, []); // eslint-disable-line
  const asked = route.q.get('q') ?? ''; useEffect(() => { setQ(o => o.trim() === asked ? o : asked); }, [asked]);
  useEffect(() => { if (!db) return; const me = ++turn.current, t = setTimeout(async () => {
    if (q.trim() !== (new URLSearchParams(location.hash.split('?')[1]).get('q') ?? '') && location.hash.startsWith('#/search')) go(q.trim() ? `#/search?q=${encodeURIComponent(q.trim())}` : '#/search', true); // so Back returns to these results
    try { const res = await search(q); if (me === turn.current) setR({q, res}); } catch (e) { console.error(e); if (me === turn.current) setR({q, error: true}); } }, q ? 120 : 0); return () => clearTimeout(t); }, [q, db, again]);
  const {res} = r, on = q.trim() !== '';
  return <Page title="Search">
    <form role="search" onSubmit={e => { e.preventDefault(); box.current?.blur(); }}><label className="searchbox"><Icon n="search" /><span className="vh">Search</span><input ref={box} type="search" enterKeyHint="search" value={q} placeholder="Part, problem, model, page" autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} onChange={e => setQ(e.target.value)} />{q && <button type="button" className="clear" aria-label="Clear" onClick={() => { setQ(''); box.current?.focus(); }}>×</button>}</label></form>
    {!db && <Callout kind="warn" title="Search is not available">The app could not open its storage. Pipe tables and calculators still work.</Callout>}
    {!on && db && <><p className="sub">Searches tables, topics, makers, models, documents, the words inside your PDFs, and your notes. Works with no signal.</p><div className="chips">{TRY.map(t => <button key={t} className="chip" onClick={() => setQ(t)}>{t}</button>)}</div></>}
    {r.error && on && <Callout kind="warn" title="The search did not finish">Close the app and open it again.</Callout>}
    {on && res && !r.error && <div aria-live="polite">
      {!res.count ? <Empty>{res.empty ? 'Type a word or a pipe size.' : <>Nothing found for “{r.q.trim()}”. Try fewer words, or the part’s plain name.</>}</Empty> : <>{res.loose && <Callout kind="info">Nothing has all of those words. These have some of them.</Callout>}{res.size && <p className="sub gap">Showing {res.size}" pipe size.</p>}
        {res.groups.map(g => <Section key={g.id} title={g.name}>{g.hits.map((h, i) => <HitRow key={h.ref + h.route + i} h={h} />)}</Section>)}<Marks /></>}</div>}
  </Page>;
}
