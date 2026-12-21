// Record demo.html's half-row card (525 x 220 CSS, at 2x) through one whole
// cycle of the shapes, frame by frame on the animations' own clock, then
// encode with ffmpeg. Usage: node record.js <framesdir> <fps>
const { chromium } = require('playwright');
const path = require('path');
const [dir, fpsArg] = process.argv.slice(2);
const fps = Number(fpsArg || 24), cycle = 408 / 32;   // s
const url = 'file://' + path.resolve(__dirname, '..', 'demo.html') + '?live';
(async () => {
  const b = await chromium.launch({ headless: true });
  try {
    const p = await b.newPage({ viewport: { width: 1060, height: 900 }, deviceScaleFactor: 2 });
    await p.goto(url, { waitUntil: 'load' });
    await p.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))));
    const card = p.locator('.ss-card').nth(1);
    const n = Math.round(cycle * fps);
    for (let f = 0; f < n; f++) {
      await p.evaluate((ms) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = ms; }), (f / fps) * 1000);
      await card.screenshot({ path: `${dir}/f${String(f).padStart(4, '0')}.png` });
    }
    console.log(n, 'frames');
  } finally { await b.close(); }
})();
