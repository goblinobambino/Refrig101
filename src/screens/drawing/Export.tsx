/** Getting a drawing out of the phone. The file is made first and handed over on a second tap, because the share sheet only opens straight from a tap. */
import {useState} from 'react';
import {Btn, Callout, useUi} from '../../ui/kit';
import {fileSize} from '../../ui/format';
import {work} from '../../domain/iso/engine';
import {fileName, makeSheets, toPdf, toPng} from '../../domain/iso/output';
import {NotStored, storeFirst} from '../../db/unsaved';
import {Failed} from '../library/parts';
import type {Open} from './session';
import {trouble} from './words';

const backup = () => import('../../db/backup');
export function ExportSheet({o}: {o: Open}) {
  const ui = useUi(), d = o.hist!.now, iso = d.kind === 'iso' ? d : null, [busy, setBusy] = useState(false), [err, setErr] = useState(''), [file, setFile] = useState<File | null>(null), [paper, setPaper] = useState<{clear: boolean; why: string} | null>(null), worked = iso ? work(iso) : null, t = iso && trouble(iso, worked!);
  const make = async (what: 'all' | 'drawing' | 'picture') => { setBusy(true); setErr(''); try {
    await storeFirst('No file was made.', o.id);
    const made = await makeSheets(d, worked, iso ? {views: what === 'all' ? ['iso', 'plan', 'front', 'side'] : ['iso'], lists: what === 'all'} : {}), pages = made.pages, title = {...d.title, drawing: d.title.drawing || o.row!.title};
    await backup(); // so that handing over needs no wait after the tap
    setPaper(what === 'picture' ? null : made); setFile(what === 'picture' ? new File([await toPng(pages[0])], fileName(title, 'png'), {type: 'image/png'}) : new File([toPdf(pages, title.drawing) as BlobPart], fileName(title, 'pdf'), {type: 'application/pdf'}));
  } catch (e) { if (!(e instanceof NotStored)) console.error(e); setErr(e instanceof NotStored ? e.message : 'The file could not be made. The drawing is safe. Try again, or try the other kind of file.'); } finally { setBusy(false); } };
  const send = async () => { const r = await (await backup()).handOver(file!); if (r !== 'cancelled') { ui.close(); ui.toast(r === 'shared' ? 'Handed over.' : 'Downloaded.'); } };
  if (file) return <><h2>Ready to send</h2><p><b>{file.name}</b><br />{fileSize(file.size)}</p>{paper && (paper.clear ? <p>{paper.why}</p> : <Callout kind="warn">{paper.why}</Callout>)}<Btn main onClick={() => void send()}>Save or share it</Btn><Btn onClick={() => setFile(null)}>Make a different file</Btn></>;
  return <><h2>Send or save a copy</h2>{t && t.problems.length > 0 && <Callout kind="confirm" title={t.short}>The copy shows the drawing as it is now. Cut lengths that cannot be worked out are left blank.</Callout>}<Failed text={err} />
    {busy ? <Callout kind="info"><b>Making the file…</b></Callout> : iso ? <><Btn main onClick={() => void make('all')}>PDF: isometric, views and lists</Btn><Btn onClick={() => void make('drawing')}>PDF: isometric only</Btn><Btn onClick={() => void make('picture')}>Picture of the isometric</Btn></> : <><Btn main onClick={() => void make('drawing')}>PDF</Btn><Btn onClick={() => void make('picture')}>Picture</Btn></>}<Btn onClick={ui.close}>Close</Btn></>;
}
