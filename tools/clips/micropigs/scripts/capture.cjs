// node capture.cjs <full|half> <framesDir> [--only0]
// Needs `serve /tmp/layout-prop/pigsroot 5291` (pigsroot/js -> ~/htdocs/micropigs/js).
const { chromium } = require('playwright');
const fs = require('fs');
const which = process.argv[2], out = process.argv[3], only0 = process.argv.includes('--only0');
const T = 10, fps = 30;
const configs = {
  // flying-pigs.html: 720 x 220, seed 5, 26 pigs; shown right:0 top:0 (pigs.png's frame 0).
  full: { seed: 5, count: 26, kMin: 11, W: 720, H: 220, X0: 180, LIFT: 18, S: 1, outW: 720, outH: 220, ox: 0, oy: 0, fadeLeft: true, band: 100, fadeIn: 60, density: 1.7, speed: 70 },
  // The half card's own crowd, 420 x 220 shown right:0 top:0: half.html's layout with seed 5, 14 pigs, sizes x0.85,
  // small pigs right of x 110, pigs of k >= 17 centred right of x 252, every pig at least 6.2 k in (its trails end inside).
  half: { seed: 5, count: 14, kMin: 11, W: 420, H: 220, X0: 110, LIFT: 14, S: 0.85, outW: 420, outH: 220, ox: 0, oy: 0, fadeLeft: true, band: 100, fadeIn: 40, density: 1.7, speed: 70,
    extra: { tailK: 6.2, bigX: 252, bigK: 17 } },
};
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const p = await b.newPage({ viewport: { width: 900, height: 400 }, deviceScaleFactor: 2 });
    const errors = []; p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
    await p.goto('http://localhost:5291/lab/scripts/loop.html');
    await p.waitForFunction(() => window.ready);
    const plan = await p.evaluate((o) => window.setup(o), { ...configs[which], T, fps });
    console.log(JSON.stringify(plan));
    const n = only0 ? 1 : plan.N;
    for (let f = 0; f < n; f++) {
      const url = await p.evaluate((f) => window.frame(f), f);
      fs.writeFileSync(`${out}/f${String(f).padStart(4, '0')}.png`, Buffer.from(url.split(',')[1], 'base64'));
    }
    console.log('frames', n, errors.length ? errors : 'no errors');
  } finally { await b.close(); }
})();
