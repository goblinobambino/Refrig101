/**
 * Opens a stored document, PDF or picture, one page at a time.
 * Knows nothing about the database or the screens. Everything it needs is in public/pdfjs, so it works with no internet.
 */
export type ProblemKind = 'password' | 'damaged' | 'short' | 'missing' | 'too-big' | 'wrong-type' | 'storage' | 'rule' | 'cancelled' | 'unknown';
/** An error whose message is written for the person holding the phone. */
export class FileProblem extends Error { constructor(public kind: ProblemKind, message: string) { super(message); this.name = 'FileProblem'; } }
export const MIMES = {pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg'} as const;
/** A cautious guess, not tested on a real iPhone: a 139 MB scan took over 1 GB of memory in a desktop browser while paging. */
export const MAX_BYTES = 100e6;

export type Clip = {x: number; y: number; w: number; h: number};
export type Drawing = {done: Promise<void>; cancel: () => void};
export type OpenDoc = {
  pages: number;
  /** Page size in its own units. */
  size(page: number): Promise<{w: number; h: number}>;
  /** Draws a page, or the part of it inside `clip` (in canvas pixels at that scale). */
  draw(page: number, canvas: HTMLCanvasElement, scale: number, clip?: Clip): Drawing;
  text(page: number): Promise<string>;
  close(): void;
};

/** What a file really is, from its first bytes. Phones often get the name or type wrong. */
export function sniff(b: Uint8Array): string | null {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return MIMES.png;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return MIMES.jpg;
  const head = String.fromCharCode(...b.subarray(0, 1024));
  if (head.includes('%PDF-')) return MIMES.pdf;
  return /^....ftyp(heic|heix|hevc|mif1|msf1|heim|heis)/s.test(head) ? 'image/heic' : null;
}

export function plain(e: unknown): FileProblem {
  if (e instanceof FileProblem) return e;
  if (/is not saving anything/.test(String((e as Error)?.message))) return new FileProblem('storage', (e as Error).message);
  const name = (e as Error)?.name ?? '', msg = String((e as Error)?.message ?? e);
  if (name === 'PasswordException') return new FileProblem('password', 'This PDF is locked with a password, so the app cannot open it. Open it in the app it came from, save or print a copy to PDF without the password, then add that copy.');
  if (name === 'InvalidPDFException' || name === 'FormatError' || /Invalid (PDF|page|root|XRef)|XRefParse|MissingData/i.test(name + msg)) return new FileProblem('damaged', 'This PDF is damaged or did not download completely. Download it again from where you got it, then add the new copy.');
  if (name === 'QuotaExceededError' || /quota|out of storage|did not save completely|disk.*full/i.test(msg)) return new FileProblem('storage', 'There is not enough free space on this phone to save the file. Free up some space and try again.');
  if (name === 'NotFoundError' || name === 'NotReadableError') return new FileProblem('missing', 'The file could not be read from this phone. If it is kept in iCloud, open it once in the Files app so it downloads, then try again.');
  if (/dynamically imported module|Importing a module|fake worker|Failed to fetch|Load failed/i.test(msg)) return new FileProblem('missing', 'The document viewer is not fully stored on this phone yet. Open the app once with internet, then try again.');
  if (e instanceof RangeError || /memory|allocation/i.test(msg)) return new FileProblem('too-big', 'This file is too big for the phone to open. Split it into smaller parts, or save only the chapters you need, then add those.');
  return new FileProblem('unknown', 'The app could not open this file. Close the app, open it again and retry. If it still fails, add a fresh copy of the file.');
}

type Lib = typeof import('pdfjs-dist');
let lib: Promise<Lib> | null = null;
const browser = () => typeof document !== 'undefined' && typeof Worker !== 'undefined';
const load = () => (lib ??= (import('pdfjs-dist/legacy/build/pdf.mjs') as Promise<Lib>).then(l => { if (browser()) l.GlobalWorkerOptions.workerSrc = new URL('pdfjs/pdf.worker.js', document.baseURI).href; return l; }).catch(e => { lib = null; throw e; }));

async function openPdf(file: Blob): Promise<OpenDoc> {
  const L = await load();
  // The file is handed over in parts as pages are opened, but pdf.js sets aside room for all of it, so the whole size counts against the phone's memory.
  let broke!: (e: unknown) => void; const broken = new Promise<never>((_, no) => { broke = no; }); broken.catch(() => {});
  const range = new (class extends L.PDFDataRangeTransport { requestDataRange(a: number, b: number) { file.slice(a, b).arrayBuffer().then(d => this.onDataRange(a, new Uint8Array(d)), broke); } })(file.size, null);
  const at = (d: string) => browser() ? new URL(`pdfjs/${d}/`, document.baseURI).href : undefined;
  const task = L.getDocument({range, rangeChunkSize: 1 << 18, disableStream: true, disableAutoFetch: true, verbosity: 0, cMapUrl: at('cmaps'), standardFontDataUrl: at('standard_fonts'), wasmUrl: at('wasm'), iccUrl: at('iccs'),
    // iPhones cannot hold a picture over 16.7 million pixels. Bigger scans are reduced instead of coming up blank.
    ...(browser() ? {canvasMaxAreaInBytes: 16777216 * 4} : {})});
  const close = () => { void task.destroy().catch(() => {}); };
  try {
    const pdf = await Promise.race([task.promise, broken]), page = (n: number) => Promise.race([pdf.getPage(n), broken]);
    let held = await page(1); // a broken file often opens but has no readable page
    return {
      pages: pdf.numPages, close,
      size: async n => { const v = (await page(n)).getViewport({scale: 1}); return {w: v.width, h: v.height}; },
      draw: (n, canvas, scale, clip) => {
        let stop = false, job: {cancel: () => void} | null = null;
        const done = (async () => {
          const p = await page(n); if (stop) return; if (held !== p) { held.cleanup(); held = p; } const viewport = p.getViewport({scale});
          canvas.width = Math.round(clip?.w ?? viewport.width); canvas.height = Math.round(clip?.h ?? viewport.height);
          const r = p.render({canvas, viewport, transform: clip ? [1, 0, 0, 1, -clip.x, -clip.y] : undefined, background: '#fff'}); job = r;
          try { await Promise.race([r.promise, broken]); } catch (e) { if ((e as Error)?.name !== 'RenderingCancelledException') throw e; }
        })();
        return {done, cancel: () => { stop = true; job?.cancel(); }};
      },
      text: async n => { const p = await page(n), t = await Promise.race([p.getTextContent(), broken]); p.cleanup(); return tidy(t.items.map(i => 'str' in i ? i.str + (i.hasEOL ? '\n' : '') : '').join('')); },
    };
  } catch (e) { close(); throw e; }
}
/** Removes control characters and runs of spaces, which some manuals are full of. */
const tidy = (s: string) => s.replace(/[\u0000-\u0008\u000b-\u001f\u00ad\ufffd]/g, '').replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

async function openImage(file: Blob, mime: string): Promise<OpenDoc> {
  const url = URL.createObjectURL(new Blob([await file.arrayBuffer()], {type: mime})), img = new Image(); img.src = url;
  const close = () => { img.src = ''; URL.revokeObjectURL(url); };
  try { await img.decode(); if (!img.naturalWidth) throw new Error(); } catch { close(); throw new FileProblem('damaged', 'This picture is damaged or too large to show. Take or download it again, then add the new copy.'); }
  return {
    pages: 1, close, size: async () => ({w: img.naturalWidth, h: img.naturalHeight}), text: async () => '',
    draw: (_n, canvas, scale, c) => {
      const w = img.naturalWidth * scale, h = img.naturalHeight * scale; canvas.width = Math.round(c?.w ?? w); canvas.height = Math.round(c?.h ?? h);
      const g = canvas.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height); g.imageSmoothingQuality = 'high'; g.drawImage(img, -(c?.x ?? 0), -(c?.y ?? 0), w, h);
      return {done: Promise.resolve(), cancel: () => {}};
    },
  };
}
export async function openDoc(file: Blob, mime: string): Promise<OpenDoc> {
  try { return await (mime === MIMES.pdf ? openPdf(file) : openImage(file, mime)); } catch (e) { throw plain(e); }
}
