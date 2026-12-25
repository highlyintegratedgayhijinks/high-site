// Renders the trailer's frames from the stage: out/frames-<S>x/00000.jpg …
//
//   node trailer/render.mjs [--scale 2] [--from s] [--to s] [--every n]
//   node trailer/render.mjs --thumb    the YouTube thumbnail, out/thumbnail.jpg
//   CUT=v2 node trailer/render.mjs …   the same for v2, in out/v2/
//
// --scale 2: 3840 x 2160 (the master); 1: a 1080p draft. --every n renders
// one frame in n (to look at, not to encode).
import { chromium } from 'playwright';
import { mkdirSync, readdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as EDITMOD from './edit.mjs';
import { tiles, TILE, TILT } from './grid.mjs';
import { homedir } from 'node:os';
import { execFileSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
const S = +arg('--scale', 2);
const { FPS, BEAT, T0, SHOTS, CLIPS, CATS, MONTAGE, END, END_IDENT, IDENT_LAND, OUTDIR } = EDITMOD;
const THUMB = process.argv.includes('--thumb');
const from = +arg('--from', 0), to = +arg('--to', END), every = +arg('--every', 1);

const OUT = join(here, OUTDIR);   // CUT=v2: out/v2
const PREP = join(OUT, `prep-${S}x`);
const count = (d) => (existsSync(d) ? readdirSync(d).filter((f) => !f.startsWith('.') && !f.endsWith('.json')).length : 0);

const catOf = {};
let cur = null;
for (const [beat, , kind, a] of SHOTS) { if (kind === 'cat') cur = a; catOf[beat] = cur; }
const EDIT = {
  FPS, BEAT, T0, SHOTS, CLIPS, CATS, MONTAGE, END_IDENT, IDENT_LAND, catOf,
  identFrames: count(join(PREP, 'ident')),
  clipFrames: Object.fromEntries(Object.keys(CLIPS).map((id) => [id, count(join(PREP, 'clips', id))])),
  gridFrames: Object.fromEntries(Object.keys(CLIPS).map((id) => [id, count(join(PREP, 'grid', id))])),
  GRID: { tiles: tiles(), TILE, TILT },
  THUMB,
};
for (const [id, n] of Object.entries(EDIT.clipFrames)) if (!n) console.warn('no frames yet for', id);

const TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png' };
const map = (p) => {
  if (p === '' || p === 'stage.html') return join(here, 'stage.html');
  if (p === 'ident.js') return join(homedir(), 'htdocs', 'high-ident', 'dist', 'ident.js');
  if (p.startsWith('prep/')) return join(PREP, p.slice(5));
  return null;
};

const dir = join(OUT, `frames-${S}x`);
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: S });
  page.on('pageerror', (e) => console.error('pageerror', e.message));
  await page.route('http://stage.local/**', (route) => {
    const p = decodeURIComponent(new URL(route.request().url()).pathname.slice(1));
    const f = map(p);
    if (!f || !existsSync(f)) return route.fulfill({ status: 404, body: 'no ' + p });
    route.fulfill({ status: 200, contentType: TYPES[extname(f)] || 'application/octet-stream', body: readFileSync(f) });
  });
  await page.goto('http://stage.local/stage.html', { waitUntil: 'load' });
  await page.evaluate(async (E) => {
    window.EDIT = E;
    while (!window.drawIdent) await new Promise((r) => setTimeout(r, 20));
    await Promise.all(['400', '500', '700'].map((w) => document.fonts.load(`${w} 100px "Space Grotesk"`)));
    await document.fonts.ready;
  }, EDIT);
  if (THUMB) {
    // the end's grid, a few seconds in, with the whole wordmark on its plate
    const endBeat = SHOTS.find((s) => s[2] === 'end')[0];
    await page.evaluate((t) => window.show(t), T0 + endBeat * BEAT + 2.5);
    await page.screenshot({ path: join(OUT, 'thumbnail@2x.png') });
    execFileSync('magick', [join(OUT, 'thumbnail@2x.png'), '-resize', '1280x720', '-quality', '92', join(OUT, 'thumbnail.jpg')]);
    console.log(join(OUTDIR, 'thumbnail.jpg'));
  } else {
    const k0 = Math.round(from * FPS), k1 = Math.round(to * FPS);
    const t0 = Date.now();
    for (let k = k0; k < k1; k += every) {
      await page.evaluate((t) => window.show(t), k / FPS);
      await page.screenshot({ path: join(dir, String(k).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 93 });
      if (k % 150 === 0) console.log(`${(k / FPS).toFixed(1)}s`, `${((Date.now() - t0) / 1000).toFixed(0)}s elapsed`);
    }
    console.log('frames', k0, '→', k1, 'in', dir);
  }
} finally {
  await browser.close();
}
