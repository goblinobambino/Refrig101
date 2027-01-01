/** Everything about the person's own drawings. Loaded the first time it is opened. */
import {Btn, Callout, Empty, Page} from '../../ui/kit';
import {IsoEditor} from './IsoEditor';
import {MaterialsPage, ViewsPage} from './Lists';
import {useSession} from './session';
import {SketchEditor} from './SketchEditor';
import './drawing.css';
export {JobPage, JobsPage} from './Jobs';

export function DrawPage({id, part}: {id: string; part?: string}) {
  const o = useSession(id), up = o.row ? '#/job/' + o.row.job_id : '#/jobs';
  switch (o.state) {
    case 'loading': return <p className="sub">Opening…</p>;
    case 'missing': return <Page title="Not found" up={up}><Empty>That drawing is no longer on this phone.</Empty></Page>;
    case 'failed': return <Page title="Drawing" up={up}><Callout kind="warn" title="This drawing did not open">The app could not read its storage. Nothing was changed.</Callout><Btn onClick={o.reload}>Try again</Btn></Page>;
    case 'broken': return <Page title={o.row!.title} up={up}><Callout kind="warn" title="This drawing cannot be read">It is damaged, or it was made by a newer version of the app. It has been left exactly as it is. If you have a backup with it, restore that.</Callout></Page>;
  }
  if (o.hist!.now.kind === 'sketch') return <SketchEditor key={id} o={o} />;
  return part === 'views' ? <ViewsPage o={o} /> : part === 'materials' ? <MaterialsPage o={o} /> : <IsoEditor key={id} o={o} />;
}
