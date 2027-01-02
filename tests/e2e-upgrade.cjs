// Installs the version phones have now, saves work in it, updates to the new build, and checks nothing was lost.
// OLD=<folder with the published version> node tests/e2e-upgrade.cjs      (publish.sh's gh-pages branch is the published version)
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
const {chromium, devices} = pw, http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const OLD = process.env.OLD, NEW = process.env.DIST || path.join(__dirname, '../dist'), PORT = +(process.env.PORT || 8126), BASE = `http://localhost:${PORT}/Refrig101/`; let root = OLD, bad = 0;
const T = {'.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm', '.pdf': 'application/pdf'};
const ok = (c, m) => { if (!c) bad++; console.log(c ? 'PASS' : 'FAIL', m); };
const serve = () => new Promise(d => { const s = http.createServer((q, r) => fs.readFile(path.join(root, decodeURIComponent(q.url.split('?')[0]).slice(11) || 'index.html'), (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, {'content-type': T[path.extname(q.url.split('?')[0]) || '.html'] || 'application/octet-stream'}); r.end(b); })); s.listen(PORT, () => d(s)); });
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'upg-')), {defaultBrowserType, ...phone} = devices['iPhone 14'], errs = []; let srv = await serve(), pg;
  const open = async () => { const c = await chromium.launchPersistentContext(dir, {...phone, acceptDownloads: true}); pg = c.pages()[0] ?? await c.newPage(); pg.setDefaultTimeout(8000); pg.on('pageerror', e => errs.push(String(e))); return c; };
  const go = async h => { await pg.evaluate(x => { location.hash = x; }, h); await pg.waitForTimeout(500); }, has = re => pg.waitForFunction(x => new RegExp(x, 's').test(document.querySelector('main')?.innerText ?? ''), re.source, {timeout: 6000}).then(() => true, () => false);
  const version = async () => { await go('#/settings'); return /Version (\w+)/.exec(await pg.innerText('main'))?.[1]; };
  let ctx = await open(); await pg.goto(BASE + '#/settings'); await pg.waitForSelector('#offline[data-state=ready]', {timeout: 30000}); const before = await version();
  await go('#/pipe?size=2'); await pg.click('main button:has-text("Favourite")'); await pg.click('text=Add note'); await pg.fill('.sheet textarea', 'Header by door 4'); await pg.click('text=Save note'); ok(await has(/Header by door 4/), 'note and favourite saved in the old version');
  await go('#/maker/frick'); await pg.click('main >> text=Add a document'); await pg.waitForTimeout(600); await pg.setInputFiles('input[type=file]', {name: 'rwf-manual.pdf', mimeType: 'application/pdf', buffer: fs.readFileSync(path.join(OLD, 'samples', fs.readdirSync(path.join(OLD, 'samples')).find(f => f.endsWith('.pdf'))))}); await pg.waitForTimeout(600);
  const title = pg.getByLabel(/^Title/); if (await title.count()) await title.first().fill('Site manual'); await pg.locator('button:has-text("Save"), button:has-text("Add document"), button:has-text("Add this")').last().click(); await pg.waitForTimeout(1500); await go('#/maker/frick'); ok(await has(/Site manual/), 'a manual saved in the old version');
  // ---- the new version is published
  root = NEW; await go('#/settings'); await pg.click('text=Check for a new version').catch(() => {}); await pg.waitForSelector('text=Install the new version', {timeout: 30000}); await Promise.all([pg.waitForEvent('load'), pg.click('text=Install the new version')]); await pg.waitForTimeout(1500);
  const after = await version(); ok(before && after && before !== after, `updated from ${before} to ${after}`);
  const check = async when => { await go('#/saved'); if (process.env.SHOW) console.log(await pg.innerText('main')); ok(await has(/2.*pipe|pipe.*2/i), `${when}: favourite kept`); await go('#/pipe?size=2'); ok(await has(/Header by door 4/), `${when}: note kept`); await go('#/maker/frick'); ok(await has(/Site manual/), `${when}: manual kept`); await pg.click('main >> text=Site manual'); ok(await pg.waitForSelector('canvas', {timeout: 8000}).then(() => true, async () => { await pg.click('main >> text=/Open|Read/').catch(() => {}); return pg.waitForSelector('canvas', {timeout: 8000}).then(() => true, () => false); }), `${when}: manual opens`); };
  await check('after the update');
  await go('#/jobs'); await pg.click('text=New job'); await pg.getByLabel('Job name').fill('Plant 2'); await pg.click('text=Add job'); ok(await has(/Plant 2/), 'a job can be added in the updated version');
  await ctx.close(); srv.closeAllConnections?.(); await new Promise(r => srv.close(r)); ctx = await open(); await pg.goto(BASE); await pg.waitForTimeout(1500); await check('restarted with no signal'); await go('#/jobs'); ok(await has(/Plant 2/), 'restarted with no signal: job kept');
  ok(!errs.length, 'no errors ' + errs.slice(0, 3).join(' | ')); await ctx.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL', String(e).slice(0, 600)); process.exit(1); });
