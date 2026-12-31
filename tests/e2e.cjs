// Drives the app like a phone: loads once online, then server OFF + browser restarted, then walks every screen.
const {chromium, devices} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '../app'), SHOTS = process.argv[2]; const T = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'};
const log = []; const ok = (c, m) => { log.push([!!c, m]); console.log(c ? 'PASS' : 'FAIL', m); };
(async () => {
  const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]).replace(/^\/pipe-app/, ''); if (p === '/' || p === '') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, {'content-type':T[path.extname(p)] || 'application/octet-stream'}); r.end(d); }); });
  await new Promise(r => srv.listen(8123, r)); const URL_ = 'http://localhost:8123/pipe-app/';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-')); const {defaultBrowserType, ...dev} = devices['iPhone 14'];
  const open = () => chromium.launchPersistentContext(dir, {...dev}); const errs = [];
  const watch = pg => { pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => m.type() === 'error' && errs.push(m.text())); pg.on('request', r => { if (!r.url().startsWith('http://localhost:8123') && !/^(data|blob):/.test(r.url())) errs.push('outside request ' + r.url()); }); };
  let ctx = await open(), pg = await ctx.newPage(); watch(pg);
  await pg.goto(URL_ + '#/more'); await pg.waitForFunction(() => /Ready for airplane/.test(document.querySelector('#off')?.textContent), null, {timeout:15000}); ok(true, 'first load stores every file, app says ready');
  await ctx.close(); srv.closeAllConnections(); await new Promise(r => srv.close(r));
  ctx = await open(); pg = await ctx.newPage(); pg.setDefaultTimeout(4000); watch(pg); await pg.goto(URL_); ok(await pg.locator('#view h1').count(), 'opens after restart with the server switched off');
  const go = async h => { await pg.evaluate(x => { location.hash = x; }, h); await pg.waitForTimeout(60); };
  const shot = async (n, full) => SHOTS && pg.screenshot({path:`${SHOTS}/${n}.png`, fullPage:!!full});
  const wide = async h => { const w = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (w > 0) ok(false, `sideways overflow ${w}px on ${h}`); };
  const press = async (k, t) => { await pg.click(`[data-key="${k}"]`); for (const x of t) await pg.click(`.pad [data-k="${x}"], .pad [data-f="${x}"]`); await pg.click('.pad [data-k=ok]'); };
  await shot('pipe', true); await pg.click('[data-act=cmp-on]'); await shot('compare'); ok(await pg.locator('.draw svg').count(), 'compare view draws'); await pg.click('[data-act=cmp-off]');
  const fits = await pg.evaluate(async () => { const {DB, SIZES} = await import('./data/index.js'); return {t:['threaded','buttweld','socketweld','flanges'].flatMap(f => DB[f].tables.map(t => `#/fit/${f}/${t.id}`)), SIZES}; });
  const probs = await pg.evaluate(async ({t, SIZES}) => { const {S} = await import('./js/ui.js'), out = [], tick = () => new Promise(r => setTimeout(r));
    for (const z of SIZES) { S.size = z; for (const h of ['#/pipe','#/threads','#/calc/support','#/calc/cut-thd','#/calc/cut-sw','#/calc/cut-bw','#/fit/threaded','#/fit/buttweld','#/fit/socketweld','#/fit/flanges', ...t]) {
      const seen = new Promise(r => addEventListener('hashchange', r, {once:true})); location.hash = h; await seen; await tick(); const x = document.querySelector('#view').textContent, m = x.match(/.{0,20}(NaN|undefined|Infinity|null).{0,10}/);
      if (m) out.push(`bad text ${h} ${z}: ${m[0]}`); const w = document.documentElement.scrollWidth - innerWidth; if (w > 0) out.push(`overflow ${w}px ${h} ${z}`); } } return out; }, fits);
  probs.slice(0, 20).forEach(p => ok(false, p));
  ok(!probs.length, `walked ${fits.SIZES.length} sizes x ${fits.t.length} fitting tables`);
  await pg.evaluate(() => { const d = JSON.parse(localStorage['frostline.v1']); d.size = '2'; localStorage['frostline.v1'] = JSON.stringify(d); }); await pg.reload();
  await go('#/calc/offset'); await press('set', ['1','0','1/2']); let t = await pg.textContent('#view table'); ok(/1'-2 7\/8"|14 7\/8"|14-7\/8"|1'-2-7\/8"/.test(t), 'offset 10-1/2 at 45 gives 14-7/8 (10.5 x 1.41421 = 14.849): ' + t.slice(0, 60)); await shot('offset', true); await go('#/calc/rolling'); await press('rise', ['1','0']); await press('roll', ['8']); await shot('rolling', true); await go('#/calc/odd'); await pg.click('[data-val="Type the radius"]'); await press('own', ['3']); await press('ang', ['3','0']); await shot('odd', true); await go('#/calc/slope'); await press('run', ['2','0',"' ft"]); await press('ipf', ['1/8']); ok(/2-1\/2"/.test(await pg.textContent('#view table')), 'slope 1/8 per ft over 20 ft drops 2-1/2'); await shot('slope', true);
  await go('#/r717'); ok(!(await pg.locator('[data-key=p]').count()), 'ammonia page asks for elevation before any gauge maths'); await pg.click('[data-act=elev]'); for (const k of ['0','ok']) await pg.click(`.pad [data-k="${k}"]`); await pg.click('[data-press=psig]'); await press('p', ['2','0']); await press('sp', ['2','0']); await press('sl', ['1','5']); t = await pg.textContent('#view'); ok(/Saturation temperature5\.[56] °F/.test(t), '20 psig at sea level is about 5.5 F'); await shot('r717');
  await go('#/pipe'); await pg.click('[data-fav]'); await pg.click('[data-note]'); await pg.fill('textarea', 'Test <b>note</b>'); await pg.click('[data-ok]'); await go('#/more/favs'); ok((await pg.textContent('#view')).includes('2" pipe'), 'favourite saved'); await go('#/more/notes'); ok((await pg.textContent('#view')).includes('<b>note</b>'), 'note saved and shown as plain text');
  const json = await pg.evaluate(async () => (await import('./js/ui.js')).backupJson()); await pg.evaluate(() => localStorage.clear()); await pg.reload(); await go('#/more/backup'); await pg.setInputFiles('#file', {name:'b.json', mimeType:'application/json', buffer:Buffer.from('nope')}).catch(() => {});
  const bad = await pg.evaluate(async () => (await import('./js/ui.js')).restore('{"app":"x"}')); ok(bad, 'rejects a wrong backup file'); ok(await pg.evaluate(async j => { const u = await import('./js/ui.js'); return u.restore(j) === '' && u.S.favs.length === 1; }, json), 'backup restores favourites and notes');
  await go('#/more/checks'); t = await pg.textContent('#view p'); ok(/^(\d+) of \1 /.test(t), 'in-app checks: ' + t); await shot('checks'); await wide('#/more/checks'); 
  await pg.click('[data-act=search]'); await pg.fill('#sheet input', 'super'); ok(await pg.locator('#res a').count(), 'search finds superheat'); await shot('search'); await pg.click('#sheet [data-x]');
  await pg.click('[data-act=size]'); await shot('sizes'); await pg.click('#sheet [data-x]'); await go('#/calc/cut-thd'); await pg.click('[data-key=cc]'); await shot('keypad'); await pg.click('.pad [data-k=x]');
  await go('#/more/settings'); await pg.click('[data-theme-set=dark]'); await go('#/pipe'); await shot('dark', true); await go('#/more'); await shot('more'); for (const h of ['#/more/sources','#/fit/threaded','#/calc']) { await go(h); await wide(h); await shot(h.replace(/\W+/g, '_')); }
  const small = await pg.evaluate(() => [...document.querySelectorAll('button,#tabs a')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 48).length); ok(small === 0, 'no button under 48 px tall');
  ok(errs.length === 0, 'no errors, no outside requests ' + errs.slice(0, 5).join(' | ')); await ctx.close(); process.exit(log.every(x => x[0]) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
