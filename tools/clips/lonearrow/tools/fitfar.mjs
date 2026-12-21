// Finds the far trees' row in the still: each tree-far-k, standing on the
// ground, at every x where (nearly) all its pixels match.
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const { server, url } = await serve();
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  await page.goto(`${url}/clip/page.html`);
  await page.waitForFunction(() => window.ready, null, { timeout: 60000 });
  console.log(JSON.stringify(await page.evaluate(async () => {
    const S = await import('/clip/scene.js');
    const img = new Image(); img.src = '/clip/ref-scene.png'; await img.decode();
    const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
    const g2 = cv.getContext('2d'); g2.drawImage(img, 0, 0);
    const ref = g2.getImageData(0, 0, cv.width, cv.height).data;
    const c = LAB.rgb(LAB.settings().colours.farTree), found = [];
    for (let k = 1; k <= 6; k++) {
      const p = pics[`tree-far-${k}`], y0 = S.G - p.h + 1;
      const sc = [];
      for (let x = -p.w + 1; x < S.W; x++) {
        let hit = 0, tot = 0;
        for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) {
          if (p.px[j * p.w + i] !== 1) continue;
          const u = x + i, v = y0 + j; if (u < 0 || u >= S.W) continue;
          tot++; const q = (v * S.W + u) * 4;
          if (ref[q] === c[0] && ref[q + 1] === c[1] && ref[q + 2] === c[2]) hit++;
        }
        sc.push([x, tot ? hit / tot : 0, tot]);
      }
      for (let i = 0; i < sc.length; i++) {
        const [x, r, tot] = sc[i];
        if (r > 0.6 && tot > 30 && (i === 0 || sc[i - 1][1] <= r) && (i === sc.length - 1 || sc[i + 1][1] < r)) found.push([k, x, +r.toFixed(3)]);
      }
    }
    return found.sort((a, b) => a[1] - b[1]);
  })));
} finally { await browser.close(); server.close(); }
