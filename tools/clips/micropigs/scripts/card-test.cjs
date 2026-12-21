const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ headless: true });
  try {
    const p = await b.newPage({ viewport: { width: 1000, height: 220 }, deviceScaleFactor: 2 });
    await p.goto('http://localhost:5291/' + process.argv[2]);
    await p.evaluate(async (t) => { const v = document.getElementById('v'); await new Promise(r => v.readyState >= 2 ? r() : v.addEventListener('loadeddata', r)); v.currentTime = t; await new Promise(r => v.addEventListener('seeked', r, { once: true })); }, Number(process.argv[3] || 5));
    await p.screenshot({ path: process.argv[4] });
    console.log('ok');
  } finally { await b.close(); }
})();
