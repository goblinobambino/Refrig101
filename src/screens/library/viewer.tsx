/** Shows a stored PDF or picture one page at a time, so a phone only ever holds one page in memory. */
import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {openDoc, plain, type Drawing, type OpenDoc} from '../../domain/pdf';
import {Btn, Callout, Text, useUi} from '../../ui/kit';
import './library.css';

const MAX_PIXELS = 8e6, MAX_ZOOM = 8, STEPS = [1, 1.5, 2, 3, 4, 6, 8];
type Shown = {doc: OpenDoc; page: number; w: number; h: number};
const drop = (c: HTMLCanvasElement | null) => { if (c) { c.width = c.height = 0; c.remove(); } }; // Safari only gives the memory back once the size is zero

export function Viewer({id, load, mime, name, page, onPage, onAddSpec, old}: {
  /** changes when a different file should be opened */ id: string; load: () => Promise<Blob>; mime: string; name: string; page: number; onPage: (n: number) => void; /** offers to copy a figure out of the page on the screen */ onAddSpec?: (n: number) => void;
  /** set on a superseded revision: shown above every page */ old?: {text: string; to: string; label: string} | null}) {
  const ui = useUi(), [doc, setDoc] = useState<{id: string; d: OpenDoc} | null>(null), [shown, setShown] = useState<Shown | null>(null), [err, setErr] = useState(''), [slow, setSlow] = useState(false), [busy, setBusy] = useState(true), [retry, setRetry] = useState(0);
  const [zoom, setZoom_] = useState(1), [fit, setFit] = useState(0), [full, setFull] = useState(false);
  const box = useRef<HTMLDivElement>(null), leaf = useRef<HTMLDivElement>(null), base = useRef<HTMLCanvasElement | null>(null), sharp = useRef<HTMLCanvasElement | null>(null), anchor = useRef<{fx: number; fy: number; x: number; y: number} | null>(null), loader = useRef(load); loader.current = load;
  const d = doc?.id === id ? doc.d : null, pages = d?.pages ?? 0, n = Math.min(Math.max(1, page), pages || page);

  useEffect(() => { // open the file
    let off = false, open: OpenDoc | null = null; setErr(''); setSlow(false); setShown(null); setBusy(true); setZoom_(1);
    const t = setTimeout(() => setSlow(true), 12000);
    (async () => { try { const o = await openDoc(await loader.current(), mime); if (off) return o.close(); open = o; setDoc({id, d: o}); } catch (e) { if (!off) setErr(plain(e).message); } finally { clearTimeout(t); if (!off) setSlow(false); } })();
    return () => { off = true; clearTimeout(t); open?.close(); setDoc(null); drop(base.current); drop(sharp.current); base.current = sharp.current = null; };
  }, [id, mime, retry]);
  useEffect(() => { // find the size of the page asked for
    if (!d) return; let off = false; setBusy(true); setErr('');
    d.size(n).then(s => { if (!off) { box.current?.scrollTo(0, 0); setShown({doc: d, page: n, ...s}); } }, e => { if (!off) { setBusy(false); setErr(plain(e).message); } }); return () => { off = true; };
  }, [d, n]);
  useEffect(() => { // room available: changes when the phone is turned or full screen opens
    const b = box.current; if (!b) return; const ro = new ResizeObserver(() => { const w = b.clientWidth; setFit(f => Math.abs(f - w) > 1 ? w : f); }); ro.observe(b); return () => ro.disconnect();
  }, [err]);

  const w = fit * zoom, h = shown ? w * shown.h / shown.w : 0, dpr = Math.min(3, globalThis.devicePixelRatio || 1);
  const want = shown ? w / shown.w * dpr : 0, cap = shown ? Math.sqrt(MAX_PIXELS / (shown.w * shown.h)) : 0, capped = want > cap * 1.05;

  useLayoutEffect(() => { // keep the same spot under the finger while zooming
    const b = box.current, a = anchor.current; anchor.current = null; if (!b || !a) return; b.scrollLeft = a.fx * w - a.x; b.scrollTop = a.fy * h - a.y;
  }, [w, h]);
  useEffect(() => { // draw the whole page
    if (!shown || !fit || shown.doc !== d) return; let job: Drawing | null = null, off = false; const c = document.createElement('canvas'), first = base.current?.dataset.page !== String(shown.page);
    c.dataset.page = String(shown.page); if (first) setBusy(true);
    const t = setTimeout(() => { job = shown.doc.draw(shown.page, c, Math.min(want, cap));
      job.done.then(() => { if (off) return drop(c); drop(base.current); base.current = c; leaf.current?.prepend(c); setBusy(false); }, e => { drop(c); if (!off) { setBusy(false); setErr(plain(e).message); } });
    }, first ? 0 : 180);
    return () => { off = true; clearTimeout(t); job?.cancel(); };
  }, [shown, d, Math.round(Math.min(want, cap) * 1000), !fit]);
  useEffect(() => { // zoomed past what one picture can hold: draw just the part on the screen at full sharpness
    const b = box.current; if (!b || !shown || !capped || busy) return; let job: Drawing | null = null, t = 0, off = false;
    const redraw = () => { clearTimeout(t); t = window.setTimeout(() => {
      job?.cancel(); const x = Math.max(0, b.scrollLeft), y = Math.max(0, b.scrollTop), vw = Math.min(b.clientWidth, w - x), vh = Math.min(b.clientHeight, h - y); if (vw <= 0 || vh <= 0) return;
      const c = document.createElement('canvas'); c.className = 'sharp'; Object.assign(c.style, {left: x + 'px', top: y + 'px', width: vw + 'px', height: vh + 'px'});
      const mine = job = shown.doc.draw(shown.page, c, want, {x: x * dpr, y: y * dpr, w: vw * dpr, h: vh * dpr});
      mine.done.then(() => { if (off || job !== mine) return drop(c); drop(sharp.current); sharp.current = c; leaf.current?.append(c); }, () => drop(c)); // the softer full page stays on screen
    }, 220); };
    redraw(); b.addEventListener('scroll', redraw, {passive: true}); return () => { off = true; clearTimeout(t); job?.cancel(); b.removeEventListener('scroll', redraw); drop(sharp.current); sharp.current = null; };
  }, [shown, capped, busy, w, h, want, dpr]);

  const zoomTo = useCallback((z: number, at?: {x: number; y: number}) => { const b = box.current; z = Math.min(MAX_ZOOM, Math.max(1, z)); if (!b) return; const r = at ?? {x: b.clientWidth / 2, y: b.clientHeight / 2}, W = leaf.current?.offsetWidth || 1, H = leaf.current?.offsetHeight || 1; anchor.current = {fx: (b.scrollLeft + r.x) / W, fy: (b.scrollTop + r.y) / H, ...r}; setZoom_(z); }, []);
  const live = useRef(zoom); live.current = zoom;
  useEffect(() => { // two-finger zoom. The page itself does not zoom, so the buttons stay put.
    const b = box.current; if (!b) return; let from = 0, z0 = 1;
    const gap = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    const down = (e: TouchEvent) => { if (e.touches.length === 2) { from = gap(e); z0 = live.current; } }, up = (e: TouchEvent) => { if (e.touches.length < 2) from = 0; };
    const move = (e: TouchEvent) => { if (e.touches.length !== 2 || !from) return; e.preventDefault(); const r = b.getBoundingClientRect(); zoomTo(z0 * gap(e) / from, {x: (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left, y: (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top}); };
    b.addEventListener('touchstart', down, {passive: true}); b.addEventListener('touchmove', move, {passive: false}); b.addEventListener('touchend', up); b.addEventListener('touchcancel', up);
    return () => { b.removeEventListener('touchstart', down); b.removeEventListener('touchmove', move); b.removeEventListener('touchend', up); b.removeEventListener('touchcancel', up); };
  }, [zoomTo, err]);
  useEffect(() => { if (!full) return; const was = document.body.style.overflow; document.body.style.overflow = 'hidden'; const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.veil')) setFull(false); }; addEventListener('keydown', k); return () => { document.body.style.overflow = was; removeEventListener('keydown', k); }; }, [full]);

  const goTo = () => ui.open(<GoTo pages={pages} page={n} done={v => { ui.close(); onPage(v); }} />);
  return <div className={'viewer' + (full ? ' full' : '') + (old ? ' stale' : '')} role="group" aria-label={name}>
    {old && <div className="oldrev" role="alert"><b>⚠ OLD REVISION. DO NOT WORK FROM THIS.</b><span>{old.text}</span><a href={old.to}>{old.label}</a></div>}
    {err ? <><Callout kind="warn" title={d ? `Page ${n} could not be shown` : 'This document did not open'}>{err}</Callout><Btn onClick={() => { setErr(''); setRetry(r => r + 1); }}>Try again</Btn></>
      : <div className="pdf" ref={box} tabIndex={0} aria-label={`Page ${n}`} aria-busy={busy}>
        <div className="leaf" ref={leaf} style={{width: w || '100%', height: h || 320}} />
        {busy && <div className="wait" role="status">{d ? `Loading page ${n}` : 'Opening the document'}{slow && <span>This is taking longer than usual. Large manuals can take a while.</span>}</div>}
      </div>}
    {old && !err && <p className="oldstrip">Old revision. Do not work from this.</p>}
    {pages > 1 && <div className="bar"><button disabled={n <= 1} onClick={() => onPage(n - 1)} aria-label="Previous page">‹ Prev</button><button className="page" onClick={goTo} aria-label={`Page ${n} of ${pages}. Go to a page`}>Page {n} of {pages}</button><button disabled={n >= pages} onClick={() => onPage(n + 1)} aria-label="Next page">Next ›</button></div>}
    {(!err || full) && <div className="bar zoom"><button disabled={zoom <= 1} aria-label="Zoom out" onClick={() => zoomTo([...STEPS].reverse().find(s => s < zoom - .01) ?? 1)}>−</button><button className="page" onClick={() => zoomTo(1)} aria-label={`Zoom ${Math.round(zoom * 100)} percent. Fit to width`}>{Math.round(zoom * 100)}%</button><button disabled={zoom >= MAX_ZOOM} aria-label="Zoom in" onClick={() => zoomTo(STEPS.find(s => s > zoom + .01) ?? MAX_ZOOM)}>+</button><button onClick={() => setFull(f => !f)} aria-pressed={full}>{full ? 'Close' : 'Full screen'}</button></div>}
    {onAddSpec && d && !err && <button className="btn addspec" disabled={busy} onClick={() => onAddSpec(n)}>Add a spec from this page</button>}
  </div>;
}
function GoTo({pages, page, done}: {pages: number; page: number; done: (n: number) => void}) {
  const [v, setV] = useState(String(page)), n = /^\d+$/.test(v.trim()) ? +v : 0, ok = n >= 1 && n <= pages;
  return <form onSubmit={e => { e.preventDefault(); if (ok) done(n); }}><h2>Go to page</h2><Text label={`Page, 1 to ${pages}`} type="number" value={v} onChange={setV} hint={v.trim() && !ok ? `This document has ${pages} pages.` : undefined} /><Btn main type="submit" disabled={!ok}>Go</Btn></form>;
}
