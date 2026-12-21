// Deterministic frame capture of the Abe Smith web build.
// usage: node capture.cjs <seed> <plan.json> <outdir>
// plan.json: { "frames": N, "fps": 30, "clip": {x,y,width,height} (CSS px),
//              "keys": { "<frame>": "ArrowLeft" | ["Shift+X", ...] }, "warmup": frames }
// Boots the game with all chance seeded (seed.js), makes a new Smith (n, Enter), then
// stops the free-running clock and, frame by frame: presses that frame's keys,
// advances the virtual clock by 1/fps s (one game refresh), screenshots the clip.
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [seed, planPath, out] = process.argv.slice(2);
  const plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 2400, height: 800 }, deviceScaleFactor: 2 });
    await page.addInitScript({ path: __dirname + '/seed.js' });
    await page.addInitScript({ path: __dirname + '/fakeclock.js' });
    page.on('pageerror', e => console.log('pageerror', String(e)));
    // The virtual clock never free-runs (?manual): every game refresh is one
    // __step, so the boot, the menus and the walk take the same frames each run.
    await page.goto(`http://localhost:5296/?seed=${seed}&manual`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    const dt = 1000 / (plan.fps || 30);
    const steps = async (n) => { for (let i = 0; i < n; i++) await page.evaluate((d) => window.__step(d), dt); };
    await steps(30);
    await page.keyboard.press('n'); await steps(15);
    await page.keyboard.press('Enter'); await steps(45);
    for (let f = 0; f < (plan.warmup || 0); f++) await page.evaluate((d) => window.__step(d), dt);
    for (let f = 0; f < plan.frames; f++) {
      let ks = plan.keys[f] || [];
      if (!Array.isArray(ks)) ks = [ks];
      for (const k of ks) await page.keyboard.press(k);
      await page.evaluate((d) => window.__step(d), dt);
      await page.screenshot({ path: `${out}/f${String(f).padStart(4, '0')}.png`, clip: plan.clip });
    }
  } finally { await browser.close(); }
})();
