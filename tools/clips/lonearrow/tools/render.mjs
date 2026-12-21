// Renders the loop (v3): frames/NNNN.png at 1520 x 440 (every game pixel 2 x 2),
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
const audit = process.argv.includes('--audit'), bare = process.argv.includes('--bare');
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1].split(',').map(Number) : null;

// --- the poses ---------------------------------------------------------------
const { frames: fr, info } = frames();
// poses by cell size: 50 px for a bow's size, 120 for the big bow's (v4: at
// 100 the nocked arrow's point ran past the cell and was cut flat)
const families = { 50: { poses: [], cells: [] }, 120: { poses: [], cells: [] } }, index = new Map(), order = [];
function pose(p, ax, ay, size = 50, rim = 0) {
  const key = size + JSON.stringify(p);
  if (!index.has(key)) {
    const fam = families[size];
    index.set(key, order.length);
    order.push({ size, i: fam.poses.length, rim });
    fam.poses.push(p); fam.cells.push({ ax, ay });
  }
  return index.get(key);
}
const r4 = v => Math.round(v * 1e4) / 1e4;
const FLOCK = { x: 552, y: 34, birds: [[0, 0], [14, 7], [28, -1], [42, 6]] };
const T = N / FPS, WF = 2 * Math.PI * 14 / T, WB = 2 * Math.PI * 5 / T, BOB = 2;
// the two big near clouds at the top drift left by two periods of their 8 x 8
// ordered dither, then hold while the start dissolves back in through the
// game's own Bayer 8 x 8 order (render.lua's sky crossfade): the two layers'
// dots line up, so only their edges change, far from every bow. The far
// clouds, behind the bows, keep still (v2 drifted them too, and their seam
// flickered beside the bows)
const NEAR_DRIFT = 16, DISSOLVE = 30;
const plan = fr.map((f, F) => {
  const t = F / FPS;
  const bows = Object.entries(BOWS).sort((p, q) => p[1].z - q[1].z).map(([name, b]) => {
    const st = f.bows[name], size = b.z > 1 ? 120 : 50;
    const k = pose({ t: 'bow', kind: b.kind, deg: r4(st.deg), draw: r4(st.draw), twang: r4(st.twang), nocked: st.nocked, z: b.z, fx: 0, fy: 0 }, size / 2, size / 2, size, b.z > 1 ? 2 : 1.5);
    return [k, b.x, b.y, b.z > 1];
  });
  let arrow = null;
  if (f.arrow) {
    const { x, y, deg, z } = f.arrow, c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180);
    const big = z > 1.0001, size = big ? 120 : 50;
    const ox = Math.round(-c * 12 * z), oy = Math.round(-s * 12 * z);   // the cell's middle 12 (x z) px behind the tip
    const fx = r4(x - Math.floor(x)), fy = r4(y - Math.floor(y));
    // drawn with the tip at the middle + (-ox, -oy) + the fraction; anchored at
    // its integer part. Bows and arrows get an outside rim (compose.js):
    // 2 px for the big bow's size, as lab.js gives the big bows, else 1.5
    const k = pose({ t: 'arrow', deg: r4(deg), z: big ? r4(z) : 1, fx: r4(-ox + fx), fy: r4(-oy + fy) }, size / 2 - ox, size / 2 - oy, size, big ? 2 : 1.5);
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
  const span = N - DISSOLVE, near = -Math.min(NEAR_DRIFT, Math.floor(NEAR_DRIFT * F / span));
  const dissolve = F >= N - DISSOLVE ? Math.round(64 * (F - (N - DISSOLVE) + 1) / (DISSOLVE + 1)) : 0;
  return { near, dissolve, bows, arrow, dots: f.trail, birds };
});
console.log(`${order.length} poses; gap ${info.gap} frames; aims`, info.aims);
rmSync(join(here, 'sheets'), { recursive: true, force: true });
const where = {};
for (const size of [50, 120]) where[size] = renderSheets(families[size].poses, join(here, 'sheets'), size, `s${size}`);
const cellDefs = order.map(o => ({ ...where[o.size][o.i], ...families[o.size].cells[o.i], rim: o.rim }));

// --- the frames ----------------------------------------------------------------
const { server, url } = await serve();
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  page.on('pageerror', e => { console.error('pageerror', e); process.exitCode = 1; });
  await page.goto(`${url}/clip/page.html`);
  await page.waitForFunction(() => window.ready, null, { timeout: 60000 });
  await page.evaluate(async ({ cellDefs }) => {
    window.C = await import('/clip/compose.js');
    window.sprites = await C.loadSheets(cellDefs);
  }, { cellDefs });
  if (!audit) for (const d of ['frames', 'frames1x']) { rmSync(join(top, d), { recursive: true, force: true }); mkdirSync(join(top, d)); }
  if (audit) {
    // every pixel the sprites change must be ink or halo (or a dot's); list any other
    const bad = await page.evaluate(plan => plan.map((f, F) => {
      const s = LAB.settings(), a = C.frame(pics, sprites, s, f), b = C.frame(pics, sprites, s, { ...f, bare: true });
      const ok = new Set(['bowInk', 'halo', 'birdInk'].map(k => s.colours[k]));
      const hex = (d, i) => '#' + [0, 1, 2].map(c => d[i + c].toString(16).padStart(2, '0')).join('');
      let n = 0, box = [1e9, 1e9, -1, -1];
      for (let i = 0; i < a.d.length; i += 4) {
        if (a.d[i] === b.d[i] && a.d[i + 1] === b.d[i + 1] && a.d[i + 2] === b.d[i + 2]) continue;
        if (ok.has(hex(a.d, i))) continue;
        n++; const x = (i / 4) % 760, y = Math.floor(i / 4 / 760);
        box = [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)];
      }
      return n ? `${F}: ${n} px ${box}` : null;
    }).filter(Boolean), plan);
    console.log(bad.length ? bad.join('\n') : 'audit: sprites change only ink and halo pixels');
  }
  for (let F = 0; F < N && !audit; F++) {
    if (only && !only.includes(F)) continue;
    const [a, b] = await page.evaluate(f => {
      const buf = C.frame(pics, sprites, LAB.settings(), f);  // f.bare: checks
      return [C.toPNG(buf, 2), C.toPNG(buf, 1)];
    }, bare ? { ...plan[F], bare: true } : plan[F]);
    const name = String(F).padStart(4, '0') + '.png';
    writeFileSync(join(top, 'frames', name), Buffer.from(a.split(',')[1], 'base64'));
    writeFileSync(join(top, 'frames1x', name), Buffer.from(b.split(',')[1], 'base64'));
  }
  if (!audit) console.log(`wrote ${only ? only.length : N} frames`);
} finally { await browser.close(); server.close(); }
