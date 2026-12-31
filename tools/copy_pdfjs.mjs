/** Copies the parts of pdf.js that must be separate files into public/pdfjs, so manuals open with no internet.
 *  Run after every install and before every build: node tools/copy_pdfjs.mjs
 *  The "legacy" build is used because it carries the pieces older iPhones are missing. */
import {cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), from = join(root, 'node_modules/pdfjs-dist'), to = join(root, 'public/pdfjs');
rmSync(to, {recursive: true, force: true}); mkdirSync(to, {recursive: true});
// .js, not .mjs: some web hosts send .mjs with a type the browser refuses to run.
writeFileSync(join(to, 'pdf.worker.js'), readFileSync(join(from, 'legacy/build/pdf.worker.min.mjs'), 'utf8').replace(/\n?\/\/# sourceMappingURL=.*\s*$/, '\n'));
for (const d of ['cmaps', 'standard_fonts', 'iccs']) cpSync(join(from, d), join(to, d), {recursive: true}); // fonts and character maps for manuals that do not carry their own
// wasm: decoders for scanned pages (JBIG2, JPEG 2000) and colour. The PDF scripting engine (quickjs) is left out on purpose: the app never runs code inside a PDF.
mkdirSync(join(to, 'wasm')); for (const f of readdirSync(join(from, 'wasm'))) if (!/quickjs/i.test(f)) cpSync(join(from, 'wasm', f), join(to, 'wasm', f));
cpSync(join(from, 'LICENSE'), join(to, 'LICENSE'));
const version = JSON.parse(readFileSync(join(from, 'package.json'), 'utf8')).version; writeFileSync(join(to, 'VERSION'), version + '\n');
console.log('pdf.js ' + version + ' copied to public/pdfjs');
