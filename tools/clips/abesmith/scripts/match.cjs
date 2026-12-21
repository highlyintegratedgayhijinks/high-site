// usage: node match.cjs <template.png> <image.png> ... : where the template sits in each image
const { PNG } = require('playwright-core/lib/utilsBundle');
const fs = require('fs');
const [tp, ...imgs] = process.argv.slice(2);
const T = PNG.sync.read(fs.readFileSync(tp));
const pts = [];
for (let i = 0; i < 3000; i++) { const x = Math.floor(Math.random() * T.width), y = Math.floor(Math.random() * T.height); pts.push([x, y, (y * T.width + x) * 4]); }
for (const ip of imgs) {
  const I = PNG.sync.read(fs.readFileSync(ip));
  let best = [Infinity];
  for (let oy = 0; oy + T.height <= I.height; oy += 2) for (let ox = 0; ox + T.width <= I.width; ox += 2) {
    let s = 0;
    for (let k = 0; k < 300; k++) { const [x, y, ti] = pts[k]; const ii = ((oy + y) * I.width + ox + x) * 4; s += Math.abs(I.data[ii] - T.data[ti]) + Math.abs(I.data[ii + 1] - T.data[ti + 1]) + Math.abs(I.data[ii + 2] - T.data[ti + 2]); if (s > best[0]) break; }
    if (s < best[0]) best = [s, ox, oy];
  }
  let s = 0; const [, ox, oy] = best;
  for (const [x, y, ti] of pts) { const ii = ((oy + y) * I.width + ox + x) * 4; s += Math.abs(I.data[ii] - T.data[ti]) + Math.abs(I.data[ii + 1] - T.data[ti + 1]) + Math.abs(I.data[ii + 2] - T.data[ti + 2]); }
  console.log(ip, 'offset device px', ox, oy, 'css', ox / 2, oy / 2, 'mean abs diff', (s / pts.length / 3).toFixed(2));
}
