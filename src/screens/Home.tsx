import {Empty, Page, Row, SampleTag, Section, StatusBadge} from '../ui/kit';
import {counts, favourites, recents, type Count, type Counts, type Item} from '../db/repo';
import {DRAWINGS} from './Drawings';
import {CALCS} from '../domain/calculators';
import {Icon} from './icons';
import {useBoot, useLive} from './shared';

const n = (v: number, one: string, many = one + 's') => `${v} ${v === 1 ? one : many}`;
/** "57 tables and tools, 2 sample topics". Samples are always called samples. */
const both = (c: Count, one: string, sample = one, many?: string) => [c.real > 0 || !c.sample ? n(c.real, one, many) : '', c.sample > 0 ? n(c.sample, `sample ${sample}`) : ''].filter(Boolean).join(', ');
const TOOLBOX: [title: string, icon: string, to: string, count: (c: Counts) => string][] = [
  ['Refrigeration systems', 'systems', '#/s/systems', c => both(c.systems, 'topic')],
  ['Mechanical and pipefitting', 'mechanical', '#/s/mechanical', c => both(c.mechanical, 'table or tool', 'topic', 'tables and tools')],
  ['Equipment encyclopedia', 'equipment', '#/s/equipment', c => both(c.equipment, 'topic')],
  ['Troubleshooting', 'troubleshooting', '#/s/troubleshooting', c => both(c.troubleshooting, 'problem')],
  ['Calculators', 'calc', '#/calc', () => n(CALCS.length + 1, 'calculator')], // and the ammonia one
  ['Electrical and controls', 'electrical', '#/s/electrical', c => both(c.electrical, 'topic')],
  ['Manufacturer library', 'makers', '#/makers', c => `${n(c.makers.real, 'maker')}, ${both(c.documents, 'document')}`],
  ['Drawings and diagrams', 'drawings', '#/drawings', () => n(DRAWINGS.length, 'sketch', 'sketches')],
  ['Technical knowledge', 'knowledge', '#/s/knowledge', c => both(c.knowledge, 'topic')],
  ['AI assistant', 'assistant', '#/assistant', () => 'Not connected yet'],
];
export const ItemRow = ({i}: {i: Item}) => <Row to={i.route} title={i.title} sub={i.sub} badge={<>{i.status && <StatusBadge s={i.status} short />}{i.sample && <SampleTag />}</>} />;

export function HomePage() {
  const {db} = useBoot(), {data} = useLive(async () => db ? {c: await counts(), recent: await recents(4), fav: await favourites()} : null, [db]);
  return <Page title="Field reference">
    <a className="searchbox" href="#/search"><Icon n="search" /><span>Search everything</span></a>
    <nav className="quick" aria-label="Quick tools"><a href="#/pipe"><Icon n="pipe" />Pipe size</a><a href="#/r717"><Icon n="gauge" />R-717 P/T</a><a href="#/calc/cut-thd"><Icon n="cut" />Cut length</a><a href="#/calc/offset"><Icon n="offset" />Offset</a></nav>
    {!!data?.recent.length && <Section title="Recently viewed">{data.recent.map(i => <ItemRow key={i.ref} i={i} />)}</Section>}
    <Section title="Toolbox"><nav className="toolbox" aria-label="Toolbox">{TOOLBOX.map(([t, icon, to, c]) => <a key={to} href={to}><Icon n={icon} /><span>{t}<small>{data?.c ? c(data.c) : db ? '\u00a0' : ''}</small></span></a>)}</nav></Section>
    {data && <Section title="Favourites">{data.fav.length ? <>{data.fav.slice(0, 6).map(i => <ItemRow key={i.ref} i={i} />)}{data.fav.length > 6 && <Row to="#/saved" title={`All ${data.fav.length} favourites`} />}</> : <Empty>Nothing here yet. Open any page and tap Favourite.</Empty>}</Section>}
    <p className="small muted">A field reference only. The governing code, the job specification and the manufacturer’s documents come first. <a href="#/sources">Sources and gaps</a></p>
  </Page>;
}
