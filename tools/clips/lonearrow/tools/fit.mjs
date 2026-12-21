// Finds where each of the lab's pictures sits in the card's still (ref-scene.png).
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const { server, url } = await serve();
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  page.on('pageerror', e => console.error('pageerror', e));
  page.on('console', m => console.log('console', m.text()));
  await page.goto(`${url}/clip/page.html`);
  await page.waitForFunction(() => window.ready, null, { timeout: 60000 });
  const out = await page.evaluate(async (names) => {
    const img = new Image(); img.src = '/clip/ref-scene.png'; await img.decode();
    const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
    const g2 = cv.getContext('2d'); g2.drawImage(img, 0, 0);
    const ref = g2.getImageData(0, 0, cv.width, cv.height);
    const W = ref.width, H = ref.height, s = LAB.settings(), m = LAB.maps(s, false);
    const res = {};
    // ground: the first row from the bottom that isn't ground colours
    const col = (x, y) => Array.from(ref.data.subarray((y * W + x) * 4, (y * W + x) * 4 + 3)).map(v => v.toString(16).padStart(2, '0')).join('');
    res.column0 = []; for (let y = 195; y < H; y++) res.column0.push(y + ':' + col(5, y));
    const mapFor = n => n.startsWith('cloud') ? m.cloud : n.startsWith('tree-far') ? m.farTree : n.startsWith('tree-near') ? m.nearTree
      : n.startsWith('rock') ? m.rock : n.startsWith('bird') ? m.bird : n.startsWith('hero') ? m.hero : m.bow;
    for (const spec of names) {
      const [n, reg] = spec.split('@'); const [rx0, rx1] = reg ? reg.split(':').map(Number) : [-999, 9999];
      const p = pics[n]; if (!p) { res[n] = 'missing'; continue; }
      const map = mapFor(n);
      const pts = [];
      for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) { const v = p.px[j * p.w + i]; if (v !== 2 && map[v]) pts.push([i, j, map[v]]); }
      let best = [-1, 0, 0];
      for (let y = -p.h + 1; y < H; y++) for (let x = Math.max(-p.w + 1, rx0); x < Math.min(W, rx1); x++) {
        let hit = 0, tot = 0;
        for (const [i, j, c] of pts) {
          const u = x + i, v = y + j; if (u < 0 || v < 0 || u >= W || v >= H) continue;
          tot++; const k = (v * W + u) * 4;
          if (ref.data[k] === c[0] && ref.data[k + 1] === c[1] && ref.data[k + 2] === c[2]) hit++;
        }
        if (tot > pts.length * 0.4 && hit > best[0]) best = [hit, x, y, tot];
      }
      res[spec] = { hit: best[0], tot: best[3], n: pts.length, x: best[1], y: best[2], ax: p.ax, ay: p.ay, gy: p.gy };
    }
    return res;
  }, process.argv.slice(2));
  console.log(JSON.stringify(out, null, 0).replace(/\},/g, '},\n'));
} finally { await browser.close(); server.close(); }
