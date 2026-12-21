// Split the card's belt (belt@2x.png, 360x440) into:
//   belt-surface@2x.png  260x48  the slats, one seam period, repeating vertically
//   belt-frame@2x.png    360x440 the rails, rivets and wall shadow, surface cut out
// and work out the still's static top-to-bottom lighting on the surface, which the
// tile cannot carry (it repeats), as a CSS gradient of black over the surface.
// Usage: node belt.js <belt@2x.png> <outdir>
const { load, save, blank, px } = require('./img.js');
const [src, out] = process.argv.slice(2);
const b = load(src);
const X0 = 40, X1 = 300, W = X1 - X0;   // the surface between the rails (2x px)
const PITCH = 48;                        // slat pitch (2x px): seams at 16, 64, 112, ...
const T0 = 310;                          // tile rows 310..357: clear of every shape

// Tile, raw.
const tile = blank(W, PITCH);
for (let y = 0; y < PITCH; y++) for (let x = 0; x < W; x++) tile.data.set(px(b, X0 + x, T0 + y), (y * W + x) * 4);

// Lighting: the still's surface is lit brighter in the middle. Measure each
// slat's flat part (the 13 rows before its seam) on the columns left of every
// shape and its shadow (44-58), against the same rows of the tile.
const lum = (p) => 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2];
const plateau = (img, x0, yA) => { let s = 0, n = 0; for (let y = yA; y < yA + 13; y++) for (let x = x0; x < x0 + 15; x++) { s += lum(px(img, x, y)); n++; } return s / n; };
const ref = plateau(tile, 44 - X0, 352 - T0 - 14);
const samples = [];  // [row, ratio to tile]
for (let seam = 16; seam <= 448; seam += PITCH) {
  const yA = seam - 14; if (yA < 0 || yA + 13 > 440) continue;
  samples.push([seam - 8, plateau(b, 44, yA) / ref]);
}
const Gmax = Math.max(...samples.map((s) => s[1]));
// The tile is brightened to the still's brightest row; the gradient takes it back down.
const lit = blank(W, PITCH);
for (let i = 0; i < tile.data.length; i += 4) {
  for (let c = 0; c < 3; c++) lit.data[i + c] = Math.round(tile.data[i + c] * Gmax);
  lit.data[i + 3] = 255;
}
save(lit, `${out}/belt-surface@2x.png`);

// Frame: the still with the surface cut out.
const frame = { w: b.w, h: b.h, data: new Uint8ClampedArray(b.data) };
for (let y = 0; y < b.h; y++) for (let x = X0; x < X1; x++) frame.data[(y * b.w + x) * 4 + 3] = 0;
save(frame, `${out}/belt-frame@2x.png`);

// Gradient: black at 1 - G/Gmax, a stop at each slat's middle (in CSS px).
// Run the first and last slope out to the card's top (0) and bottom (220px).
const ext = (a, b, y) => [y, a[1] + (b[1] - a[1]) * (y - a[0]) / (b[0] - a[0])];
const n = samples.length;
const all = [ext(samples[0], samples[1], 0), ...samples, ext(samples[n - 2], samples[n - 1], 440)];
const stops = all.map(([y, g]) => `rgba(0,0,0,${(1 - g / Gmax).toFixed(3)}) ${(y / 2).toFixed(0)}px`);
console.log(JSON.stringify({ ref, Gmax, samples, gradient: `linear-gradient(${stops.join(', ')})` }));

// 1x: the surface halved; the frame cut from the card's own belt.png (same cut, halved).
const { execFileSync } = require('child_process');
execFileSync('magick', [`${out}/belt-surface@2x.png`, '-filter', 'Box', '-resize', '50%', `${out}/belt-surface.png`]);
const b1 = load(src.replace('@2x', ''));
for (let y = 0; y < b1.h; y++) for (let x = X0 / 2; x < X1 / 2; x++) b1.data[(y * b1.w + x) * 4 + 3] = 0;
save(b1, `${out}/belt-frame.png`);
