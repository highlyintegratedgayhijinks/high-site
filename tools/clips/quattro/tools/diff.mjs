import { readFileSync } from 'node:fs';
import { decodePng } from '/Users/manfroze/htdocs/quattro/tools/png.mjs';
const a = decodePng(readFileSync(process.argv[2])), b = decodePng(readFileSync(process.argv[3]));
const ca = a.rgba.length / (a.w * a.h), cb = b.rgba.length / (b.w * b.h);
let n = 0, ex = [];
for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
  const i = (y * a.w + x) * ca, j = (y * b.w + x) * cb;
  if (a.rgba[i] !== b.rgba[j] || a.rgba[i + 1] !== b.rgba[j + 1] || a.rgba[i + 2] !== b.rgba[j + 2]) { n++; if (ex.length < 10) ex.push([x, y, a.rgba.slice(i, i+3).join(','), b.rgba.slice(j, j+3).join(',')]); }
}
console.log(a.w, a.h, b.w, b.h, 'diff px', n, JSON.stringify(ex));
