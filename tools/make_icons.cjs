// Renders the home-screen icon: a pipe end on, with a frost ring. Run: node tools/make_icons.cjs
const {chromium} = require('playwright');
(async () => { const b = await chromium.launch(), p = await b.newPage();
  for (const s of [180, 192, 512]) { await p.setViewportSize({width: s, height: s});
    const arm = '<path d="M50 50V13M50 22l-6-6M50 22l6-6"/>', arms = [0, 60, 120, 180, 240, 300].map(a => `<g transform="rotate(${a} 50 50)">${arm}</g>`).join('');
    await p.setContent(`<body style="margin:0"><svg width="${s}" height="${s}" viewBox="0 0 100 100"><rect width="100" height="100" fill="#0a1217"/><g fill="none" stroke="#7fc1f5" stroke-width="4.500" stroke-linecap="round">${arms}</g><circle cx="50" cy="50" r="17" fill="#0a1217" stroke="#fff" stroke-width="7.500"/></svg>`);
    await p.screenshot({path: `${__dirname}/../public/icons/icon-${s}.png`}); }
  await b.close(); })();
