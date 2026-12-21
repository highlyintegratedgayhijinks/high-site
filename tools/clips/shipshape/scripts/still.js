// The static belt still = the animation's frame 0, captured from demo.html
// (layers paused at time 0) with the wall, sign, button and card background
// hidden and a transparent page, so the belt's shadow on the wall keeps its
// alpha, like the site's belt.png. 2x from deviceScaleFactor 2 (2x assets),
// 1x from deviceScaleFactor 1 (1x assets).
// Usage: node still.js <outdir>
const { chromium } = require('playwright');
const path = require('path');
const out = process.argv[2];
const url = 'file://' + path.resolve(__dirname, '..', 'demo.html');
(async () => {
  const b = await chromium.launch({ headless: true });
  try {
    for (const [dpr, name] of [[2, 'belt-still@2x.png'], [1, 'belt-still.png']]) {
      const p = await b.newPage({ viewport: { width: 1060, height: 900 }, deviceScaleFactor: dpr });
      await p.goto(url, { waitUntil: 'load' });
      await p.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))));
      await p.addStyleTag({ content: 'html,body{background:transparent!important} .ss-card{background:none!important} .shipshape-wall,.shipshape-sign,.card-btn{display:none!important}' });
      const belt = p.locator('.ss-card').first().locator('.ss-layers');   // the 1000 card: belt at x 558, whole px
      const box = await belt.boundingBox();
      if (box.x % 1 || box.y % 1 || box.width !== 180 || box.height !== 220) throw new Error('belt not on whole px: ' + JSON.stringify(box));
      await belt.screenshot({ path: `${out}/${name}`, omitBackground: true });
      await p.close();
    }
  } finally { await b.close(); }
})();
