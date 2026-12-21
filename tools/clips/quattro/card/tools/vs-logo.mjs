import { readFileSync } from 'node:fs';
import { decodePng } from '/Users/manfroze/htdocs/quattro/tools/png.mjs';
const logo = decodePng(readFileSync(new URL('../scratch/logo@2x.png', import.meta.url)));
for (const f of process.argv.slice(2)) {
  const a = decodePng(readFileSync(f)), c = a.rgba.length / (a.w * a.h);
  let n = 0;
  for (let y = 0; y < logo.h; y++) for (let x = 0; x < logo.w; x++) {
    const k = (y * logo.w + x) * 4; if (logo.rgba[k + 3] !== 255) continue;
    const i = ((138 + y) * a.w + 222 + x) * c;
    if ([0, 1, 2].some(q => a.rgba[i + q] !== logo.rgba[k + q])) n++;
  }
  console.log(f, 'opaque logo pixels differing from logo@2x.png:', n);
}
