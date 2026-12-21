// Renders the loop: frames/NNNN.png at 1520 x 440 (every game pixel 2 x 2),
// and frames1x/ at 760 x 220. node render.mjs [--only 0,60,...]
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';
import { frames, N, FPS, BOWS } from './timeline.mjs';
import { renderSheets } from './sprites.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = dirname(fileURLToPath(import.meta.url)), top = join(here, '..');
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1].split(',').map(Number) : null;

// --- the poses ---------------------------------------------------------------
const { frames: fr, info } = frames();
const poses = [], index = new Map(), cells = [];
function pose(p, ax, ay) {
  const key = JSON.stringify(p);
  if (!index.has(key)) { index.set(key, poses.length); poses.push(p); cells.push({ ax, ay }); }
  return index.get(key);
}
const r4 = v => Math.round(v * 1e4) / 1e4;
const FLOCK = { x: 552, y: 34, birds: [[0, 0], [14, 7], [28, -1], [42, 6]] };
const T = N / FPS, WF = 2 * Math.PI * 14 / T, WB = 2 * Math.PI * 5 / T, BOB = 2;
// clouds drift left by whole periods of their 8 x 8 ordered dither, then
// hold while the start dissolves back in through the game's own Bayer 8 x 8
// order (render.lua's sky crossfade): the two layers' dots line up, so only
// the clouds' edges change
const NEAR_DRIFT = 16, FAR_DRIFT = 8, DISSOLVE = 30;
const plan = fr.map((f, F) => {
  const t = F / FPS;
  const bows = Object.entries(BOWS).map(([name, b]) => {
    const st = f.bows[name];
    const k = pose({ t: 'bow', kind: b.kind, deg: r4(st.deg), draw: r4(st.draw), twang: r4(st.twang), nocked: st.nocked, fx: 0, fy: 0 }, 25, 25);
    return [k, b.x, b.y];
  });
  let arrow = null;
  if (f.arrow) {
    const { x, y, deg } = f.arrow, c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180);
    const ox = Math.round(-c * 12), oy = Math.round(-s * 12);   // the cell's middle 12 px behind the tip
    const fx = r4(x - Math.floor(x)), fy = r4(y - Math.floor(y));
    // drawn with the tip at the middle + (-ox, -oy) + the fraction; anchored at its integer part
    const k = pose({ t: 'arrow', deg: r4(deg), fx: r4(-ox + fx), fy: r4(-oy + fy) }, 25 - ox, 25 - oy);
    arrow = [k, Math.floor(x), Math.floor(y)];
  }
  const birds = FLOCK.birds.map(([dx, dy], i) => {
    const flap0 = i * 1.5, flap = flap0 + WF * t;
    // wings to a 48th of their swing (frame 0 exact, as the still)
    const q = F === 0 ? flap0 : Math.asin(Math.round(Math.sin(flap) * 48) / 48);
    const bob = Math.round(BOB * Math.sin(WB * t + i * 1.3) - BOB * Math.sin(i * 1.3));
    const k = pose({ t: 'bird', flap: r4(q), fx: 0, fy: 0 }, 25, 25);
    return [k, FLOCK.x + dx, FLOCK.y + dy + bob];
  });
  const span = N - DISSOLVE, near = -Math.min(NEAR_DRIFT, Math.floor(NEAR_DRIFT * F / span)), far = -Math.min(FAR_DRIFT, Math.floor(FAR_DRIFT * F / span));
  const dissolve = F >= N - DISSOLVE ? Math.round(64 * (F - (N - DISSOLVE) + 1) / (DISSOLVE + 1)) : 0;
  return { near, far, dissolve, bows, arrow, dots: f.trail, birds };
});
console.log(`${poses.length} poses; gap ${info.gap} frames; aims`, info.aims);
rmSync(join(here, 'sheets'), { recursive: true, force: true });
const where = renderSheets(poses, join(here, 'sheets'));
const nSheets = Math.max(...where.map(w => w.sheet)) + 1;
const cellDefs = where.map((w, i) => ({ ...w, ...cells[i] }));

// --- the frames ----------------------------------------------------------------
const { server, url } = await serve();
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  page.on('pageerror', e => { console.error('pageerror', e); process.exitCode = 1; });
  await page.goto(`${url}/clip/page.html`);
  await page.waitForFunction(() => window.ready, null, { timeout: 60000 });
  await page.evaluate(async ({ n, cellDefs }) => {
    window.C = await import('/clip/compose.js');
    window.sprites = await C.loadSheets(n, cellDefs);
  }, { n: nSheets, cellDefs });
  for (const d of ['frames', 'frames1x']) { rmSync(join(top, d), { recursive: true, force: true }); mkdirSync(join(top, d)); }
  for (let F = 0; F < N; F++) {
    if (only && !only.includes(F)) continue;
    const [a, b] = await page.evaluate(f => {
      const buf = C.frame(pics, sprites, LAB.settings(), f);
      return [C.toPNG(buf, 2), C.toPNG(buf, 1)];
    }, plan[F]);
    const name = String(F).padStart(4, '0') + '.png';
    writeFileSync(join(top, 'frames', name), Buffer.from(a.split(',')[1], 'base64'));
    writeFileSync(join(top, 'frames1x', name), Buffer.from(b.split(',')[1], 'base64'));
  }
  console.log(`wrote ${only ? only.length : N} frames`);
} finally { await browser.close(); server.close(); }
