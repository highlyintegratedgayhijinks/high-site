// Bakes the loop seam: the last X frames fade into the PRE idle frames that
// lead into frame 0, so the end flows into the start.
// usage: node assemble.cjs <rawdir> <outdir> <pre> <X>
const { PNG } = require('playwright-core/lib/utilsBundle');
const fs = require('fs'), path = require('path');
const [raw, out, preS, xS] = process.argv.slice(2);
const PRE = +preS, X = +xS;
const files = fs.readdirSync(raw).filter(f => /^f\d+\.png$/.test(f)).sort();
const N = files.length - PRE;
fs.mkdirSync(out, { recursive: true });
for (let i = 0; i < N; i++) {
  const src = path.join(raw, files[PRE + i]), dst = path.join(out, `g${String(i).padStart(4, '0')}.png`);
  const j = i - (N - X);
  if (j < 0) { fs.copyFileSync(src, dst); continue; }
  const a = PNG.sync.read(fs.readFileSync(src));
  const b = PNG.sync.read(fs.readFileSync(path.join(raw, files[PRE - X + j])));
  const t = (j + 1) / (X + 1);
  for (let k = 0; k < a.data.length; k += 4) for (let c = 0; c < 3; c++) a.data[k + c] = Math.round(a.data[k + c] * (1 - t) + b.data[k + c] * t);
  fs.writeFileSync(dst, PNG.sync.write(a));
}
console.log('frames', N);
