// Drives the built app like a phone: loads once online, then server OFF and browser restarted, then uses it. Run `npm run build` first.
// node tests/e2e.cjs [folder for screenshots]
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
const {chromium, devices} = pw, http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '../dist'), SHOTS = process.argv[2], PORT = 8124, BASE = `http://localhost:${PORT}/field/`;
const T = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm', '.pdf': 'application/pdf'};
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log(c ? 'PASS' : 'FAIL', m); };
let served = 0, newer = false, trick = {}; // `newer`: a new version is published. `trick[file]`: 'stale' hands out an old copy, a number answers with that error
// The app is served from two folders of one site, as two copies of it would be.
const FOLDERS = ['/field/', '/other/'], sha = d => require('crypto').createHash('sha256').update(d).digest('hex'), MARK = '<!-- new -->';
const serve = () => new Promise(done => { const s = http.createServer((q, r) => { served++; const p = decodeURIComponent(q.url.split('?')[0]), f = FOLDERS.find(x => p.startsWith(x)), rel = f && (p.slice(f.length) || 'index.html'), t = trick[rel]; if (!f || typeof t === 'number') { r.writeHead(t || 404); return r.end(); }
  fs.readFile(path.join(ROOT, rel), (e, d) => { if (e) { r.writeHead(404); return r.end(); } const page = () => String(fs.readFileSync(path.join(ROOT, 'index.html'))) + MARK;
    if (newer && rel === 'sw.js') d = String(d).replace(/VERSION = '\w+'/, "VERSION = 'newer00001'").replace(/(\["\.\/","|\['\.\/','|\["\.\/",\s*")[0-9a-f]{64}/, (_, a) => a + sha(page())); if (newer && rel === 'index.html' && t !== 'stale') d = page();
    r.writeHead(200, {'content-type': T[path.extname(rel)] || 'application/octet-stream', 'cache-control': 'max-age=600'}); r.end(d); }); }); s.listen(PORT, () => done(s)); });
const stop = s => { s.closeAllConnections(); return new Promise(r => s.close(r)); };

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fr-')), {defaultBrowserType, ...phone} = devices['iPhone 14'], errs = [];
  const open = (o = {}) => chromium.launchPersistentContext(o.dir ?? dir, {...phone, acceptDownloads: true, ...o});
  const watch = (pg, quiet) => { pg.setDefaultTimeout(6000); pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => m.type() === 'error' && !quiet && errs.push(m.text() + ' ' + m.location().url)); pg.on('request', r => { if (!FOLDERS.some(f => r.url().startsWith(`http://localhost:${PORT}${f}`)) && !/^(data|blob):/.test(r.url())) errs.push('outside request ' + r.url()); }); return pg; };
  const go = async (pg, h) => { await pg.evaluate(x => { location.hash = x; }, h); await pg.waitForTimeout(150); };
  const text = pg => pg.innerText('main'), has = (pg, re) => pg.waitForFunction(([s, f]) => new RegExp(s, f).test(document.querySelector('main').innerText), [re.source, re.flags]).then(() => true, () => false);

  // ---- first visit, online
  let srv = await serve(), ctx = await open(), pg = watch(await ctx.newPage()), t0 = Date.now(); await pg.goto(BASE + '#/settings');
  await pg.waitForSelector('#offline[data-state=ready]', {timeout: 20000}); ok(true, `first load stores every file and says ready (${Date.now() - t0} ms)`);
  await go(pg, '#/pipe?size=2'); await pg.click('main button:has-text("Favourite")'); await pg.click('text=Add note'); await pg.fill('.sheet textarea', 'Header by door 4 <b>not bold</b>'); await pg.click('text=Save note'); ok(await has(pg, /<b>not bold<\/b>/), 'note saved, shown as plain text');
  await pg.click('text=/Sources .* and checking/'); await pg.click('text=I checked this against a source'); await pg.click('text=Save as verified'); ok(await pg.locator('.sheet .callout.warn').count(), 'cannot be verified without a source and a page');
  await pg.getByLabel('Source title').fill('ASME B36.10M'); await pg.getByLabel('Page or section').fill('Table 1'); await pg.click('text=Save as verified'); ok(await has(pg, /You checked this on/), 'verified by the person, with the source shown');
  await go(pg, '#/e/hot-gas-defrost'); await pg.waitForTimeout(600); await ctx.close(); await stop(srv); served = 0;

  // ---- airplane mode, app restarted
  ctx = await open(); pg = watch(await ctx.newPage()); t0 = Date.now(); await pg.goto(BASE); ok(await has(pg, /Toolbox/) && await has(pg, /2" · Pipe size/), `opens with the server switched off, favourite and recent there (${Date.now() - t0} ms)`); ok(await has(pg, /Recently viewed\s+Hot gas defrost/), 'recently viewed survives');
  await go(pg, '#/pipe'); ok(await has(pg, /You checked this on .*ASME B36.10M, Table 1/), 'verification survives'); ok(await has(pg, /Header by door 4/), 'note survives');
  await go(pg, '#/search'); await pg.fill('input[type=search]', '2" elbow'); await pg.waitForSelector('text=Showing 2" pipe size'); const first = await pg.locator('main a.row').first(); const label = await first.innerText(); await first.click(); await pg.waitForTimeout(200); ok(/elbow/i.test(label) && /size=2$/.test(pg.url()) && /2"/.test(await text(pg)), '2" elbow opens an elbow at size 2');
  await pg.goBack(); ok(await has(pg, /Showing 2" pipe size/), 'Back returns to the results'); await pg.fill('input[type=search]', 'coalescing'); ok(await has(pg, /Inside documents[\s\S]*Page 2/), 'finds a word inside a PDF, with its page'); await pg.click('main a.row'); await pg.waitForSelector('.viewer canvas'); await pg.waitForTimeout(700);
  ok(await pg.evaluate(() => [...document.querySelectorAll('.viewer canvas')].some(c => c.width > 50 && new Set(c.getContext('2d').getImageData(0, 0, c.width, c.height / 3 | 0).data).size > 3)), 'the PDF page is drawn offline'); ok(/of 3/.test(await text(pg)) && /2/.test(await pg.innerText('.viewer .bar .page')), 'opened at that page');
  await pg.evaluate(() => { location.hash = '#/search?q=door'; }); ok(await has(pg, /Your notes[\s\S]*Header by door/), 'search finds the note');
  await go(pg, '#/e/high-head-pressure'); ok(await has(pg, /Sample text/) && await has(pg, /Possible cause/) && await has(pg, /Engineering explanation/), 'entry shows sample banner and what kind of claim each part is');

  // ---- backup out, wipe, back in
  await go(pg, '#/settings'); await pg.click('text=Make a backup'); await pg.waitForSelector('text=Save or share it'); const [dl] = await Promise.all([pg.waitForEvent('download'), pg.click('text=Save or share it')]), zip = path.join(dir, 'b.zip'); await dl.saveAs(zip);
  await go(pg, '#/saved?tab=notes'); await pg.click('.note >> text=Delete'); await pg.click('.sheet >> text=Delete note'); ok(await has(pg, /No notes yet/), 'note deleted'); await go(pg, '#/settings');
  await pg.setInputFiles('input[type=file]', {name: 'x.zip', mimeType: 'application/zip', buffer: Buffer.from('nope')}); ok(await has(pg, /not a backup from this app/), 'refuses a file that is not a backup');
  await pg.setInputFiles('input[type=file]', zip); await pg.waitForSelector('text=Replace with the backup'); await pg.waitForTimeout(400); ok(/The 1 check in it will count as yours\.\s+Only restore a backup you made/.test(await pg.innerText('.sheet')), 'says the checks in a backup will count as yours'); await pg.click('text=Replace with the backup'); ok(await has(pg, /Restored the backup/), 'backup restores'); await go(pg, '#/saved?tab=notes'); ok(await has(pg, /Header by door 4/), 'the note is back');

  // ---- a second window at the same time
  const two = watch(await ctx.newPage(), true); await two.goto(BASE); ok(await has(two, /Nothing you save now will be kept/) && await has(two, /Toolbox/), 'a second window says plainly that nothing will be kept'); await two.close();

  // ---- every screen at 320 px, light and dark
  { const tap = async (f, keys) => { await pg.click(`[data-field="${f}"]`); await pg.waitForTimeout(450); for (const k of keys) await pg.click(`[data-k="${k}"]`); await pg.click('[data-k=ok]'); return pg.innerText(`[data-field="${f}"]`); }; const T = 'Suction line temperature', S = 'Set (the offset)';
    await go(pg, '#/r717'); await tap('Site elevation', ['3', '5', '0', '0']); await tap(T, ['2']); ok(/^-5/.test(await tap(T, ['±', '5'])), 'keypad: plus-minus then 5 over an old 2 is -5, not -25');
    await go(pg, '#/calc/offset'); await tap(S, ['1', '0']); await pg.click('.seg button:has-text("mm")'); ok(/^254 mm/.test(await tap(S, [])), 'keypad: 10 typed as inches stays 10 inches after switching to mm'); ok(/^500 mm/.test(await tap(S, ['5', '0', '0'])), 'keypad: 500 typed in mm mode is 500 mm'); await pg.click('.seg button:has-text("Fraction")'); ok(/19.685/.test(await pg.innerText(`[data-field="${S}"]`)), 'keypad: and is still 500 mm after switching back'); }
  await pg.setViewportSize({width: 320, height: 640}); const routes = await pg.evaluate(async () => { const s = new Set(['#/', '#/search', '#/search?q=elbow', '#/saved', '#/saved?tab=notes', '#/saved?tab=recent', '#/settings', '#/sources', '#/assistant', '#/drawings', '#/drawings/bw-90lr', '#/makers', '#/docs', '#/doc/sample-service-manual?rev=sample-service-manual-a', '#/checks', '#/r717', '#/calc', '#/pipe', '#/threads', '#/fittings/threaded', '#/fittings/buttweld', '#/fittings/socketweld', '#/fittings/flanges', '#/nonsense', '#/e/gone', '#/e/pipe', '#/e/supports', '#/e/r717', '#/maker/frick', '#/maker/sample-maker', '#/model/sample-model-1', ...['systems', 'mechanical', 'equipment', 'troubleshooting', 'calculators', 'electrical', 'knowledge', 'drawings'].map(x => '#/s/' + x)]); return [...s]; });
  const seen = new Set(routes), small = new Set(), wide = []; for (let i = 0; i < routes.length; i++) { const h = routes[i]; await go(pg, h); await pg.waitForTimeout(60);
    const r = await pg.evaluate(() => ({w: document.documentElement.scrollWidth - innerWidth, junk: (document.querySelector('main').innerText.match(/.{0,20}\b(NaN|undefined|Infinity|\[object).{0,10}/) || [])[0], broke: /did not open|Something went wrong/.test(document.querySelector('main').innerText), h1: document.querySelectorAll('h1').length, small: [...document.querySelectorAll('main button, main summary, .tabs a, .top a, main a.row, main a.btn, .toolbox a')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 47.5).map(b => b.className + ' ' + b.textContent.slice(0, 30)), links: [...document.querySelectorAll('main a[href^="#/"]')].map(a => a.getAttribute('href'))}));
    if (r.w > 0) wide.push(`${h} ${r.w}px`); if (r.junk) ok(false, `bad text on ${h}: ${r.junk}`); if (r.broke) ok(false, `${h} did not open`); if (r.h1 !== 1) ok(false, `${h} has ${r.h1} headings`); r.small.forEach(s => small.add(`${h}: ${s}`)); if (i < 60 || !/fitting\//.test(h)) for (const l of r.links) if (!seen.has(l) && routes.length < 170) { seen.add(l); routes.push(l); } if (h !== '#/nonsense' && h !== '#/e/gone' && /Not found/.test(await pg.innerText('h1'))) ok(false, `dead link ${h}`); }
  ok(!wide.length, `no sideways scroll at 320 px on ${routes.length} screens ${wide.slice(0, 6).join(' | ')}`); ok(!small.size, `every button at least 48 px tall ${[...small].slice(0, 8).join(' | ')}`);
  if (SHOTS) { fs.mkdirSync(SHOTS, {recursive: true}); await pg.setViewportSize({width: 390, height: 844}); for (const scheme of ['light', 'dark']) { await pg.emulateMedia({colorScheme: scheme}); for (const [n, h] of Object.entries({home: '#/', search: '#/search?q=2%22%20elbow', section: '#/s/systems', mech: '#/s/mechanical', entry: '#/e/high-head-pressure', table: '#/e/supports', saved: '#/saved', notes: '#/saved?tab=notes', settings: '#/settings', sources: '#/sources', assistant: '#/assistant', drawings: '#/drawings', drawing: '#/drawings/bw-90lr', pipe: '#/pipe', page: '#/search?q=slide%20valve'})) { await go(pg, h); await pg.waitForTimeout(250); await pg.screenshot({path: `${SHOTS}/${n}-${scheme}.png`, fullPage: true}); } await go(pg, '#/e/pipe'); await pg.click('text=/and checking/'); await pg.waitForTimeout(200); await pg.screenshot({path: `${SHOTS}/check-${scheme}.png`}); await pg.click('text=I checked this against a source'); await pg.screenshot({path: `${SHOTS}/checkform-${scheme}.png`}); await pg.keyboard.press('Escape'); } }
  await go(pg, '#/checks'); await pg.waitForTimeout(600); await go(pg, '#/'); ok(await has(pg, /Recently viewed\s+Calculator checks/), 'calculator checks is listed by name in recently viewed');
  ok(served === 0, 'nothing was asked of the network while offline');

  // ---- typed text is not lost by leaving the sheet
  await pg.setViewportSize({width: 390, height: 844}); await go(pg, '#/pipe?size=2'); const ask = () => pg.waitForSelector('text=Discard what you typed?').then(() => true, () => false), typedNow = () => pg.inputValue('.sheet textarea'), noteBtn = 'main button:has-text("note")';
  await pg.click(noteBtn); await pg.fill('.sheet textarea', 'half a note'); await pg.mouse.click(195, 5); ok(await ask(), 'tapping outside a sheet with typed text asks first'); await pg.click('text=Keep editing'); ok(await typedNow() === 'half a note', 'and keeps the text');
  await pg.keyboard.press('Escape'); ok(await ask(), 'so does Escape'); await pg.click('text=Keep editing'); await go(pg, '#/calc'); ok(await ask(), 'so does moving to another page'); await pg.click('text=Keep editing'); ok(await typedNow() === 'half a note', 'the text is still there on the other page');
  await pg.keyboard.press('Escape'); await pg.click('.ask button:has-text("Discard")'); ok(await pg.locator('.sheet').count() === 0, 'Discard closes it'); await go(pg, '#/pipe?size=2'); await pg.click(noteBtn); await pg.mouse.click(195, 5); await pg.waitForTimeout(100); ok(await pg.locator('.sheet').count() === 0, 'an untouched sheet closes with one tap');
  await go(pg, '#/e/100%'); ok(await has(pg, /Not found/), 'a cut-off link says not found instead of going blank');
  await go(pg, '#/e/high-head-pressure'); ok(!/Stated as fact/.test(await text(pg)), 'sample text is never called a fact'); await go(pg, '#/'); ok(await has(pg, /\d+ sample (topic|problem)s?/), 'Home calls samples samples');

  // ---- a missing file is put back
  const names = () => pg.evaluate(() => caches.keys()), drop = f => pg.evaluate(async f => { for (const k of await caches.keys()) if (k.includes('/field/')) await (await caches.open(k)).delete(f); }, f), press = b => pg.click(`#offline ~ button:has-text("${b}"), button:has-text("${b}")`);
  srv = await serve(); await drop('manifest.webmanifest'); await pg.reload(); await go(pg, '#/settings'); ok(await has(pg, /1 of \d+ app files are missing/), 'says a file is missing'); await press('Try again'); await pg.waitForSelector('#offline[data-state=ready]'); ok(await pg.evaluate(async () => !!await caches.match('manifest.webmanifest')), 'and gets it back');

  // ---- an update that goes wrong leaves the old version working
  const look = async () => { await go(pg, '#/settings'); await press('Check for a new version'); }, was = (await names()).find(k => k.includes('/field/'));
  newer = true; trick = {'index.html': 'stale'}; await look(); ok(await has(pg, /new version was not installed[\s\S]*part way through an update/), 'an old page with a new file list is refused, and it says so'); ok(!/latest version/.test(await pg.innerText('.toast')), 'it does not claim to be the latest version');
  await pg.reload(); ok(await has(pg, /Settings/) && (await names()).includes(was), 'the old version still opens');
  trick = {'index.html': 503}; await look(); ok(await has(pg, /new version was not installed[\s\S]*did not finish/), 'a download that fails part way is reported'); trick = {};

  // ---- two copies on one site
  const other = watch(await ctx.newPage(), true); await other.goto(`http://localhost:${PORT}/other/#/settings`); await other.waitForSelector('#offline[data-state=ready]', {timeout: 20000}); await other.close(); ok((await names()).includes(was) && (await names()).some(k => k.includes('/other/')), 'a second copy of the app on the same site leaves this one’s files alone');

  // ---- a new version is offered, never forced
  newer = true; await pg.setViewportSize({width: 390, height: 844}); await go(pg, '#/settings'); await pg.click('text=Check for a new version', {timeout: 1000}).catch(() => {}); /* the browser may have found it by itself already */ await pg.waitForSelector('text=Install the new version'); await go(pg, '#/'); ok(await has(pg, /A new version is ready/), 'a new version waits to be installed');
  await Promise.all([pg.waitForEvent('load'), pg.click('text=Install it now')]); await go(pg, '#/settings'); ok(await has(pg, /Version newer00001/), 'the person installs it'); ok((await names()).filter(k => k.includes('/field/')).length === 1 && (await names()).some(k => k.includes('/other/')), 'only this copy’s old files are cleared'); await go(pg, '#/saved'); ok(await has(pg, /Pipe size/), 'saved items survive the update'); await ctx.close();

  // ---- no database at all
  ctx = await open({dir: fs.mkdtempSync(path.join(os.tmpdir(), 'fr2-')), serviceWorkers: 'block'}); await ctx.route('**/*.wasm', r => r.abort()); pg = watch(await ctx.newPage(), true); await pg.goto(BASE); ok(await has(pg, /storage did not open/), 'says so when the database cannot open');
  for (const [h, re] of [['#/pipe?size=2', /2.375|2-3\/8/], ['#/fitting/table-buttweld-bw-90lr?size=2', /3"/], ['#/calc/offset', /Set/], ['#/r717', /ammonia/i]]) { await go(pg, h); ok(await has(pg, re), `${h} still works without it`); } for (const h of ['#/', '#/search', '#/saved', '#/settings', '#/docs', '#/e/pipe', '#/s/systems', '#/sources', '#/drawings']) { await go(pg, h); if (/did not open\./.test(await pg.innerText('h1'))) ok(false, `${h} broke without a database`); }
  await ctx.close(); await stop(srv);
  ok(!errs.length, 'no errors and no outside requests ' + [...new Set(errs)].slice(0, 5).join(' | ')); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
