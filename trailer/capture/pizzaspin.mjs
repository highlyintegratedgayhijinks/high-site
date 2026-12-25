// Films Pizza Spin (~/htdocs/pizzaspin) for the trailer: the game's own Lua
// (its GameScene, slices, orders, dish, cooking, streak and pay) run headless
// by pdpreview, with pizzaspin-pre.lua standing in for what pdpreview's shim
// lacks (sprites that draw, image tables, timers and animators, sound),
// starting a fourth shift and played by a scripted cook. Framed in the
// Playdate's edge as the other Playdate games are (toolbox/trailer/frame.mjs).
//
//   node trailer/capture/pizzaspin.mjs [--log | --stills DIR]
//
// --log prints the cook's moves and stops; --stills DIR writes every 15th
// frame as a PNG instead of the video. --seed, --stage, --from and --frames
// film another take (pizzaspin's seeds 1-30 at stages 4 and 5 were tried for
// the most serves and fewest throwaways in 2.4 s; this one won).
//
// Out: out/captures/pizzaspin.mp4 (3840 x 2160, 30 fps, H.264, a silent
// track) and out/captures/pizzaspin-preview.mp4 (1080p). It prints every
// move the cook makes, in clip seconds. The run is the same every time:
// math.random is seeded (SHOT.seed) and the clock is fixed (fixed-clock.mjs).
//
// The game is run from a mirror in /tmp: links to every file of the game,
// plus what pdpreview can't read from it as it is:
//  * the fonts carry their glyph table inside the .fnt (data=): split into a
//    .fnt and its NAME-table-W-H.png, as shipshape.mjs does;
//  * image tables (NAME-table-W-H.png) cut into one PNG a cell, under
//    __cells/, and their count written into the pre (SHEETS);
//  * inverted copies of the images an angry order inverts, under __inv/
//    (the shim can't read pixels back, so invertedImage can't be made live);
//  * the SDK's CoreLibs timer, animator and easing, under __sdk/: the real
//    ones, run as they are on the device.
// Nothing in the game's repo is touched.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOME = homedir();
const TOOLBOX = join(HOME, 'htdocs/toolbox/trailer');
const { toRgb, W, H } = await import(join(TOOLBOX, 'record.mjs'));
const { encode } = await import(join(TOOLBOX, 'frame.mjs'));
const { decodePng, encodePng } = await import(join(HOME, 'htdocs/toolbox/pdpreview/runtime/png.mjs'));

const run = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const SOURCE = join(HOME, 'htdocs/pizzaspin/source');
const SDK = join(HOME, 'Developer/PlaydateSDK/CoreLibs');
const PRE = join(here, 'pizzaspin-pre.lua');
const OUT = join(here, '..', 'out', 'captures');

// The shift: stage 4 (four orders up, three toppings each, customers), the
// counter filled at once, $64 in the register, three serves into a streak;
// the cook plays from the first frame. SHOT goes into the pre as Lua.
const SHOT = { seed: 13, stage: 4, score: 64, serves: 3 };
// The clip is pdpreview's frames FROM .. FROM + FRAMES - 1: from 8 s into
// the shift, mid-turn, so the pizza is moving in the first frame.
const FROM = 239, FRAMES = 225;
// The pass, in clip seconds:
//   0.0  the pizza turning, every slice dressed, four orders up
//   0.2  serve (+$2 tip, $69); the fire cooks the next slice while a topping
//        goes on the left one; turn
//   1.17 serve (+$4, the streak to x2); cook, two toppings, turn
//   2.13 serve (+$4); cook, toppings, turn
//   3.13 serve (+$2): the counter is empty, a new order comes up
//   3.3  four toppings thrown away, then two slices dressed for the new
//        orders, turns, one trashed, cooked
//   6.37 serve (+$4 tip, $93)
// The trailer's 2.4 s: from 0.0, three serves.
const arg = (flag, value) => { const i = process.argv.indexOf(flag); return i > 0 ? Number(process.argv[i + 1]) : value; };
SHOT.seed = arg('--seed', SHOT.seed);
SHOT.stage = arg('--stage', SHOT.stage);
const from = arg('--from', FROM), count = arg('--frames', FRAMES);
// The trailer's 2.4 s, from this clip second (see the log it prints).
const BEST = 0.0;

// The images an angry order shows inverted: the balloon, the toppings, the marks.
const INVERT = ['images/balloon', 'images/ingredient', 'images/customer'];

function invert(rgba) {
  const out = Buffer.from(rgba);
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] < 128) continue;
    const dark = out[i] * 0.299 + out[i + 1] * 0.587 + out[i + 2] * 0.114 < 128;
    out.fill(dark ? 255 : 0, i, i + 3);
  }
  return out;
}

// Every file of dir linked from out, but fonts with their table inside them
// written out as a .fnt and its table PNG; image tables also cut into cells
// under root/__cells/. Returns {path: cells} of the image tables.
function mirror(dir, out, root, sheets = {}) {
  mkdirSync(out, { recursive: true });
  for (const f of readdirSync(dir)) {
    const p = join(dir, f), q = join(out, f);
    if (statSync(p).isDirectory()) { mirror(p, q, root, sheets); continue; }
    const key = relative(SOURCE, p).replace(/\.png$/, '');
    const table = f.match(/^(.*)-table-(\d+)-(\d+)\.png$/);
    if (table) {
      const name = join(dirname(relative(SOURCE, p)), table[1]);
      const cw = Number(table[2]), ch = Number(table[3]);
      const { width, height, rgba } = decodePng(readFileSync(p));
      const cols = Math.floor(width / cw), rows = Math.floor(height / ch);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cell = Buffer.alloc(cw * ch * 4);
          for (let y = 0; y < ch; y++) {
            const from = ((r * ch + y) * width + c * cw) * 4;
            rgba.copy(cell, y * cw * 4, from, from + cw * 4);
          }
          const n = r * cols + c + 1;
          const cellPath = join(root, '__cells', name, `${n}.png`);
          mkdirSync(dirname(cellPath), { recursive: true });
          writeFileSync(cellPath, encodePng(cw, ch, cell));
          if (INVERT.includes(name)) {
            const invPath = join(root, '__inv', '__cells', name, `${n}.png`);
            mkdirSync(dirname(invPath), { recursive: true });
            writeFileSync(invPath, encodePng(cw, ch, invert(cell)));
          }
        }
      }
      sheets[name] = cols * rows;
      symlinkSync(p, q);
      continue;
    }
    if (f.endsWith('.png') && INVERT.includes(key)) {
      const { width, height, rgba } = decodePng(readFileSync(p));
      const invPath = join(root, '__inv', `${key}.png`);
      mkdirSync(dirname(invPath), { recursive: true });
      writeFileSync(invPath, encodePng(width, height, invert(rgba)));
    }
    const text = f.endsWith('.fnt') ? readFileSync(p, 'utf8') : '';
    const data = text.match(/^data=(.*)$/m);
    if (!data) { symlinkSync(p, q); continue; }
    const w = text.match(/^width=(\d+)$/m)[1], h = text.match(/^height=(\d+)$/m)[1];
    writeFileSync(join(out, `${basename(f, '.fnt')}-table-${w}-${h}.png`), Buffer.from(data[1].trim(), 'base64'));
    writeFileSync(q, text.split('\n').filter((l) => !/^(data|datalen|width|height)=/.test(l)).join('\n'));
  }
  return sheets;
}

async function record() {
  const dir = mkdtempSync(join(tmpdir(), 'pizzaspin-record-'));
  const source = join(dir, 'source'), pre = join(dir, 'pre.lua'), frames = join(dir, 'frames.bin');
  try {
    const sheets = mirror(SOURCE, source, source);
    mkdirSync(join(source, '__sdk', 'CoreLibs'), { recursive: true });
    for (const lib of ['timer', 'animator', 'easing']) {
      symlinkSync(join(SDK, `${lib}.lua`), join(source, '__sdk', 'CoreLibs', `${lib}.lua`));
    }
    const lua = (o) => `{${Object.entries(o).map(([k, v]) => `[${JSON.stringify(k)}] = ${JSON.stringify(v)}`).join(', ')}}`;
    writeFileSync(pre, `SHOT = ${lua({ ...SHOT, from })}\nSHEETS = ${lua(sheets)}\n${readFileSync(PRE, 'utf8')}`);
    const env = { ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --import=${join(TOOLBOX, 'fixed-clock.mjs')}` };
    const { stdout } = await run('pdpreview', ['render', source, '--pre', pre,
      '--frames', String(from + count - 1), '--from', String(from), '--record', frames, '--eval', 'shotLog()'],
    { env, maxBuffer: 1 << 26 });
    const bits = readFileSync(frames), size = W * H / 8, out = [];
    for (let i = 0; i < bits.length / size; i++) {
      const f = new Uint8Array(W * H), base = i * size;
      for (let p = 0; p < W * H; p++) f[p] = (bits[base + (p >> 3)] >> (7 - (p & 7))) & 1;
      out.push(f);
    }
    return { frames: out, log: stdout.split('\n').filter((l) => /^\d+ /.test(l)) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const { frames, log } = await record();
if (frames.length !== count) throw new Error(`recorded ${frames.length} frames, not ${count}`);
console.log(`recorded ${frames.length} frames; the cook's moves (clip seconds):`);
for (const line of log) {
  const [f, ...rest] = line.split(' ');
  const t = (Number(f) - from) / 30;
  if (t >= -0.5 && t < count / 30) console.log(`  ${t.toFixed(2).padStart(6)}  ${rest.join(' ')}`);
}
console.log(`the trailer's 2.4 s: ${BEST} .. ${(BEST + 2.4).toFixed(1)}`);

if (process.argv.includes('--log')) process.exit(0);
// --stills DIR: every 15th frame as a PNG, 2x, to look at; no video.
const stills = process.argv.indexOf('--stills');
if (stills > 0) {
  const { encodePng: rgbPng } = await import(join(TOOLBOX, 'png.mjs'));
  const dir = process.argv[stills + 1];
  mkdirSync(dir, { recursive: true });
  frames.forEach((f, i) => {
    if (i % 15) return;
    const rgb = toRgb(f), big = new Uint8Array(W * H * 12);
    for (let y = 0; y < H * 2; y++) for (let x = 0; x < W * 2; x++) big.set(rgb.subarray(((y >> 1) * W + (x >> 1)) * 3, ((y >> 1) * W + (x >> 1)) * 3 + 3), (y * W * 2 + x) * 3);
    writeFileSync(join(dir, `f${String(i).padStart(3, '0')}.png`), rgbPng(W * 2, H * 2, big));
  });
  process.exit(0);
}
const scratch = mkdtempSync(join(tmpdir(), 'pizzaspin-encode-'));
try {
  const silence = join(scratch, 'silence.wav');
  await run('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
    '-t', String(count / 30), silence]);
  const out = join(OUT, 'pizzaspin.mp4');
  await encode({ frames: frames.map(toRgb), audio: silence, out });
  await run('ffmpeg', ['-v', 'error', '-y', '-i', out, '-vf', 'scale=1920:1080:flags=area,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-c:a', 'copy', '-movflags', '+faststart',
    join(OUT, 'pizzaspin-preview.mp4')]);
  console.log(`${out}\n${join(OUT, 'pizzaspin-preview.mp4')}`);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
