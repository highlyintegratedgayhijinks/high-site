// The card's three shapes as sprites (transparent, with their shadow on the
// belt baked in), at the card's 2x scale: 1 px here = 0.5 CSS px.
//
//   triangle  cut from the card's own belt@2x.png, where it is whole
//   tray      the Catalog feature art's big tray (crisp, its lower 3/5) over
//             the same tray on the sign, scaled up (its top, which the big
//             one runs off the art)
//   circle    the same for the wood disc: the big one's top third, the
//             sign's disc for the rest
//
// Each is cut with an exact geometric mask (triangle from lines fitted to the
// still, a rounded square, a disc), its edge pixels refilled from just inside
// so no belt colour fringes it, and given the still's soft shadow below.
// Usage: node shapes.js <belt@2x.png> <feature art png> <outdir>
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { load, save, blank, px } = require('./img.js');
const [beltPath, featPath, out] = process.argv.slice(2);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-shapes-'));

const PAD = 16, PAD_B = 40;   // sprite margins: sides/top, bottom (room for the shadow)

// Map a source image into a W x H canvas: source (sx,sy) lands on (dx,dy), scaled k.
function place(src, W, H, sx, sy, k, dx, dy) {
  const o = path.join(tmp, `p${Math.random().toString(36).slice(2)}.png`);
  execFileSync('magick', [src, '-alpha', 'on', '-virtual-pixel', 'transparent', '-filter', 'Lanczos',
    '-define', `distort:viewport=${W}x${H}+0+0`, '-distort', 'SRT', `${sx},${sy} ${k} 0 ${dx},${dy}`, '+repage', o]);
  return load(o);
}

// Signed distance (px, + inside) helpers.
const sdCircle = (cx, cy, r) => (x, y) => r - Math.hypot(x - cx, y - cy);
const sdRoundSq = (x0, y0, s, r) => (x, y) => {
  const h = s / 2, cx = x0 + h, cy = y0 + h;
  const qx = Math.abs(x - cx) - (h - r), qy = Math.abs(y - cy) - (h - r);
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
  return -outside;
};
const sdPoly = (pts) => (x, y) => {   // convex, clockwise in screen coords
  let d = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
    const ex = bx - ax, ey = by - ay, len = Math.hypot(ex, ey);
    d = Math.min(d, ((x - ax) * ey - (y - ay) * ex) / -len);
  }
  return d;
};

// Cut: colour from `col`, alpha from the SDF, edge refilled from inside, shadow under.
function cut(col, sdf, W, H, name) {
  const BAND = 1.2, IN = 1.8;
  const img = blank(W, H);
  const alpha = new Float32Array(W * H);
  const sample = (x, y) => {   // bilinear from col
    x = Math.min(W - 1.001, Math.max(0, x - 0.5)); y = Math.min(H - 1.001, Math.max(0, y - 0.5));
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, r = [0, 0, 0];
    for (const [ox, oy, w] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) {
      const p = px(col, x0 + ox, y0 + oy); for (let c = 0; c < 3; c++) r[c] += p[c] * w;
    }
    return r;
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const cx = x + 0.5, cy = y + 0.5, d = sdf(cx, cy);
    // coverage by 4x4 supersampling near the edge
    let a;
    if (d > 1.5) a = 1; else if (d < -1.5) a = 0; else {
      let n = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (sdf(x + (i + 0.5) / 4, y + (j + 0.5) / 4) > 0) n++;
      a = n / 16;
    }
    alpha[y * W + x] = a;
    if (a === 0) continue;
    let rgb;
    if (d >= BAND) rgb = px(col, x, y);
    else {
      const e = 0.5, gx = (sdf(cx + e, cy) - sdf(cx - e, cy)), gy = (sdf(cx, cy + e) - sdf(cx, cy - e));
      const gl = Math.hypot(gx, gy) || 1, step = IN - d;
      rgb = sample(cx + gx / gl * step, cy + gy / gl * step);
    }
    const i = (y * W + x) * 4; img.data[i] = rgb[0]; img.data[i + 1] = rgb[1]; img.data[i + 2] = rgb[2]; img.data[i + 3] = 255;
  }
  // Shadow: the mask moved 6 px down, blurred (sigma 5), black at 55%:
  // matched to the shadow under the still's triangle.
  const sh = blur(shift(alpha, W, H, 0, 6), W, H, 5);
  const res = blank(W, H);
  for (let k = 0; k < W * H; k++) {
    const a = alpha[k], s = sh[k] * 0.55, i = k * 4;
    const ao = a + s * (1 - a);
    if (ao <= 0) continue;
    for (let c = 0; c < 3; c++) res.data[i + c] = Math.round((img.data[i + c] * a) / ao);
    res.data[i + 3] = Math.round(ao * 255);
  }
  save(res, `${out}/${name}@2x.png`);
  // 1x: half size, averaged in linear-ish premultiplied space by magick.
  execFileSync('magick', [`${out}/${name}@2x.png`, '-filter', 'Box', '-resize', '50%', '-define', 'png:color-type=6', `${out}/${name}.png`]);
  return { w: W, h: H };
}
function shift(a, W, H, dx, dy) { const o = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const sx = x - dx, sy = y - dy; if (sx >= 0 && sy >= 0 && sx < W && sy < H) o[y * W + x] = a[sy * W + sx]; } return o; }
function blur(a, W, H, s) {
  const r = Math.ceil(s * 3), k = []; let t = 0; for (let i = -r; i <= r; i++) { const v = Math.exp(-(i * i) / (2 * s * s)); k.push(v); t += v; } for (let i = 0; i < k.length; i++) k[i] /= t;
  const tmpA = new Float32Array(W * H), o = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0; for (let i = -r; i <= r; i++) { const xx = x + i; if (xx >= 0 && xx < W) v += a[y * W + xx] * k[i + r]; } tmpA[y * W + x] = v; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0; for (let i = -r; i <= r; i++) { const yy = y + i; if (yy >= 0 && yy < H) v += tmpA[yy * W + x] * k[i + r]; } o[y * W + x] = v; }
  return o;
}
// Blend b over a by weight w(y) (0 = a, 1 = b), after matching b's mean colour to a's in the overlap rows.
function blendRows(a, b, W, H, y0, y1, gainRows) {
  const g = [0, 1, 2].map((c) => { let sa = 0, sb = 0; for (let y = gainRows[0]; y < gainRows[1]; y++) for (let x = 0; x < W; x++) { const pa = px(a, x, y), pb = px(b, x, y); if (pa[3] > 250 && pb[3] > 250) { sa += pa[c]; sb += pb[c]; } } return sb ? sa / sb : 1; });
  const o = blank(W, H);
  for (let y = 0; y < H; y++) {
    const t = Math.min(1, Math.max(0, (y - y0) / (y1 - y0))); const w = 1 - (t * t * (3 - 2 * t)); // 1 above y0 (b), 0 below y1 (a)
    for (let x = 0; x < W; x++) {
      const pa = px(a, x, y), pb = px(b, x, y), i = (y * W + x) * 4;
      const wb = pa[3] < 250 ? 1 : w;
      for (let c = 0; c < 3; c++) o.data[i + c] = pb[c] * g[c] * wb + pa[c] * (1 - wb);
      o.data[i + 3] = 255;
    }
  }
  console.log('gain', g.map((v) => v.toFixed(3)).join(' '));
  return o;
}

// The sign's disc, scaled up 2x, has lost the wood's fine grain. Put it back:
// streaks of noise drawn out along the grain (it runs "/", 0.35 px across
// per px down, measured on the still's disc), as strong as the big disc's own
// fine detail, fading in where the big disc's crisp art fades out.
function addGrain(col, W, H, ref, y0, y1) {
  const lum = (img, x, y) => { const p = px(img, x, y); return 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2]; };
  const hfRms = (get, ya, yb) => { let s = 0, n = 0; for (let y = ya; y < yb; y++) for (let x = 70; x < W - 70; x++) { const v = get(x, y) - (get(x - 2, y) + get(x + 2, y)) / 2; s += v * v; n++; } return Math.sqrt(s / n); };
  let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const g = () => { let u = 0; for (let i = 0; i < 6; i++) u += rnd(); return u - 3; };
  const NW = W + 80, NH = H + 20, noise = new Float32Array(NW * NH); for (let i = 0; i < noise.length; i++) noise[i] = g();
  const nz = (x, y) => { x = Math.max(0, Math.min(NW - 1.001, x)); y = Math.max(0, Math.min(NH - 1.001, y)); const x0 = Math.floor(x), y0 = Math.floor(y), f = x - x0, e = y - y0; const a = noise[y0 * NW + x0], b = noise[y0 * NW + x0 + 1], c = noise[(y0 + 1) * NW + x0], d = noise[(y0 + 1) * NW + x0 + 1]; return (a * (1 - f) + b * f) * (1 - e) + (c * (1 - f) + d * f) * e; };
  const GRAIN = 0.5, SL = -0.35, LEN = 12, streak = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, t = 0; for (let k = -2 * LEN; k <= 2 * LEN; k++) { const w = Math.exp(-(k * k) / (2 * LEN * LEN)); s += w * nz(x + 40 + k * SL, y + 10 + k); t += w; } streak[y * W + x] = s / t; }
  const cy0 = Math.round(y1) - 30, cy1 = Math.round(y1);           // a band of crisp rows
  const target = hfRms((x, y) => lum(ref, x, y), cy0, cy1);
  const have = hfRms((x, y) => lum(col, x, y), Math.round(y1) + 40, Math.round(y1) + 120);
  const nrm = hfRms((x, y) => streak[y * W + x], 30, H - 30);
  const amp = GRAIN * Math.sqrt(Math.max(0, target * target - have * have)) / nrm;
  console.log('grain: crisp hf', target.toFixed(2), 'soft hf', have.toFixed(2), 'amp', amp.toFixed(2));
  for (let y = 0; y < H; y++) {
    const t = Math.min(1, Math.max(0, (y - y0) / (y1 - y0))), w = t * t * (3 - 2 * t);
    if (!w) continue;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, L = 0.299 * col.data[i] + 0.587 * col.data[i + 1] + 0.114 * col.data[i + 2] || 1;
      const d = streak[y * W + x] * amp * w;
      for (let c = 0; c < 3; c++) col.data[i + c] = col.data[i + c] + d * col.data[i + c] / L;
    }
  }
}

const info = {};

// Every sprite sits on the still's own pixel grid: its origin (top left) at
// even coordinates of belt@2x.png and its size even, so the 1x sprite (half
// size) lands on whole CSS pixels. The shapes are where the still has them.
function frameOf(left, top, right, bottom) {
  const x0 = Math.floor((left - PAD) / 2) * 2, y0 = Math.floor((top - PAD) / 2) * 2;
  const W = Math.ceil((right + PAD - x0) / 2) * 2, H = Math.ceil((bottom + PAD_B - y0) / 2) * 2;
  return { x0, y0, W, H };
}

// ---- Triangle: from the still. Lines fitted to its edges:
// apex (169.83, 65.29), base y = 261.0, left x = 205.945 - 0.55319 y, right x = 132.264 + 0.57540 y.
{
  const yb = 261.0, apex = [169.83, 65.29];
  const L = [205.945 - 0.55319 * yb, yb], R = [132.264 + 0.57540 * yb, yb];
  const { x0, y0, W, H } = frameOf(L[0], apex[1], R[0], yb);
  const o = path.join(tmp, 'tri.png');
  execFileSync('magick', [beltPath, '-background', 'none', '-gravity', 'northwest', '-extent', `${W + x0}x${H + y0}`, '-crop', `${W}x${H}+${x0}+${y0}`, '+repage', o]);
  const col = load(o);
  const pts = [[apex[0] - x0, apex[1] - y0], [R[0] - x0, R[1] - y0], [L[0] - x0, L[1] - y0]];
  info.triangle = { ...cut(col, sdPoly(pts), W, H, 'triangle'), x: x0, y: y0 };
}

// ---- Tray: the still's, x 63..277 and bottom edge 34: a 214 px square, corner radius 29.
{
  const S = 214, R = 29, left = 63, bottom = 34, top = bottom - S;
  const { x0, y0, W, H } = frameOf(left, top, left + S, bottom);
  // big tray: x 1115..1400, bottom edge 166 (Catalog "Website, feature size.png")
  const big = place(featPath, W, H, 1115, 166, S / 285, left - x0, bottom - y0);
  // sign tray: x 315..417, y 397..499
  const sign = place(featPath, W, H, 315, 397, S / 102, left - x0, top - y0);
  const bigTop = bottom - y0 - 166 * (S / 285);   // first sprite row the big art covers
  const col = blendRows(big, sign, W, H, bigTop + 6, bigTop + 30, [bigTop + 30, bigTop + 60]);
  save(col, path.join(tmp, 'tray-col.png'));
  info.tray = { ...cut(col, sdRoundSq(left - x0, top - y0, S, R), W, H, 'tray'), x: x0, y: y0 };
}

// ---- Circle: the still's, centre x 168.75, top edge 391: 222 px across.
{
  const D = 222, r = D / 2, cx = 168.75, cy = 391 + r;
  const { x0, y0, W, H } = frameOf(cx - r, cy - r, cx + r, cy + r);
  // big disc: centre x 1257, top edge 863, radius 148.4
  const big = place(featPath, W, H, 1257, 863 + 148.4, r / 148.4, cx - x0, cy - y0);
  // sign disc: centre (365.5, 336), radius 55.25
  const sign = place(featPath, W, H, 365.5, 336, r / 55.25, cx - x0, cy - y0);
  const bigBottom = cy - r - y0 + (960 - 863) * (r / 148.4);   // last sprite row the big art covers
  const col = blendRows(sign, big, W, H, bigBottom - 34, bigBottom - 6, [bigBottom - 60, bigBottom - 34]);
  addGrain(col, W, H, big, bigBottom - 34, bigBottom - 6);
  save(col, path.join(tmp, 'circle-col.png'));
  info.circle = { ...cut(col, sdCircle(cx - x0, cy - y0, r), W, H, 'circle'), x: x0, y: y0 };
}
fs.writeFileSync(`${out}/shapes.json`, JSON.stringify(info, null, 2));
console.log(JSON.stringify(info));
fs.rmSync(tmp, { recursive: true, force: true });
