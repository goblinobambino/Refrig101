// Renders the home-screen icon: a pipe section with frost ticks, orange on near-black.
const {chromium} = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage();
 for (const s of [180,192,512]) { await p.setViewportSize({width:s,height:s});
  const ticks = [...Array(12)].map((_,i)=>`<path d="M50 6v8" transform="rotate(${i*30} 50 50)"/>`).join('');
  await p.setContent(`<body style="margin:0"><svg width="${s}" height="${s}" viewBox="0 0 100 100"><rect width="100" height="100" fill="#0e1216"/><circle cx="50" cy="50" r="23" fill="none" stroke="#ff8a1f" stroke-width="11"/><g stroke="#f5f7f9" stroke-width="4" stroke-linecap="round" transform="translate(50 50) scale(.86) translate(-50 -50)">${ticks}</g></svg>`);
  await p.screenshot({path:`${__dirname}/../app/icons/icon-${s}.png`}); }
 await b.close(); })();
