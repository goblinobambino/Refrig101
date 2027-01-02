import {Component, lazy, Suspense, useEffect, useRef, useSyncExternalStore, type ReactNode} from 'react';
import {Callout, Empty, hasTyping, Page, TrustCtx, UiProvider, useUi} from './ui/kit';
import {useRoute, type Route} from './ui/router';
import {onSaveError, useSettings} from './ui/settings';
import {onUnsaved, tryAgain, unsaved} from './db/unsaved';
import {installUpdate, reloadOnlyWhen, useOffline} from './offline';
import {BootCtx, type Boot} from './screens/shared';
import {Icon} from './screens/icons';
import {HomePage} from './screens/Home'; import {SearchPage} from './screens/Search'; import {isSection, SectionPage} from './screens/SectionPage'; import {EntryPage} from './screens/Entry'; import {SavedPage} from './screens/Saved';
import {SettingsPage} from './screens/Settings'; import {SourcesPage} from './screens/Sources'; import {AssistantPage} from './screens/Assistant'; import {DrawingsPage} from './screens/Drawings';
import {AmmoniaPage, CalcListPage, CalcPage, ChecksPage, FittingPage, FittingsPage, PipePage, ThreadsPage} from './screens/reference';

const library = () => import('./screens/library'), L = {Makers: lazy(async () => ({default: (await library()).MakersPage})), Maker: lazy(async () => ({default: (await library()).MakerPage})), Model: lazy(async () => ({default: (await library()).ModelPage})), Docs: lazy(async () => ({default: (await library()).DocsPage})), Doc: lazy(async () => ({default: (await library()).DocPage}))};
const drawing = () => import('./screens/drawing'), D = {Jobs: lazy(async () => ({default: (await drawing()).JobsPage})), Job: lazy(async () => ({default: (await drawing()).JobPage})), Draw: lazy(async () => ({default: (await drawing()).DrawPage}))};
const NEEDS_DB = new Set(['makers', 'maker', 'model', 'docs', 'doc', 'jobs', 'job', 'draw']);

function screen({path: [a, b, c]}: Route, db: boolean): ReactNode {
  if (!db && ['jobs', 'job', 'draw'].includes(a)) return <Page title="Jobs and drawings" up="#/drawings"><Callout kind="warn" title="Your drawings could not be opened">The app could not open its storage. Nothing was changed. Close the app and open it again.</Callout></Page>;
  if (!db && NEEDS_DB.has(a)) return <Page title="Library" up="#/"><Callout kind="warn" title="The library could not be opened">The app could not open its storage. Pipe tables and calculators still work.</Callout></Page>;
  switch (a) {
    case undefined: return <HomePage />; case 'search': return <SearchPage />; case 'saved': return <SavedPage />; case 'settings': return <SettingsPage />; case 'sources': return <SourcesPage />; case 'assistant': return <AssistantPage />;
    case 'drawings': return <DrawingsPage key={b} id={b} />; case 's': if (b === 'drawings' && !c) return <DrawingsPage />; if (isSection(b)) return <SectionPage key={b + '/' + c} section={b} category={c} />; break; case 'e': if (b) return <EntryPage key={b} id={b} />; break;
    case 'pipe': return <PipePage />; case 'fittings': return <FittingsPage key={b} />; case 'fitting': if (b) return <FittingPage key={b} entryId={b} />; break; case 'threads': return <ThreadsPage />;
    case 'calc': return b ? <CalcPage key={b} id={b} /> : <CalcListPage />; case 'r717': return <AmmoniaPage />; case 'checks': return <ChecksPage />;
    case 'makers': return <L.Makers />; case 'docs': return <L.Docs />; case 'jobs': return <D.Jobs />; case 'job': if (b) return <D.Job key={b} id={b} />; break; case 'draw': if (b) return <D.Draw key={b} id={b} part={c} />; break; case 'maker': if (b) return <L.Maker key={b} id={b} />; break; case 'model': if (b) return <L.Model key={b} id={b} />; break; case 'doc': if (b) return <L.Doc key={b} id={b} />; break;
  }
  return <Page title="Not found" up="#/"><Empty>That page is not in this version of the app.</Empty></Page>;
}
/** One broken screen must not take the rest of the app with it. */
class Guard extends Component<{at: string; children: ReactNode}, {bad: boolean}> {
  state = {bad: false}; static getDerivedStateFromError() { return {bad: true}; }
  componentDidCatch(e: unknown) { console.error(e); } componentDidUpdate(p: {at: string}) { if (p.at !== this.props.at && this.state.bad) this.setState({bad: false}); }
  render() { return this.state.bad ? <Page title="This page did not open" up="#/"><Callout kind="warn" title="Something went wrong on this page">Go back and try again. Nothing you saved was changed. If it keeps happening, close the app and open it again.</Callout></Page> : this.props.children; }
}
const TABS: [string, string, string, string[]][] = [['Home', 'home', '#/', []], ['Search', 'search', '#/search', ['search']], ['Pipe', 'pipe', '#/pipe', ['pipe', 'fittings', 'fitting', 'threads']], ['Calc', 'calc', '#/calc', ['calc', 'r717', 'checks']], ['Saved', 'saved', '#/saved', ['saved']]];

/** Back returns to the place you were reading. A new page starts at the top. */
function useScroll(raw: string) {
  const seen = useRef(new Map<number, number>()), n = useRef(0), here = useRef(0);
  useEffect(() => { history.scrollRestoration = 'manual'; const f = () => { seen.current.set(here.current, scrollY); }; addEventListener('scroll', f, {passive: true}); return () => removeEventListener('scroll', f); }, []);
  const path = raw.split('?')[0]; useEffect(() => {
    const k = history.state?.k as number | undefined; if (k != null && k !== here.current && seen.current.has(k)) { here.current = k; const y = seen.current.get(k)!, end = Date.now() + 700; const go = () => { scrollTo(0, y); if (Math.abs(scrollY - y) > 2 && Date.now() < end) requestAnimationFrame(go); }; go(); return; } // rows arrive a moment later
    here.current = k ?? ++n.current; if (k == null) try { history.replaceState({...history.state, k: here.current}, ''); } catch { /* Safari allows only so many a minute; only the place on the page is lost */ } n.current = Math.max(n.current, here.current); scrollTo(0, 0);
  }, [path]);
}
function Shell({boot}: {boot: Boot}) {
  const route = useRoute(), s = useSettings(), ui = useUi(), off = useOffline(), left = useSyncExternalStore(onUnsaved, unsaved), main = useRef<HTMLElement>(null), first = useRef(true), at = route.path[0], path = route.raw.split('?')[0]; useScroll(route.raw);
  useEffect(() => { reloadOnlyWhen(() => !hasTyping() && !unsaved().length); }, []);
  useEffect(() => { onSaveError(m => boot.db && ui.toast(m)); }, [boot.db, ui]);
  useEffect(() => { const m = matchMedia('(prefers-color-scheme: dark)'), f = () => { const dark = s.theme === 'dark' || s.theme === 'auto' && m.matches; document.documentElement.dataset.theme = dark ? 'dark' : 'light'; document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#17212a' : '#0a1217'); }; f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [s.theme]);
  useEffect(() => { if (first.current) { first.current = false; return; } if (!main.current?.contains(document.activeElement) || document.activeElement === document.body) main.current?.focus({preventScroll: true}); }, [path]);
  return <><header className="top"><a className="name" href="#/">Refrigeration</a><a href="#/settings" aria-label="Settings"><Icon n="gear" /></a></header>
    <main ref={main} tabIndex={-1}>
      {off.update && at !== 'settings' && <Callout kind="info" title="A new version is ready"><button className="btn main" onClick={installUpdate}>Install it now</button><span className="small">Or it starts by itself the next time you close and reopen the app.</span></Callout>}
      {!boot.db ? <Callout kind="warn" title="The app’s storage did not open"><p>Pipe tables, fittings and calculators work. Search, topics, documents and saving do not.</p><p>Close other windows of this app and open it again. Private browsing can also cause this.</p></Callout>
        : !boot.keeps ? <Callout kind="warn" title="Nothing you save now will be kept"><p>The app is open in another window, or this is a private window. Close the others and open the app again. You can still look things up.</p></Callout>
        : boot.content && <Callout kind="warn" title="The app’s content did not update"><p>Pipe tables and calculators work. Everything shows as unverified for now, because the checks you made may belong to older figures. None of them were changed.</p><p>Close the app and open it again.</p></Callout>}
      {left.length > 0 && !(at === 'draw' && !route.path[2]) && <Callout kind="warn" title={left.length === 1 ? 'A drawing is not saved' : `${left.length} drawings are not saved`}><p>The phone could not store the last changes to {left.map((d, i) => <span key={d.id}>{i > 0 && ' and '}<a href={'#/draw/' + d.id}>“{d.name}”</a></span>)}. It may be out of space. Keep the app open. It keeps trying by itself.</p><button className="btn" onClick={tryAgain}>Try again now</button></Callout>}
      <Guard at={route.raw}><Suspense fallback={<p className="sub">Opening…</p>}>{screen(route, boot.db)}</Suspense></Guard></main>
    <nav className="tabs" aria-label="Main">{TABS.map(([t, icon, to, own]) => <a key={to} href={to} aria-current={(at === undefined ? to === '#/' : own.includes(at)) ? 'page' : undefined}><Icon n={icon} />{t}</a>)}</nav></>;
}
export const App = ({boot}: {boot: Boot}) => <BootCtx.Provider value={boot}><TrustCtx.Provider value={!boot.content}><UiProvider><Shell boot={boot} /></UiProvider></TrustCtx.Provider></BootCtx.Provider>;
