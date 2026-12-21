// Headless, DPR 2: demo.html with the card loop seeked (Web Animations API)
// to several moments; card A (still) against the reference card (still +
// logo.png) at 0 s, pixel for pixel; screenshots in ../check/.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 545, height: 960 }, deviceScaleFactor: 2 });
    const errors = [];
    page.on('console', m => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', e => errors.push(String(e)));
    page.on('requestfailed', r => errors.push('failed ' + r.url()));
    await page.goto('file://' + path.join(__dirname, '..', 'demo.html'));
    await page.waitForLoadState('networkidle');
    await page.evaluate(async () => { await Promise.all([...document.querySelectorAll('video')].map(v => { v.pause(); return new Promise(r => { v.onseeked = r; v.currentTime = 0; }); })); });
    const seek = t => page.evaluate(t => document.querySelectorAll('.quattro-logo-card').forEach(e => { const a = e.getAnimations()[0]; a.pause(); a.currentTime = t * 1000; }), t);
    for (const t of [0, 0.3, 0.55, 2.12, 2.18, 3.2, 3.42, 4.9]) {
      await seek(t);
      await page.waitForTimeout(120);
      const pos = await page.evaluate(() => getComputedStyle(document.querySelector('.quattro-logo-card')).backgroundPosition);
      console.log(t, pos);
      await page.locator('#a').screenshot({ path: path.join(__dirname, `../check/a-${t}.png`) });
      if (t === 3.2 || t === 2.18) await page.locator('#b').screenshot({ path: path.join(__dirname, `../check/b-${t}.png`) });
      if (t === 0) {
        await page.locator('#ref').screenshot({ path: path.join(__dirname, '../check/ref-0.png') });
        await page.locator('#b').screenshot({ path: path.join(__dirname, '../check/b-0.png') });
        await page.locator('#refb').screenshot({ path: path.join(__dirname, '../check/refb-0.png') });
      }
    }
    console.log('errors', JSON.stringify(errors));
  } finally { await browser.close(); }
})();
