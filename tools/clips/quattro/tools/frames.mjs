// The Quattro card's hover loop: the machine's face (its plated violet disc,
// with the inner ring of rivets) turns a quarter at a time, as the stage
// does under the crank, four times round, settling with a little overshoot
// onto each side; the googly eyes in its portholes ride round with it,
// their pupils lagging and swinging back, and blink now and then.
//
//   node frames.mjs [--png N ...] [--raw OUT.rgb]
//
// --raw writes every frame, 500 x 220 RGB (one pixel a game pixel), one after
// another, for ffmpeg to double; --png N writes frame N as ../scratch/fN.png
// (500 x 220). Reads ../scratch/layers.json (node layers.mjs).
import { readFileSync, writeFileSync, openSync, writeSync, closeSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const REPO = process.env.QUATTRO || join(homedir(), 'htdocs/quattro');
const { encodePng } = await import(join(REPO, 'tools/png.mjs'));
const L = JSON.parse(readFileSync(join(here, '../scratch/layers.json'), 'utf8'));
const { W, H, cx: CX, cy: CY, pad: PAD } = L;
const bits = s => new Uint8Array(Buffer.from(s, 'base64'));
const ART = bits(L.art), FACE = bits(L.face), DISC = bits(L.disc), ROTOR = bits(L.rotor);

// ---- timeline ----
export const FPS = 30, N = 240;          // 8 s
const SEG = 60, TURN_AT = 20, TURN = 20;  // each quarter: rest 20, turn 20 frames, rest 20
// The turn: ease in and out, a little past the side and back onto it
// (easeOutBack-like on the second half), as the stage settles on a side.
function ease(s) {
  if (s <= 0) return 0;
  if (s >= 1) return 1;
  const b = 1.4;   // overshoot ~4 degrees on a quarter turn
  // smooth start (cubic in), then back-out to 1
  if (s < 0.5) { const u = s * 2; return 0.5 * u * u * u; }
  const u = (s - 0.5) * 2 - 1;  // -1..0
  return 0.5 + 0.5 * (1 + (b + 1) * u * u * u + b * u * u);
}
function faceAngle(f) {             // degrees, clockwise, continuous (f may run past N)
  const k = Math.floor(f / SEG), t = f - k * SEG;
  return 90 * k + 90 * ease((t - TURN_AT) / TURN);
}

// ---- googly pupils: each a damped spring about where it looks on the cover
// (relative to the face), dragged by the face's turning: phi'' = -w0^2 phi
// - 2 z w0 phi' - theta''. Simulated two loops through so the second is in
// its steady state, and the loop meets itself.
const P = L.portholes;
const SUB = 8, dt = 1 / FPS / SUB;
const wob = P.map(() => new Float64Array(N));
P.forEach((p, i) => {
  const w0 = 2 * Math.PI / (0.65 + 0.05 * i), z = 0.42;
  let phi = 0, v = 0;
  const th = t => faceAngle(t * FPS) * Math.PI / 180;
  for (let f = 0; f < 2 * N; f++) {
    for (let s = 0; s < SUB; s++) {
      const t = (f + s / SUB) / FPS, h = 1e-3;
      const acc = (th(t + h) - 2 * th(t) + th(t - h)) / (h * h);
      const a = -w0 * w0 * phi - 2 * z * w0 * v - acc;
      v += a * dt; phi += v * dt;
    }
    if (f >= N) wob[i][(f + 1) % N] = phi;   // phi at the start of frame f+1
  }
});

// Blinks: [eye, first frame], 160 ms (5 frames: half, half, shut, shut, half).
const BLINKS = [[0, 52], [3, 96], [1, 131], [5, 168], [2, 203], [4, 226], [0, 150]];
function lid(i, f) {
  for (const [e, at] of BLINKS) if (e === i && f >= at && f < at + 5) return f - at === 2 || f - at === 3 ? 'shut' : 'half';
  return null;
}

// ---- the game's eye sprites (source/view.lua) ----
const RIM = ['...####...', '.########.', '.########.', '##########', '##########',
             '##########', '##########', '.########.', '.########.', '...####...'];
const WHITE_IN = ['..####..', '.######.', '########', '########', '########', '########', '.######.', '..####..'];
const PUPIL = ['.##.', '####', '####', '.##.'];
const SPOTS = [[2, 0], [2, 1], [1, 2], [0, 2], [-1, 2], [-2, 1], [-2, 0], [-2, -1], [-1, -2], [0, -2], [1, -2], [2, -1]]
  .map(([x, y]) => [x, y, Math.atan2(y, x)]);
function pupilSpot(th) {   // as Eyes.pupilSpot: nearest spot to the whole degree
  const d = (((Math.floor(th * 180 / Math.PI + 0.5)) % 360) + 360) % 360, a = d * Math.PI / 180;
  let best = SPOTS[0], bc = -2;
  for (const s of SPOTS) { const c = Math.cos(s[2] - a); if (c > bc) { best = s; bc = c; } }
  return best;
}

// 0 black, 1 white, 2 violet (face), 3 eye white (stays white on the face)
const BLACK = [0, 0, 0], WHITE = [255, 255, 255], VIOLET = [190, 170, 240];

export function frame(f) {
  const deg = Math.round(faceAngle(f));      // whole degrees, as the game's rotate.c
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const px = new Uint8Array(W * H);
  const RH = H + 2 * PAD;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = y * W + x;
    if (!DISC[k]) { px[k] = ART[k]; continue; }
    // inverse-rotate the pixel's centre about the machine's centre (a pixel corner)
    const u = x + 0.5 - CX, v = y + 0.5 - CY;
    const sx = Math.floor(CX + u * c + v * s), sy = Math.floor(CY + PAD - u * s + v * c);
    px[k] = sx >= 0 && sx < W && sy >= 0 && sy < RH ? ROTOR[sy * W + sx] : 0;
  }
  // the eyes, upright, where their portholes have been carried to
  const eyeWhite = new Uint8Array(W * H);
  P.forEach((p, i) => {
    const ex = p[0] + p[4], ey = p[1] + p[5];
    const qx = Math.round(CX + ex * c - ey * s), qy = Math.round(CY + ex * s + ey * c);
    const set = (rows, ox, oy, val) => rows.forEach((r, j) => [...r].forEach((ch, i2) => {
      if (ch !== '#') return;
      const X = ox + i2, Y = oy + j;
      if (X < 0 || Y < 0 || X >= W || Y >= H) return;
      px[Y * W + X] = val; eyeWhite[Y * W + X] = val;
    }));
    set(RIM, qx - 5, qy - 5, 0);
    set(WHITE_IN, qx - 4, qy - 4, 1);
    const l = lid(i, f);
    if (l !== 'shut') {
      const th = p[3] * Math.PI / 180 + a + wob[i][f];
      const [sx, sy] = pupilSpot(th);
      set(PUPIL, qx - 2 + sx, qy - 2 + sy, 0);
    }
    if (l === 'half') set(RIM.slice(0, 5), qx - 5, qy - 5, 0);
    if (l === 'shut') { set(RIM, qx - 5, qy - 5, 0); set(['#......#', '.######.'], qx - 4, qy - 1, 1); }
  });
  const rgb = new Uint8Array(W * H * 3);
  for (let k = 0; k < W * H; k++) {
    const col = !px[k] ? BLACK : eyeWhite[k] ? WHITE : FACE[k] ? VIOLET : WHITE;
    rgb.set(col, k * 3);
  }
  return rgb;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--png') { const n = +args[++i]; writeFileSync(join(here, `../scratch/f${n}.png`), encodePng(W, H, frame(n))); }
    else if (args[i] === '--raw') {
      const fd = openSync(args[++i], 'w');
      for (let f = 0; f < N; f++) writeSync(fd, frame(f));
      closeSync(fd);
    } else if (args[i] === '--angles') {
      for (let f = 0; f < N; f++) console.log(f, Math.round(faceAngle(f)), P.map((_, j) => Math.round(wob[j][f] * 180 / Math.PI)).join(' '));
    }
  }
}
