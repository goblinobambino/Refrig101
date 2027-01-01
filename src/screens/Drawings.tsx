import {Page, Row, SampleTag, Section, Svg} from '../ui/kit';
import {all} from '../db/client';
import {entriesIn} from '../db/repo';
import {draw} from '../domain/engine';
import {CALCS} from '../domain/calculators';
import {FAMILIES, FITTINGS, tableEntryId} from '../data/tables';
import {tableTitle} from '../data/pack';
import {EntryLine} from './SectionPage';
import {sketch} from './Entry';
import {latestDrawings} from '../db/drawings';
import {niceDate, useBoot, useLive} from './shared';

export const DRAWINGS = draw.DRAWINGS;
const name = (id: string) => /<title[^>]*>([^<]*)</.exec(sketch(id))?.[1] ?? /aria-label="([^"]*)"/.exec(sketch(id))?.[1] ?? id;
export function DrawingsPage({id}: {id?: string}) {
  const {db} = useBoot(), {data} = useLive(async () => db ? {docs: await all<{id: string; title: string; is_sample: number; maker: string | null}>("SELECT d.id,d.title,d.is_sample,m.name AS maker FROM document d LEFT JOIN manufacturer m ON m.id=d.manufacturer_id WHERE d.doc_type IN ('drawing','wiring') ORDER BY d.is_sample,d.title"), entries: await entriesIn('drawings'), mine: await latestDrawings(3)} : null, [db]);
  if (id && DRAWINGS.includes(id)) { const fits = FITTINGS.filter(t => t.drawing === id), calcs = CALCS.filter(c => c.drawing === id);
    return <Page title={name(id)} up="#/drawings" sub="Sketch, not to scale"><Svg svg={sketch(id)} />
      {fits.length > 0 && <Section title="Dimensions">{fits.map(t => <Row key={t.id} to={`#/fitting/${tableEntryId(t.fam, t.id)}`} title={tableTitle(t)} sub={t.std} />)}</Section>}{calcs.length > 0 && <Section title="Calculator">{calcs.map(c => <Row key={c.id} to={`#/calc/${c.id}`} title={c.name} sub={c.hint} />)}</Section>}</Page>; }
  const tiles = (ids: string[]) => <div className="tiles">{ids.map(d => <a key={d} href={`#/drawings/${d}`}><Svg svg={sketch(d)} /><span>{name(d)}</span></a>)}</div>, fam = (f: string) => [...new Set(FITTINGS.filter(t => t.fam === f).map(t => t.drawing))].filter(d => DRAWINGS.includes(d)), known = new Set(FAMILIES.flatMap(f => fam(f.id)));
  return <Page title="Drawings and diagrams" up="#/">
    {!!data && <Section title="Your drawings">{data.mine.map(d => <Row key={d.id} to={`#/draw/${d.id}`} title={d.title} sub={[d.kind === 'iso' ? 'Isometric' : 'Sketch', d.job, niceDate(d.updated_at)].join(' · ')} />)}<Row to="#/jobs" title={data.mine.length ? 'All jobs and drawings' : 'Draw an isometric or a sketch'} sub={data.mine.length ? 'Start a new one, or open any of them' : 'Kept by job, with cut lengths and materials'} /></Section>}
    {data?.entries.map(e => <EntryLine key={e.id} e={e} />)}
    {!!data && <Section title="Drawings in your documents">{data.docs.map(d => <Row key={d.id} to={`#/doc/${d.id}`} title={d.title} sub={d.maker} badge={d.is_sample ? <SampleTag /> : undefined} />)}<Row to="#/docs" title="Add or find a drawing" sub="PDF, PNG or JPG" /></Section>}
    {FAMILIES.map(f => <Section key={f.id} title={f.id === 'flanges' ? f.name : `${f.name} fittings`}>{tiles(fam(f.id))}</Section>)}
    <Section title="Offsets and fabrication">{tiles(DRAWINGS.filter(d => !known.has(d)))}</Section>
  </Page>;
}
