import {Callout, Chips, Empty, Page, Row, SampleTag, Section, StatusBadge} from '../ui/kit';
import {go, useRoute} from '../ui/router';
import {categoriesIn, entriesIn, refrigerantsIn, SECTION_NAMES, type Category, type EntryRow} from '../db/repo';
import type {SectionId} from '../db/types';
import {useBoot, useLive} from './shared';

export const EntryLine = ({e}: {e: EntryRow}) => <Row to={e.route} title={e.title} sub={e.summary} badge={<><StatusBadge s={e.status} short />{!!e.sample && <SampleTag />}</>} />;
export const isSection = (s?: string): s is SectionId => !!s && s in SECTION_NAMES;

export function SectionPage({section, category}: {section: SectionId; category?: string}) {
  const {db} = useBoot(), route = useRoute(), ref = route.q.get('ref') ?? '', here = `#/s/${section}${category ? '/' + category : ''}`, keep = ref ? `?ref=${encodeURIComponent(ref)}` : '';
  const {data, error} = useLive(async () => db ? {cats: await categoriesIn(section), list: await entriesIn(section), refr: await refrigerantsIn(section)} : null, [section, db]);
  if (!db || error) return <Page title={SECTION_NAMES[section]} up="#/"><Callout kind="warn" title="This section could not be opened">The app could not read its storage. <a href="#/pipe">Pipe tables</a> and <a href="#/calc">calculators</a> still work.</Callout></Page>;
  if (!data) return <Page title={SECTION_NAMES[section]} up="#/"><p className="sub">Opening…</p></Page>;
  const cat = data.cats.find(c => c.id === category), kids = (id: string | null) => data.cats.filter(c => c.parent_id === id), inside = (c: Category): string[] => [c.id, ...kids(c.id).flatMap(inside)];
  // an entry with no refrigerant listed applies to any of them
  const list = data.list.filter(e => !ref || !e.refrigerants || e.refrigerants.split('|').includes(ref)), of = (id: string | null) => list.filter(e => e.category_id === id), total = (c: Category) => { const all = inside(c); return list.filter(e => e.category_id && all.includes(e.category_id)).length; };
  const shown = kids(cat?.id ?? null), full = shown.filter(c => total(c)), bare = shown.filter(c => !total(c)), direct = of(cat?.id ?? null);
  if (category && !cat) return <Page title="Not found" up={`#/s/${section}`}><Empty>That list is not in this version of the app.</Empty></Page>;
  return <Page title={cat?.title ?? SECTION_NAMES[section]} up={cat ? `#/s/${section}${cat.parent_id ? '/' + cat.parent_id : ''}${keep}` : '#/'} sub={cat ? SECTION_NAMES[section] : undefined}>
    {data.refr.length > 1 && <Chips label="Refrigerant" value={ref} options={[['', 'Any refrigerant'], ...data.refr.map((r): [string, string] => [r.id, r.name])]} onPick={v => go(v ? `${here}?ref=${encodeURIComponent(v)}` : here, true)} />}
    {direct.map(e => <EntryLine key={e.id} e={e} />)}
    {/* a short list is quicker to read than to open */}
    {full.map(c => { const n = total(c); return n <= 6 && !kids(c.id).length ? <Section key={c.id} title={c.title}>{of(c.id).map(e => <EntryLine key={e.id} e={e} />)}</Section> : null; })}
    {full.some(c => total(c) > 6 || kids(c.id).length) && <Section title={cat ? 'More' : 'Lists'}>{full.filter(c => total(c) > 6 || kids(c.id).length).map(c => <Row key={c.id} to={`#/s/${section}/${c.id}${keep}`} title={c.title} right={total(c)} />)}</Section>}
    {!direct.length && !full.length && <Empty>{ref ? 'Nothing here for that refrigerant yet.' : 'Nothing is written here yet.'}</Empty>}
    {bare.length > 0 && <Section title="Nothing in these yet"><p className="muted">{bare.map(c => c.title).join(' · ')}</p></Section>}
  </Page>;
}
