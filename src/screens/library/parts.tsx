/** Small pieces shared by the library screens. */
import {useCallback, useEffect, useState, type ReactNode} from 'react';
import {DOC_TYPES, type Status} from '../../db/types';
import {docRoute, revName, type DocRow} from '../../db/documents';
import {Btn, Callout, Row, SampleTag, useUi} from '../../ui/kit';

/** Loads from the database. Undefined until the first answer; `reload` after a change. */
export function useLoad<T>(f: () => Promise<T>, deps: unknown[]): {data: T | undefined; error: string; reload: () => void} {
  const [s, set] = useState<{data?: T; error: string}>({error: ''}), [n, bump] = useState(0);
  useEffect(() => { let off = false; f().then(data => { if (!off) set({data, error: ''}); }, () => { if (!off) set(o => ({...o, error: 'This could not be read from the phone. Close the app, open it again and retry.'})); }); return () => { off = true; }; }, [...deps, n]);
  return {data: s.data, error: s.error, reload: useCallback(() => bump(x => x + 1), [])};
}
export const Failed = ({text}: {text: string}) => text ? <Callout kind="warn" title="Something went wrong">{text}</Callout> : null;
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const isStatus = (s: string): s is Status => ['verified', 'unverified', 'insufficient', 'outdated'].includes(s);
export const DocList = ({docs, hideMaker}: {docs: DocRow[]; hideMaker?: boolean}) => <>{docs.map(d => <Row key={d.id} to={docRoute(d.id)} title={d.title} badge={d.is_sample ? <SampleTag /> : undefined}
  sub={[DOC_TYPES[d.doc_type], hideMaker ? '' : d.maker, d.doc_number, d.revision ? revName(d.revision) : '', d.revisions > 1 ? plural(d.revisions - 1, 'older revision') : ''].filter(Boolean).join(' · ')} />)}</>;
export const LinkBtn = ({to, main, children}: {to: string; main?: boolean; children: ReactNode}) => <a className={'btn' + (main ? ' main' : '')} href={to} style={{textDecoration: 'none'}}>{children}</a>;
export const Facts = ({rows}: {rows: [string, ReactNode][]}) => <dl className="facts">{rows.filter(r => r[1]).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;

/** A save button that shows why it could not save, right where the person is looking. */
export function useSaving() {
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [kind, setKind] = useState('');
  const save = async (f: () => Promise<void>) => { if (busy) return; setBusy(true); setError(''); setKind(''); try { await f(); } catch (e) { setError((e as Error).message || 'That could not be saved. Try again.'); setKind((e as {kind?: string}).kind ?? ''); } finally { setBusy(false); } };
  return {busy, error, /** what sort of file problem, if it was one */ kind, save, setError};
}
export function Sure({title, children, yes, plain, run}: {title: string; children: ReactNode; yes: string; /** nothing is lost, so the button is not red */ plain?: boolean; run: () => Promise<void>}) {
  const ui = useUi(), s = useSaving();
  return <><h2>{title}</h2>{children}<Failed text={s.error} /><Btn danger={!plain} main={plain} disabled={s.busy} onClick={() => s.save(run)}>{s.busy ? 'Working…' : yes}</Btn><Btn disabled={s.busy} onClick={ui.close}>Cancel</Btn></>;
}
