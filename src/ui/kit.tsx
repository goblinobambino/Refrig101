/** Interface kit. Screens are built only from these pieces, so everything looks and behaves the same. */
import {createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode} from 'react';
import type {Status} from '../db/types'; import {calc} from '../domain/engine'; import {dec, mm, fmt, second} from './format'; import {getSettings} from './settings'; import {SIZES, DN} from '../data/tables';

// ---- layout
export function Page({title, sub, up, children}: {title: string; sub?: ReactNode; /** where Back goes */ up?: string; children: ReactNode}) {
  useEffect(() => { document.title = `${title} · Refrigeration`; }, [title]);
  return <article>{up && <a className="back" href={up}>‹ Back</a>}<h1>{title}</h1>{sub && <p className="sub">{sub}</p>}{children}</article>;
}
export const Section = ({title, children}: {title: string; children: ReactNode}) => <section><h2>{title}</h2>{children}</section>;
export const Row = ({to, onClick, title, sub, right, badge}: {to?: string; onClick?: () => void; title: ReactNode; sub?: ReactNode; right?: ReactNode; badge?: ReactNode}) => {
  const in_ = <><span className="row-t">{title}{badge && ' '}{badge}{sub && <small>{sub}</small>}</span>{right != null && <b>{right}</b>}<i aria-hidden="true">›</i></>;
  return to ? <a className="row" href={to}>{in_}</a> : <button type="button" className="row" onClick={onClick}>{in_}</button>;
};
export const Btn = ({main, danger, children, ...p}: {main?: boolean; danger?: boolean; children: ReactNode; onClick?: () => void; disabled?: boolean; type?: 'button' | 'submit'; 'aria-pressed'?: boolean}) => <button type="button" {...p} className={'btn' + (main ? ' main' : '') + (danger ? ' danger' : '')}>{children}</button>;
export const Pair = ({children}: {children: ReactNode}) => <div className="pair">{children}</div>;
export const Chips = <T extends string>({label, value, options, onPick}: {label: string; value: T | null; options: [T, string][]; onPick: (v: T) => void}) => <div className="chips" role="group" aria-label={label}>{options.map(([v, n]) => <button type="button" key={v} className="chip" aria-pressed={v === value} onClick={() => onPick(v)}>{n}</button>)}</div>;
export const Seg = <T extends string>({label, value, options, onPick}: {label: string; value: T; options: [T, string][]; onPick: (v: T) => void}) => <div className="seg" role="group" aria-label={label}>{options.map(([v, n]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => onPick(v)}>{n}</button>)}</div>;
export const Empty = ({children}: {children: ReactNode}) => <div className="empty">{children}</div>;
/** kind: confirm = check before relying on it; warn = something is wrong or unsafe; sample = placeholder content; info = plain note */
export const Callout = ({kind, title, children}: {kind: 'confirm' | 'warn' | 'sample' | 'info'; title?: string; children: ReactNode}) => <div className={'callout ' + kind} role={kind === 'warn' ? 'alert' : undefined}>{title && <b>{title}</b>}{children}</div>;
export const Confirm = ({items}: {items: string[]}) => items.length ? <Callout kind="confirm" title="Confirm before relying on this">{items.map(t => <p key={t}>{t}</p>)}</Callout> : null;
export const Svg = ({svg}: {svg: string}) => <div className="draw" dangerouslySetInnerHTML={{__html: svg}} />;
const LABEL: Record<Status, string> = {verified: 'Verified', unverified: 'Unverified', insufficient: 'Insufficient information', outdated: 'Outdated'};
const MARK: Record<Status, string> = {verified: '✓', unverified: '?', insufficient: '–', outdated: '!'};
/** Shape and word as well as colour, so it reads in sun glare and for colour-blind users. */
/** False when the content in the database may not match the figures on screen. A check cannot be relied on then, so nothing shows as anything but unverified. */
export const TrustCtx = createContext(true);
/** `legend` is for explaining the marks, where nothing is being claimed. */
export function StatusBadge({s: real, short, legend}: {s: Status; short?: boolean; legend?: boolean}) { const trust = useContext(TrustCtx), s = trust || legend ? real : 'unverified'; return <span className={'status ' + s} title={LABEL[s]}><i aria-hidden="true">{MARK[s]}</i>{short ? <span className="vh">{LABEL[s]}</span> : LABEL[s]}</span>; }
export const SampleTag = () => <span className="tag-sample">Sample</span>;

// ---- figures
export type Fig = {label: ReactNode; note?: ReactNode; v?: number | null; unit?: string; exact?: boolean; text?: string; text2?: string; key_?: boolean};
export const Figures = ({rows}: {rows: Fig[]}) => <table className="figs"><tbody>{rows.map((r, i) => { const a = r.text ?? fmt(r.v, r.unit, r.exact), b = r.text2 ?? (r.text == null ? second(r.v, r.unit, r.exact) : ''); return <tr key={i} className={r.key_ ? 'key' : ''}><th scope="row">{r.label}{r.note && <small>{r.note}</small>}</th><td>{/* a length must never split across lines: 8- / 13/16 reads wrong */}{a.length <= 18 ? <span style={{whiteSpace: 'nowrap'}}>{a}</span> : a}{b && <small>{b}</small>}</td></tr>; })}</tbody></table>;

// ---- a second tap meant for what was there before
const SOON = 400, NEAR = 48; let still = {tap: -1e9, until: 0, x: 0, y: 0, all: false}, down = {at: 0, x: 0, y: 0, used: true};
/** Call when what is under the finger has just changed. For a moment a tap on the same spot does nothing, so a double tap cannot press the new thing. `all`: no tap anywhere counts yet. */
export const holdTaps = (all = false) => { still = {tap: down.at, until: performance.now() + SOON, x: down.x, y: down.y, all}; };
/** Judged by when the finger came down, so a tap that waited for a slow screen is still caught, and so is a finger that was down before. */
const early = (at: number, x: number, y: number) => still.all && at < still.until || at > still.tap && at < still.tap + SOON && Math.hypot(x - still.x, y - still.y) < NEAR;
/** Back pressed with something typed in the open sheet. Set while there is one. */
let onBack: ((e: Event) => void) | null = null;
if (typeof window !== 'undefined') {
  addEventListener('pointerdown', (e: PointerEvent) => { down = {at: e.timeStamp, x: e.clientX, y: e.clientY, used: false}; if (early(down.at, down.x, down.y)) e.stopImmediatePropagation(); }, true);
  addEventListener('click', (e: MouseEvent) => { if (!e.detail) return; const at = down.used ? e.timeStamp : down.at; down.used = true; if (early(at, e.clientX, e.clientY)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  addEventListener('hashchange', (e: HashChangeEvent) => onBack?.(e), true); // registered before the screens listen, so they do not change until the person has answered
}

// ---- sheet and toast
type Ui = {open: (n: ReactNode) => void; close: () => void; toast: (m: string) => void};
const Ctx = createContext<Ui>(null!); export const useUi = () => useContext(Ctx);
/** What has been typed into the open sheet: each box, as it was first and as it is now. */
const typed = new Map<object, [first: string, now: string]>();
/** Is something typed into a sheet that closing it would lose? */
export const hasTyping = () => [...typed.values()].some(([a, b]) => a !== b);
type Box = HTMLInputElement; const isBox = (e: EventTarget): e is Box => e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement || e instanceof HTMLSelectElement;
export function UiProvider({children}: {children: ReactNode}) {
  const [node, setNode] = useState<ReactNode>(null), [asking, setAsking] = useState(false), wentBack = useRef(false), [msg, setMsg] = useState(''), t = useRef(0), from = useRef<HTMLElement | null>(null), box = useRef<HTMLDivElement>(null), keep = useRef<HTMLDivElement>(null), was = useRef(false);
  const ui = useRef<Ui>({open: n => { if (!was.current) from.current = document.activeElement as HTMLElement; was.current = true; typed.clear(); holdTaps(); setAsking(false); setNode(n); }, close: () => { if (was.current) holdTaps(); was.current = false; typed.clear(); setAsking(false); setNode(null); setTimeout(() => from.current?.focus?.({preventScroll: true})); }, toast: m => { setMsg(m); clearTimeout(t.current); t.current = window.setTimeout(() => setMsg(''), 3500); }}).current;
  /** Any way out other than the sheet's own buttons: a tap outside, Escape, or moving to another page. */
  const leave = useRef(() => { if (hasTyping()) { (document.activeElement as HTMLElement | null)?.blur?.(); setAsking(true); } else ui.close(); }).current;
  useEffect(() => { if (!node) return; document.body.style.overflow = 'hidden'; if (!box.current?.contains(document.activeElement)) box.current?.focus({preventScroll: true}); const k = (e: KeyboardEvent) => e.key === 'Escape' && leave(), un = (e: BeforeUnloadEvent) => { if (hasTyping()) e.preventDefault(); }; addEventListener('keydown', k); addEventListener('hashchange', leave); addEventListener('beforeunload', un); return () => { document.body.style.overflow = ''; removeEventListener('keydown', k); removeEventListener('hashchange', leave); removeEventListener('beforeunload', un); }; }, [node]);
  // Back with something typed: go to where we were, then ask. Discard goes back after all.
  useEffect(() => { if (!node) return; const here = location.href, k = history.state?.k as number | undefined; let coming = false; const ask = () => { if (!coming) return; coming = false; wentBack.current = true; leave(); };
    onBack = e => { if (coming) { e.stopImmediatePropagation(); if (location.href === here) ask(); return; } if (!hasTyping()) return; e.stopImmediatePropagation(); coming = true; const now = history.state?.k as number | undefined; history.go(k != null && now != null && now < k ? 1 : -1); setTimeout(ask, 1000); };
    return () => { onBack = null; coming = false; }; }, [node]);
  useEffect(() => { if (asking) keep.current?.focus(); }, [asking]);
  const first = (e: {target: EventTarget}) => { if (isBox(e.target) && !typed.has(e.target)) typed.set(e.target, [e.target.value, e.target.value]); }, now = (e: {target: EventTarget}) => { if (isBox(e.target)) typed.set(e.target, [typed.get(e.target)?.[0] ?? '', e.target.value]); };
  return <Ctx.Provider value={ui}>{children}{node && <div className="veil" onClick={e => e.target === e.currentTarget && leave()}><div className="sheet" role="dialog" aria-modal="true" tabIndex={-1} ref={box} inert={asking} onFocusCapture={first} onInputCapture={now}>{node}</div></div>}
    {asking && <div className="veil ask"><div className="sheet" role="alertdialog" aria-modal="true" aria-label="Discard what you typed?" tabIndex={-1} ref={keep}><h2>Discard what you typed?</h2><p>It has not been saved.</p><Pair><Btn danger onClick={() => { const back = wentBack.current; wentBack.current = false; ui.close(); if (back) history.back(); }}>Discard</Btn><Btn main onClick={() => { wentBack.current = false; holdTaps(); setAsking(false); }}>Keep editing</Btn></Pair></div></div>}
    <div className={'toast' + (msg ? ' on' : '')} role="status" aria-live="polite">{msg}</div></Ctx.Provider>;
}

// ---- inputs
export const Text = ({label, value, onChange, area, placeholder, hint, type = 'text', required}: {label: string; value: string; onChange: (v: string) => void; area?: boolean; placeholder?: string; hint?: string; type?: string; required?: boolean}) => <label className="field"><span>{label}{required && ' (needed)'}</span>{area ? <textarea value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} /> : <input type={type} value={value} placeholder={placeholder} autoComplete="off" onChange={e => onChange(e.target.value)} />}{hint && <small>{hint}</small>}</label>;
export const Pick = ({label, value, options, onChange, none}: {label: string; value: string; options: [string, string][]; onChange: (v: string) => void; none?: string}) => <label className="field"><span>{label}</span><select value={value} onChange={e => onChange(e.target.value)}>{none != null && <option value="">{none}</option>}{options.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>;

const FR = ['1/16','1/8','3/16','1/4','5/16','3/8','7/16','1/2','9/16','5/8','11/16','3/4','13/16','7/8','15/16'];
const BARE = /^-?(\d+\.?\d*|\.\d+)$/;
/** A typed length as the app understood it, in feet and inches and in mm. A figure that is not a clean fraction says so. */
export function understood(v: number, metric: boolean): string { const den = [16, 32, 64].find(d => Math.abs(Math.round(v * d) / d - v) < 1e-6), ft = Math.abs(v) >= 12 ? calc.fmtFtIn(v, den ?? 16) : calc.fmtFrac(v, den ?? 16), inch = den ? ft : `${dec(v)}, about ${ft}`; return metric ? `${mm(v)} · ${inch}` : `${inch} · ${mm(v)}`; }
/** Glove keypad. len = feet, inches, fractions or mm. num = signed decimal. */
function Keypad({label, note, cancel = 'Cancel', left, kind, value, unit, metric, done}: {label: string; /** what to measure to, read before typing */ note?: string; cancel?: string; left?: () => void; kind: 'len' | 'num'; value: string; unit: string; /** a bare length is mm, not inches */ metric: boolean; done: (v: string) => void}) {
  const ui = useUi(), [t, setT] = useState(value), me = useRef({}), finished = useRef(false), fresh = useRef(true), signed = useRef(false), L = kind === 'len';
  // With the app set to mm, 500 means 500 mm. The unit is stored with the number, so changing the setting later cannot change what was typed.
  const full = (x: string) => L && metric && BARE.test(x.trim()) ? `${x.trim()} mm` : x.trim();
  const v = t.trim() === '' ? null : L ? calc.parseLen(full(t)) : /^-?(\d+\.?\d*|\.\d+)$/.test(t.trim()) ? +t : null, ok = v !== null;
  useLayoutEffect(() => { holdTaps(true); return () => { if (!finished.current) left?.(); }; }, []); useEffect(() => { typed.set(me.current, [value, t]); }, [t]); // what is typed here counts as typed, so a tap outside asks first
  const hit = (k: string) => {
    // The first digit replaces the old number. Tapping ± first flips the sign and the next digit still replaces the number, so 2, ±, 5 is -5 and never -25.
    if (k === '±') { if (fresh.current) signed.current = true; return setT(t => t.startsWith('-') ? t.slice(1) : '-' + t); }
    const f = fresh.current, neg = signed.current; fresh.current = false; setT(t => { const start = f ? (neg && t.startsWith('-') ? '-' : '') : t;
    if (FR.includes(k)) { const b = start; return /\d+\/\d+"?$/.test(b) ? b.replace(/\d+\/\d+"?$/, k) : /\d$/.test(b) ? b + '-' + k : b + k; }
    switch (k) { case '⌫': return t.slice(0, -1); case 'C': return ''; case 'mm': return /mm$/.test(t) ? t.replace(/\s*mm$/, '') : t + ' mm'; case 'in': return /"$/.test(t) ? t : t.replace(/\s*mm$/, '') + '"'; case "' ft": return t.includes("'") ? t : t + "' "; case '– in': return t + '-'; default: return start + k; } }); };
  const end = () => { if (t.trim() !== '' && !ok) return ui.toast('That is not a complete number yet.'); finished.current = true; ui.close(); done(full(t)); };
  const keys = L ? ['7','8','9',"' ft",'4','5','6','– in','1','2','3','⌫','0','.','/','C'] : ['7','8','9','⌫','4','5','6','C','1','2','3','±','0','.'];
  const read = <p className={'read' + (ok ? '' : ' wait')} role="status">{t.trim() === '' ? 'Enter a value' : !ok ? 'Not a complete number yet' : L ? understood(v!, metric) : `${t.trim()} ${unit}`}</p>;
  return <><h2>{label}</h2>{note && <p className="small">{note}</p>}<div className="lcd" aria-live="polite">{t || '\u00a0'}</div>
    {!L && read}<div className="pad">{keys.map(k => <button key={k} data-k={k} onClick={() => hit(k)}>{k}</button>)}{!L && <button className="ok" data-k="ok" onClick={end}>Done</button>}</div>
    {L && <><div className="pad frs">{FR.map(k => <button key={k} data-k={k} onClick={() => hit(k)}>{k}</button>)}</div><div className="padend">{read}<div className="pad"><button className="sm" onClick={ui.close}>{cancel}</button><button className="sm" data-k={metric ? 'in' : 'mm'} onClick={() => hit(metric ? 'in' : 'mm')}>{metric ? 'inches' : 'mm'}</button><button className="ok" data-k="ok" onClick={end}>Done</button></div></div></>}</>;
}
/** The same keypad for a length, opened from something other than a NumField. */
export function useLengthPad() { const ui = useUi(); return (label: string, value: string, done: (v: string) => void, note?: string, /** what the way out is called, and what happens on any way out but Done */ cancel?: string, left?: () => void) => { const metric = getSettings().units === 'mm'; ui.open(<Keypad key={Math.random()} label={label} note={note} cancel={cancel} left={left} kind="len" metric={metric} value={metric && BARE.test(value) ? value + '"' : value} unit="" done={done} />); }; }
/** A big button showing a value; tapping opens the keypad. `value` is the text as typed; `show` is how to display it. */
export function NumField({label, kind, value, unit = '', placeholder = 'Tap to enter', show, side, inches, onChange}: {label: string; /** a bare number is inches here even in mm mode */ inches?: boolean; kind: 'len' | 'num'; value: string; unit?: string; placeholder?: string; show?: string; side?: string; onChange: (v: string) => void}) {
  const ui = useUi(), metric = kind === 'len' && !inches && getSettings().units === 'mm';
  return <div className="field"><span>{label}</span><button type="button" className={'inp' + (value === '' ? ' none' : '')} data-field={label} aria-label={`${label}: ${value === '' ? 'not entered' : show ?? value} ${unit}`} onClick={() => ui.open(<Keypad label={label} kind={kind} metric={metric} value={metric && BARE.test(value) ? value + '"' : value} unit={unit} done={onChange} />)}>{value === '' ? placeholder : show ?? value}<i>{side ?? unit}</i></button></div>;
}
export function useSizePicker() { const ui = useUi(); return (current: string, done: (s: string) => void, title = 'Pipe size') => ui.open(<><h2>{title}</h2><div className="sizes">{SIZES.map(s => <button key={s} aria-pressed={s === current} onClick={() => { ui.close(); done(s); }}>{s}"<small>DN {DN[s]}</small></button>)}</div><Btn onClick={ui.close}>Close</Btn></>); }
