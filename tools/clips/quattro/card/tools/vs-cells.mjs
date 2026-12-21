// Each check/a-<t>.png's wordmark (device px at 222, 138) against the sheet
// cell frames.json says frame floor(t * 20) shows, over that cell's opaque
// pixels: the browser shows exactly the cell, with nothing of its neighbours.
import { readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const { decodePng } = await import(join(homedir(), 'htdocs/quattro/tools/png.mjs'));
const sheet = decodePng(readFileSync(join(here, '../logo-card@2x.png')));
const info = JSON.parse(readFileSync(join(here, '../frames.json'), 'utf8'));
const CW = 602, CH = 124, COLS = sheet.w / CW;
for (const f of readdirSync(join(here, '../check')).filter(f => /^a-[\d.]+\.png$/.test(f))) {
  const t = +f.slice(2, -4), frame = Math.floor(t * 20 + 1e-9), cell = info.frames[frame].cell;
  const sx = (cell % COLS) * CW, sy = Math.floor(cell / COLS) * CH;
  const a = decodePng(readFileSync(join(here, '../check', f))), c = a.rgba.length / (a.w * a.h);
  let n = 0, total = 0;
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    const k = ((sy + y) * sheet.w + sx + x) * 4; if (sheet.rgba[k + 3] !== 255) continue;
    total++;
    const i = ((138 + y) * a.w + 222 + x) * c;
    if ([0, 1, 2].some(q => a.rgba[i + q] !== sheet.rgba[k + q])) n++;
  }
  console.log(`${f}: frame ${frame}, cell ${cell}: ${n} of ${total} opaque px differ`);
}

// and no bleed: where both the shown cell and cell 0 are transparent, the
// shot must equal a-0.png (the still showing through), across the whole card
{
  const base = decodePng(readFileSync(join(here, '../check/a-0.png'))), c0 = base.rgba.length / (base.w * base.h);
  for (const f of readdirSync(join(here, '../check')).filter(f => /^a-[\d.]+\.png$/.test(f) && f !== 'a-0.png')) {
    const t = +f.slice(2, -4), cell = info.frames[Math.floor(t * 20 + 1e-9)].cell;
    const sx = (cell % COLS) * CW, sy = Math.floor(cell / COLS) * CH;
    const a = decodePng(readFileSync(join(here, '../check', f)));
    let n = 0;
    for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
      const u = x - 222, v = y - 138;
      if (u >= 0 && v >= 0 && u < CW && v < CH) {
        if (sheet.rgba[((sy + v) * sheet.w + sx + u) * 4 + 3] || sheet.rgba[(v * sheet.w + u) * 4 + 3]) continue;
      }
      const i = (y * a.w + x) * c0;
      if ([0, 1, 2].some(q => a.rgba[i + q] !== base.rgba[i + q])) n++;
    }
    console.log(`${f}: outside the wordmark, ${n} px differ from a-0.png`);
  }
}
