import {useEffect, useRef, useState} from 'react';
import {Btn, Callout, Figures, NumField, Page, Pair, Row, Section, Seg, useUi} from '../ui/kit';
import {fileSize} from '../ui/format';
import {loadSettings, set, useSettings} from '../ui/settings';
import type {Counts, Opened} from '../db/backup';
import {NotStored} from '../db/unsaved';
import {checkForUpdate, installUpdate, useOffline} from '../offline';
import {Sure} from './Saved';
import {MarkList, niceDate, useBoot, useLive} from './shared';

/** Only fetched when used: it brings the zip code with it. */
const backupModule = () => import('../db/backup');
const many = (n: number, one: string, more = one + 's') => `${n} ${n === 1 ? one : more}`;
const say = (c: Counts) => [c.notes && many(c.notes, 'note'), c.favourites && many(c.favourites, 'favourite'), c.checks && many(c.checks, 'check'), c.makers && many(c.makers, 'maker you added', 'makers you added'), c.models && many(c.models, 'model you added', 'models you added'), c.documents && many(c.documents, 'document'), c.specs && many(c.specs, 'spec'), c.jobs && many(c.jobs, 'job'), c.drawings && many(c.drawings, 'drawing')].filter(Boolean).join(', ') || 'nothing saved';
const size = (n: number) => n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : fileSize(n);

export function OfflineCard() {
  const o = useOffline(), ui = useUi(), [busy, setBusy] = useState(false), [bad, setBad] = useState('');
  const look = async () => { setBusy(true); try { const r = await checkForUpdate(); setBad(''); if (r.found === 'failed') return setBad(r.why ?? ''); ui.toast({new: 'A new version is ready.', latest: 'You have the latest version.', repaired: 'The missing files are back.', offline: 'Could not check. You may be offline.'}[r.found]); } finally { setBusy(false); } };
  return <><div className={'callout ' + (o.state === 'failed' || o.state === 'none' ? 'warn' : 'info')} id="offline" data-state={o.state}><b>{{checking: 'Checking what is stored…', saving: 'Storing the app on this phone…', ready: 'Ready for airplane mode', failed: 'Not fully stored on this phone', none: 'Not stored for offline use'}[o.state]}</b>
    {o.state === 'ready' ? <span>All {o.need} app files are on this phone. Version {o.version}.</span> : o.state === 'saving' ? <span>Stay online and keep this open.{o.need > 0 && ` ${o.have} of ${o.need} files.`}</span> : <span>{o.why || (o.need ? `${o.have} of ${o.need} files are stored. Stay online and check again.` : '')}</span>}</div>
    {bad && o.state !== 'failed' && <Callout kind="warn" title="The new version was not installed">{bad} The version on this phone still works.</Callout>}{bad && o.state === 'failed' && bad !== o.why && <Callout kind="warn">{bad}</Callout>}
    {o.update ? <><Btn main onClick={installUpdate}>Install the new version</Btn><p className="small muted">A new version is stored on this phone. It also starts by itself the next time you close the app and open it again.</p></> : o.state !== 'checking' && <Btn disabled={busy} onClick={look}>{busy ? 'Checking…' : o.state === 'failed' ? 'Try again' : 'Check for a new version'}</Btn>}</>;
}

function Storage() {
  const boot = useBoot(), [s, setS] = useState<{used?: number; room?: number; kept?: boolean}>({}), ui = useUi();
  const read = async () => { try { const e = await navigator.storage?.estimate?.(), kept = await navigator.storage?.persisted?.(); setS({used: e?.usage, room: e?.quota != null && e.usage != null ? e.quota - e.usage : undefined, kept}); } catch { /* not every browser says */ } };
  useEffect(() => { read(); }, []);
  const protect = async () => { const ok = await navigator.storage?.persist?.().catch(() => false); await read(); ui.toast(ok ? 'The phone will keep this app’s data.' : 'The phone did not agree. Add the app to the Home Screen, then try again.'); };
  return <Section title="Storage on this phone"><Figures rows={[{label: 'Database', text: !boot.db ? 'Not open' : boot.keeps ? 'Saving' : 'Not saving'}, ...(s.used != null ? [{label: 'Used by this app', text: size(s.used)}] : []), ...(s.room != null ? [{label: 'Room left', text: size(s.room), note: 'as the browser reports it'}] : []), ...(s.kept != null ? [{label: 'Protected from clean-up', text: s.kept ? 'Yes' : 'No'}] : [])]} />
    {s.kept === false && <Btn onClick={protect}>Ask the phone to keep it</Btn>}</Section>;
}

function Backup() {
  const ui = useUi(), {db} = useBoot(), mine = useLive(async () => db ? (await backupModule()).myCounts() : null, [db]).data, [step, setStep] = useState(''), [ready, setReady] = useState<{file: File; missing: string[]} | null>(null), pick = useRef<HTMLInputElement>(null), [note, setNote] = useState<{bad: boolean; text: string} | null>(null);
  if (!db) return <Section title="Backup"><p>Backup is off because the app could not open its storage.</p></Section>;
  const make = async (withFiles: boolean) => { setNote(null); setReady(null); setStep('Making the backup'); try { const r = await (await backupModule()).makeBackup(withFiles, setStep); setReady(r); } catch (e) { setNote({bad: true, text: e instanceof NotStored ? e.message : 'The backup could not be made. Free up some space on the phone and try again.'}); } finally { setStep(''); } };
  const send = async () => { if (!ready) return; const r = await (await backupModule()).handOver(ready.file); if (r !== 'cancelled') { ui.toast(r === 'shared' ? 'Backup handed over.' : 'Backup downloaded.'); setReady(null); } };
  const run = async (o: Opened) => { setStep('Restoring'); try { await o.apply(setStep); await loadSettings(); setNote({bad: false, text: `Restored the backup from ${niceDate(o.created)}.${o.missing ? ` ${many(o.missing, 'document file was', 'document files were')} not in it. Those titles are back, but the files need adding again.` : ''}`}); } catch (e) { setNote({bad: true, text: (e as Error).message}); } finally { setStep(''); } };
  const read = async (f?: File) => { if (!f) return; setNote(null); setReady(null); setStep('Checking the backup'); try { const m = await backupModule(), o = await m.openBackup(f), now = await m.myCounts(), gone = m.willGo(o.counts, now); setStep('');
      ui.open(<Sure title="Replace what is on this phone?" yes="Replace with the backup" run={() => { void run(o); }}><p><b>In the backup from {niceDate(o.created)}:</b> {say(o.counts)}.</p><p><b>On this phone now:</b> {say(now)}.</p>{gone.length > 0 && <Callout kind="warn">{gone.map(t => <p key={t}><b>{t}</b></p>)}</Callout>}{o.missing > 0 && <p>{many(o.missing, 'document file is', 'document files are')} not in this backup and not on this phone.</p>}{o.counts.checks > 0 && <p><b>{o.counts.checks === 1 ? 'The 1 check in it will count as yours.' : `The ${o.counts.checks} checks in it will count as yours.`}</b> Only restore a backup you made.</p>}<p>What is on this phone now will be removed. Make a backup of it first if you want to keep it.</p></Sure>); }
    catch (e) { setStep(''); setNote({bad: true, text: e instanceof Error && e.constructor.name !== 'TypeError' ? e.message : 'That file could not be read.'}); } };
  return <Section title="Backup"><p className="small">Everything you save lives only on this phone. If the app is deleted, it goes too. Keep a backup somewhere else.</p>{mine && <p className="small muted">On this phone: {say(mine)}{mine.bytes ? `, ${fileSize(mine.bytes)} of files` : ''}.</p>}
    {step ? <Callout kind="info"><b>{step}…</b></Callout> : ready ? <Callout kind="info" title={`Backup ready, ${fileSize(ready.file.size)}`}>{ready.missing.length > 0 && <p>These files could not be read and are not in it: {ready.missing.join(', ')}.</p>}<Btn main onClick={send}>Save or share it</Btn></Callout>
      : <>{mine?.files ? <Pair><Btn onClick={() => make(true)}>Back up everything</Btn><Btn onClick={() => make(false)}>Without the document files</Btn></Pair> : <Btn onClick={() => make(false)}>Make a backup</Btn>}<Btn onClick={() => pick.current?.click()}>Restore a backup</Btn></>}
    <input ref={pick} type="file" accept=".zip,application/zip" hidden aria-label="Backup file" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; void read(f); }} />{note && <Callout kind={note.bad ? 'warn' : 'info'}>{note.text}</Callout>}</Section>;
}

export function SettingsPage() {
  const s = useSettings(), ui = useUi();
  return <Page title="Settings" up="#/">
    <Section title="Units"><h3>Lengths</h3><Seg label="Lengths" value={s.units} options={[['frac', 'Fraction'], ['dec', 'Decimal'], ['mm', 'mm']]} onPick={units => set({units})} />
      <h3>Pressure</h3><Seg label="Pressure" value={s.press} options={[['psig', 'psig'], ['kPa', 'kPa']]} onPick={press => set({press})} /><h3>Temperature</h3><Seg label="Temperature" value={s.temp} options={[['F', '°F'], ['C', '°C']]} onPick={temp => set({temp})} />
      <NumField label="Site elevation" kind="num" value={s.elev == null ? '' : String(s.elev)} unit="ft" onChange={v => { if (v === '') return set({elev: null}); const n = +v; if (!(n >= -1000 && n <= 15000)) return ui.toast('Enter an elevation from -1000 to 15000 ft.'); set({elev: n}); }} /><p className="small muted">Feet above sea level. The ammonia tool needs it to turn gauge pressure into absolute pressure.</p></Section>
    <Section title="Screen"><Seg label="Screen colours" value={s.theme} options={[['auto', 'Same as phone'], ['light', 'Light'], ['dark', 'Dark']]} onPick={theme => set({theme})} /></Section>
    <Section title="Offline"><OfflineCard /></Section><Storage /><Backup />
    <Section title="What the marks mean"><MarkList /></Section>
    <Section title="About"><Row to="#/sources" title="Sources and gaps" sub="Where the figures came from and what is missing" /><Row to="#/checks" title="Calculator checks" sub="Worked examples the sums are tested against" /></Section>
  </Page>;
}
