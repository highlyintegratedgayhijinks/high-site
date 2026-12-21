// Compares two card shots (1050 x 440 device px) over the wordmark's opaque
// pixels only (logo@2x.png's alpha), the wordmark at CSS (525/2 - 152, 69).
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
const { decodePng } = await import(join(homedir(), 'htdocs/quattro/tools/png.mjs'));
const [a, b, logo] = process.argv.slice(2, 5).map(p => decodePng(readFileSync(p)));
const ox = 222, oy = 138;   // where Chrome puts calc(50% - 152px) on a 525 card: 111 CSS px (it snaps 110.5 up)
const ch = i => i.rgba.length / (i.w * i.h);
let n = 0, total = 0;
for (let y = 0; y < logo.h; y++) for (let x = 0; x < logo.w; x++) {
  if (logo.rgba[(y * logo.w + x) * 4 + 3] !== 255) continue;
  total++;
  const i = ((oy + y) * a.w + ox + x) * ch(a), j = ((oy + y) * b.w + ox + x) * ch(b);
  if ([0, 1, 2].some(c => a.rgba[i + c] !== b.rgba[j + c])) { n++; if (process.env.SHOW && n <= 10) console.log(x, y, a.rgba.slice(i, i + 3).join(), b.rgba.slice(j, j + 3).join()); }
}
console.log(`opaque wordmark pixels: ${total}, differing: ${n}`);
