// node capture.cjs <framesDir> [T=10] [fps=30]  — needs core-relay's dev server on :5184 and loop-cover.{html,ts} copied to its root.
const { chromium } = require('playwright');
const fs = require('fs');
const [out, T = 10, fps = 30] = [process.argv[2], Number(process.argv[3] || 10), Number(process.argv[4] || 30)];
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 400 }, deviceScaleFactor: 2 });
    const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text()));
    await page.goto(`http://localhost:5184/loop-cover.html?w=1000&h=220&zoom=11&cx=-5&T=${T}`);
    await page.waitForFunction(() => window.drawAt);
    await page.waitForTimeout(2500); // icons load
    console.log(JSON.stringify(await page.evaluate(() => window.loopReport)));
    const n = Math.round(T * fps);
    for (let i = 0; i < n; i++) {
      const url = await page.evaluate(t => { window.drawAt(t); return document.querySelector('canvas').toDataURL('image/png'); }, i / fps);
      fs.writeFileSync(`${out}/f${String(i).padStart(4, '0')}.png`, Buffer.from(url.split(',')[1], 'base64'));
    }
    console.log('frames', n, errors.length ? errors : 'no errors');
  } finally { await browser.close(); }
})();
