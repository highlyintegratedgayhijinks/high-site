// Draws scene.js's scene and compares it with the still, pixel by pixel.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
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
  const out = await page.evaluate(async (far) => {
    const S = await import('/clip/scene.js');
    if (far) S.setFar(JSON.parse(far));
    const img = new Image(); img.src = '/clip/ref-scene.png'; await img.decode();
    const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
    const g2 = cv.getContext('2d'); g2.drawImage(img, 0, 0);
    const ref = g2.getImageData(0, 0, cv.width, cv.height);
    const buf = S.scene(pics, LAB.settings());
    let bad = 0; const cols = new Array(S.W).fill(0);
    const vis = new ImageData(S.W, S.H);
    for (let i = 0; i < S.W * S.H; i++) {
      const k = i * 4, same = [0, 1, 2, 3].every(c => buf.d[k + c] === ref.data[k + c]);
      if (!same) { bad++; cols[i % S.W]++; }
      vis.data.set(same ? [buf.d[k] / 3, buf.d[k + 1] / 3, buf.d[k + 2] / 3, 255] : [255, 255, 0, 255], k);
    }
    const c2 = document.createElement('canvas'); c2.width = S.W; c2.height = S.H; c2.getContext('2d').putImageData(vis, 0, 0);
    const runs = []; let st = -1;
    cols.forEach((v, x) => { if (v && st < 0) st = x; if (!v && st >= 0) { runs.push(`${st}-${x - 1}`); st = -1; } });
    return { bad, runs: runs.join(' '), png: c2.toDataURL() };
  }, process.argv[2] || '');
  writeFileSync('/tmp/layout-prop/clips/lonearrow/diff.png', Buffer.from(out.png.split(',')[1], 'base64'));
  console.log('mismatched pixels:', out.bad, '\ncolumns:', out.runs);
} finally { await browser.close(); server.close(); }
