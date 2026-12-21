// Headless checks of demo.html: the layers at rest against belt-still.png
// (must be identical), the old card for comparison, and frames through the loop. Usage: node check.js <outdir>
const { chromium } = require('playwright');
const path = require('path');
const out = process.argv[2];
const url = 'file://' + path.resolve(__dirname, '..', 'demo.html');
(async () => {
  const b = await chromium.launch({ headless: true });
  try {
    for (const dpr of [2, 1]) {
      const p = await b.newPage({ viewport: { width: 1060, height: 900 }, deviceScaleFactor: dpr });
      const errs = []; p.on('console', (m) => m.type() === 'error' && errs.push(m.text())); p.on('pageerror', (e) => errs.push(String(e))); p.on('requestfailed', (r) => errs.push('failed ' + r.url()));
      for (const mode of ['still', 'layers', 'old']) {
        await p.goto(url + (mode === 'layers' ? '' : '?' + mode), { waitUntil: 'load' });
        await p.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))));
        const cards = await p.locator('.ss-card').all();
        for (const [i, name] of ['1000', '525', '366'].entries()) await cards[i].screenshot({ path: `${out}/${mode}-${name}@${dpr}x.png` });
      }
      if (dpr === 2) {
        await p.goto(url + '?live', { waitUntil: 'load' });
        await p.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))));
        const card = p.locator('.ss-card').nth(1);
        for (const t of [0, 1.0625, 2.125, 4.25, 6.375, 8.5, 10.625, 12.75]) {
          await p.evaluate((ms) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = ms; }), t * 1000);
          await card.screenshot({ path: `${out}/t${String(t).replace('.', '_')}-525@2x.png` });
        }
      }
      console.log('dpr', dpr, 'errors:', errs.length ? errs : 'none');
      await p.close();
    }
  } finally { await b.close(); }
})();
