// The QUATTRO wordmark replaying the launcher card's 5 s loop (title.lua,
// Title.card): the Q's pupil swinging as the card rocks, and the O's blink.
// Pupil and lid per frame come from the game's code via pdpreview
// (card-extra.lua appended to tools/cover.lua); the masks are tinted and
// bordered exactly as tools/cover.mjs does the itch wordmark, cut to the
// card's logo.png box, identical frames merged into one sheet.
//   node card.mjs  ->  ../logo-card.png, ../logo-card@2x.png, ../frames.json, ../logo-card.css
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const REPO = process.env.QUATTRO || join(homedir(), 'htdocs/quattro');
const { decodePng, encodePng } = await import(join(REPO, 'tools/png.mjs'));
const GAP = 1.5, OUTLINE = 2.5, CLEAR = 4.5;                      // tools/cover.mjs:34
const TINT = [[232, 255, 112], [170, 232, 74], [96, 196, 82], [38, 150, 104], [20, 100, 104]];   // tools/cover.mjs:30
const BAYER = [[0, 2], [3, 1]];
const W = 500, H = 220, CY = 100, SW = 400, SPLIT = 250;          // Q left of SPLIT, O right
const BOX = { x: 98, y: 69, w: 301, h: 62 };                      // logo.png's box in the still
const FPS = 20, LOOP_S = 5;
const COLS = 7;   // cells per row: the @2x sheet stays under 8192 px wide (some mobile GPUs' limit)

const tmp = mkdtempSync(join(tmpdir(), 'quattro-card-'));
const pre = join(tmp, 'pre.lua');
writeFileSync(pre, readFileSync(join(REPO, 'tools/cover.lua'), 'utf8') + readFileSync(join(here, 'card-extra.lua'), 'utf8'));
const size = `Cover.size(${W}, ${H}, false, ${CY})`;
const run = args => execFileSync('pdpreview', ['render', 'source', '--pre', pre, '--frames', '1', ...args], { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
function mask(what) {
  const px = new Uint8Array(W * H);
  for (const left of [0, W - SW]) {
    const out = join(tmp, 'p.png');
    run(['--eval', `(function() ${size} CardLoop.draw(0, '${what}', ${left}) end)()`, '--crop', `0,0,${SW},${H}`, '--scale', '1', '--bw', '--out', out]);
    const { rgba } = decodePng(readFileSync(out));
    for (let y = 0; y < H; y++) for (let x = 0; x < SW; x++) px[y * W + left + x] = rgba[(y * SW + x) * 4] > 127 ? 1 : 0;
  }
  return px;
}
let info, M, checks = {};
const CHECK = [10, 43, 63];
try {
  info = JSON.parse(run(['--eval', `(function() ${size} return CardLoop.frames() end)()`]).trim().split('\n').pop());
  M = Object.fromEntries(['base', 'open', 'half', 'shut'].map(k => [k, mask(k)]));
  for (const f of CHECK) checks[f] = mask(`full:${info.frames[f].th}:${info.frames[f].lid}`);
} finally { rmSync(tmp, { recursive: true, force: true }); }

// a frame's mask: the letters and the pupil where it is on the Q's side, the
// wordmark with its lid on the O's
function compose(fr) {
  const m = new Uint8Array(W * H), lid = M[fr.lid];
  for (let k = 0; k < W * H; k++) m[k] = (k % W) < SPLIT ? M.base[k] : lid[k];
  info.pupil.forEach((row, j) => [...row].forEach((c, i) => { if (c === '#') m[(fr.py + j) * W + fr.px + i] = 1; }));
  return m;
}
let top = H, bottom = -1;
M.open.forEach((v, i) => { if (v) { top = Math.min(top, Math.floor(i / W)); bottom = Math.max(bottom, Math.floor(i / W)); } });
function tint(logo) {
  const R = Math.ceil(CLEAR), dist = new Float32Array(W * H).fill(Infinity);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!logo[y * W + x]) continue;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const u = x + dx, v = y + dy;
      if (u < 0 || v < 0 || u >= W || v >= H) continue;
      const d = Math.hypot(dx, dy), k = v * W + u;
      if (d < dist[k]) dist[k] = d;
    }
  }
  const out = new Uint8Array(BOX.w * BOX.h * 4);
  for (let j = 0; j < BOX.h; j++) for (let i = 0; i < BOX.w; i++) {
    const x = BOX.x + i, y = BOX.y + j, d = dist[y * W + x];
    let c = null;
    if (d === 0) {
      const p = ((y - top) / (bottom - top)) * (TINT.length - 1), lower = Math.floor(p);
      c = TINT[Math.min(TINT.length - 1, p - lower > (BAYER[y % 2][x % 2] + 0.5) / 4 ? lower + 1 : lower)];
    } else if (d <= GAP) c = [0, 0, 0];
    else if (d <= OUTLINE) c = [255, 255, 255];
    else if (d <= CLEAR) c = [0, 0, 0];
    if (c) out.set([...c, 255], (j * BOX.w + i) * 4);
  }
  return out;
}

// the composed masks against the game's own full drawing, on a few frames
for (const f of CHECK) {
  const a = compose(info.frames[f]), b = checks[f];
  let n = 0; for (let k = 0; k < W * H; k++) if (a[k] !== b[k]) n++;
  console.log(`frame ${f} (${info.frames[f].px},${info.frames[f].py},${info.frames[f].lid}): composed vs drawLogo, ${n} px differ`);
}

// frames, deduplicated by state (pupil place and lid)
const cells = [], cellOf = new Map(), seq = [];
info.frames.forEach(fr => {
  const key = `${fr.px},${fr.py},${fr.lid}`;
  if (!cellOf.has(key)) { cellOf.set(key, cells.length); cells.push({ key, rgba: tint(compose(fr)) }); }
  seq.push(cellOf.get(key));
});
for (const n of [1, 2]) {
  const fw = BOX.w * n, fh = BOX.h * n, rows = Math.ceil(cells.length / COLS), sw = fw * Math.min(COLS, cells.length), sh = fh * rows, out = new Uint8Array(sw * sh * 4);
  cells.forEach((c, s) => {
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
      const k = (Math.floor(y / n) * BOX.w + Math.floor(x / n)) * 4;
      out.set(c.rgba.subarray(k, k + 4), ((Math.floor(s / COLS) * fh + y) * sw + (s % COLS) * fw + x) * 4);
    }
  });
  writeFileSync(join(here, `../logo-card${n === 2 ? '@2x' : ''}.png`), encodePng(sw, sh, out, 4));
  console.log(`logo-card${n === 2 ? '@2x' : ''}.png ${sw} x ${sh}: ${cells.length} cells of ${fw} x ${fh}`);
}

// runs of the same cell -> step-end keyframes over the 5 s loop (frame f at f%)
const runs = [];
seq.forEach((c, f) => { if (!runs.length || runs[runs.length - 1].cell !== c) runs.push({ from: f, cell: c }); });
const pct = f => +(f * 100 / (FPS * LOOP_S)).toFixed(4);
const pos = c => `${-BOX.w * (c % COLS)}px ${-BOX.h * Math.floor(c / COLS)}px`;
const kf = runs.map(r => `  ${pct(r.from)}% { background-position: ${pos(r.cell)}; }`).join('\n');
const css = `/* The QUATTRO wordmark replaying the Playdate launcher card's 5 s loop
   (quattro source/title.lua, Title.card, 20 fps): the Q's pupil swinging as
   the card rocks one way at 0.1 s and the other at 2.8 s, and the O's blink
   at 2.1 s. Sheet: ${cells.length} cells of 301 x 62 CSS, ${COLS} to a row, identical frames merged;
   cell 0 is logo.png exactly. Generated by tools/card.mjs. */
.quattro-logo-card {
  position: absolute;
  left: calc(50% - 152px);
  top: 69px;
  width: 301px;
  height: 62px;
  background: image-set(url(logo-card.png) 1x, url(logo-card@2x.png) 2x) 0 0 / ${BOX.w * Math.min(COLS, cells.length)}px ${BOX.h * Math.ceil(cells.length / COLS)}px no-repeat;
  image-rendering: pixelated;
  z-index: 1;
  animation: quattro-card 5s step-end infinite;
}
@keyframes quattro-card {
${kf}
  100% { background-position: 0 0; }
}
`;
writeFileSync(join(here, '../logo-card.css'), css);
writeFileSync(join(here, '../frames.json'), JSON.stringify({
  fps: FPS, loop_s: LOOP_S, cells: cells.map((c, i) => ({ cell: i, state: c.key, background_position: pos(i) })),
  frames: info.frames.map((fr, f) => ({ frame: f, t_ms: f * 1000 / FPS, cell: seq[f], pupil_px: [fr.px - BOX.x, fr.py - BOX.y], th: fr.th, lid: fr.lid })),
  runs: runs.map((r, i) => ({ cell: r.cell, from_frame: r.from, to_frame: (runs[i + 1]?.from ?? FPS * LOOP_S) - 1, from_ms: r.from * 50, ms: ((runs[i + 1]?.from ?? FPS * LOOP_S) - r.from) * 50 })),
}, null, 1));
console.log(`${runs.length} runs; keyframes in logo-card.css`);
