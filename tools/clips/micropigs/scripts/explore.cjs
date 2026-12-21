// node explore.cjs '<json list of [name, opts]>' : frame 0 of each to explore/<name>.png
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  fs.mkdirSync('/tmp/layout-prop/clips/micropigs/explore', { recursive: true });
  const b = await chromium.launch({ headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (const [name, o] of JSON.parse(process.argv[2])) {
      const p = await b.newPage({ viewport: { width: 900, height: 400 }, deviceScaleFactor: 2 });
      p.on('pageerror', e => console.log('ERR', e.message));
      await p.goto('http://localhost:5291/lab/scripts/loop.html');
      await p.waitForFunction(() => window.ready);
      try {
        const plan = await p.evaluate((o) => window.setup(o), { T: 10, fps: 30, speed: 70, fadeLeft: true, band: 100, fadeIn: 40, density: 1.7, ox: 0, oy: 0, kMin: 11, H: 220, outH: 220, ...o });
        const url = await p.evaluate(() => window.frame(0));
        fs.writeFileSync(`/tmp/layout-prop/clips/micropigs/explore/${name}.png`, Buffer.from(url.split(',')[1], 'base64'));
        const minTail = Math.min(...plan.tails.map(t => t[0])), minBody = Math.min(...plan.tails.map(t => t[1])), maxBottom = Math.max(...plan.tails.map(t => t[3]));
        console.log(name, 'minTail', minTail, 'minBody', minBody, 'maxBottom', maxBottom);
      } catch (e) { console.log(name, 'FAIL', e.message.slice(0, 120)); }
      await p.close();
    }
  } finally { await b.close(); }
})();
