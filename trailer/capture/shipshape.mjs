// Films Ship Shape (~/htdocs/ship-shape) for the trailer: the game's own Lua
// (its GameplayScene, belts, rules and scoring) run headless by pdpreview,
// with shipshape-pre.lua standing in for Noble Engine and the save services,
// starting a classic shift two orders in and playing it: a player that reads
// each order, cranks to the nearest card that follows its rules and ships it.
// Framed in the Playdate's edge as the other Playdate games are
// (toolbox/trailer/frame.mjs).
//
//   node trailer/capture/shipshape.mjs
//
// Out: out/captures/shipshape.mp4 (3840 x 2160, 30 fps, H.264, a silent
// track) and out/captures/shipshape-preview.mp4 (1080p). It prints every
// order in clip seconds. The run is the same every time: math.random is
// seeded (SHOT.seed) and the clock is fixed (fixed-clock.mjs).
//
// pdpreview reads every .fnt in the Source folder and needs each one's table
// PNG beside it; Ship Shape's title font carries its table inside the .fnt
// (data=). So the game is run from a mirror in /tmp: links to every file of
// the game, but that font split into a .fnt and its table PNG. Nothing in the
// game's repo is touched.
//
// The pass, in clip seconds (the script prints each order's frames):
//   0.0  the belt spinning to a white square (SHAPE + COLOR lit: ship the
//        card on the TV), shipped at 0.37, +17
//   then nine more orders, one every 0.7 to 1 s, each a turn of 0 to 4
//        cards, the static on the TV and the rule plates bouncing between;
//        gray cards from 1.9 s; the score 39 -> 299, no strikes
// The trailer's 3.2 s: see BEST below.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOME = homedir();
const TOOLBOX = join(HOME, 'htdocs/toolbox/trailer');
const { toRgb, W, H } = await import(join(TOOLBOX, 'record.mjs'));
const { encode } = await import(join(TOOLBOX, 'frame.mjs'));

const run = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const SOURCE = join(HOME, 'htdocs/ship-shape/source');
const PRE = join(here, 'shipshape-pre.lua');
// The device's system font, for the ship button's ➡️ (see shipshape-pre.lua).
const SYSTEM_FONT = join(HOME, 'Developer/PlaydateSDK/Resources/Fonts/Asheville/Asheville Sans 14 Light/Asheville-Sans-14-Light');
const OUT = join(here, '..', 'out', 'captures');

// The shift: seed 31, two orders already shipped (found by trying seeds 1-40
// at 2, 4, 6 and 8 shipped: this one ships SHAPE + COLOR and COLOR orders
// back to back, each a turn of one to four cards).
const SHOT = { seed: 31, correct: 2 };
// The clip is pdpreview's frames FROM .. FROM + FRAMES - 1: from mid-turn on
// the second order, so the belt is moving in the first frame.
const FROM = 32, FRAMES = 225;
// The trailer's 3.2 s, from this clip second: mid-turn onto a white circle,
// then four shipments (SHAPE + COLOR three times, a white circle, a gray
// square and a gray circle; then COLOR, a black circle for a black
// triangle), the score 75 -> 171.
const BEST = 1.6;

// Every file of dir linked from out, but fonts whose table is inside them
// (data=...) written out as a .fnt and its NAME-table-W-H.png.
function hasInlineFont(dir) {
  return readdirSync(dir).some((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return hasInlineFont(p);
    return f.endsWith('.fnt') && /^data=/m.test(readFileSync(p, 'utf8'));
  });
}
function mirror(dir, out) {
  mkdirSync(out, { recursive: true });
  for (const f of readdirSync(dir)) {
    const p = join(dir, f), q = join(out, f);
    if (statSync(p).isDirectory()) {
      if (hasInlineFont(p)) mirror(p, q); else symlinkSync(p, q);
      continue;
    }
    const text = f.endsWith('.fnt') ? readFileSync(p, 'utf8') : '';
    const data = text.match(/^data=(.*)$/m);
    if (!data) { symlinkSync(p, q); continue; }
    const w = text.match(/^width=(\d+)$/m)[1], h = text.match(/^height=(\d+)$/m)[1];
    writeFileSync(join(out, `${basename(f, '.fnt')}-table-${w}-${h}.png`), Buffer.from(data[1].trim(), 'base64'));
    writeFileSync(q, text.split('\n').filter((l) => !/^(data|datalen|width|height)=/.test(l)).join('\n'));
  }
}

async function record() {
  const dir = mkdtempSync(join(tmpdir(), 'shipshape-record-'));
  const source = join(dir, 'source'), pre = join(dir, 'pre.lua'), frames = join(dir, 'frames.bin');
  try {
    mirror(SOURCE, source);
    writeFileSync(pre, `SHOT = {seed = ${SHOT.seed}, correct = ${SHOT.correct}}\n${readFileSync(PRE, 'utf8')}`);
    const env = { ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --import=${join(TOOLBOX, 'fixed-clock.mjs')}` };
    const { stdout } = await run('pdpreview', ['render', source, '--pre', pre,
      '--font', `/System/Fonts/Asheville-Sans-14-Light.pft=${SYSTEM_FONT}`,
      '--frames', String(FROM + FRAMES - 1), '--from', String(FROM), '--record', frames, '--eval', 'shotLog()'],
    { env, maxBuffer: 1 << 26 });
    const bits = readFileSync(frames), size = W * H / 8, out = [];
    for (let i = 0; i < bits.length / size; i++) {
      const f = new Uint8Array(W * H), base = i * size;
      for (let p = 0; p < W * H; p++) f[p] = (bits[base + (p >> 3)] >> (7 - (p & 7))) & 1;
      out.push(f);
    }
    return { frames: out, log: stdout.split('\n').filter((l) => /^\d+ \d+ /.test(l)) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const { frames, log } = await record();
if (frames.length !== FRAMES) throw new Error(`recorded ${frames.length} frames, not ${FRAMES}`);
console.log(`recorded ${frames.length} frames; the orders (clip seconds; rule: shape test, color test, y same, n not, i ignored):`);
const at = (f) => ((Number(f) - FROM) / 30).toFixed(2);
for (const line of log) {
  const [n, start, rule, target, deck, cards, ship, score] = line.split(' ');
  if (ship === 'ship=nil' || Number(ship.slice(5)) < FROM) continue;
  console.log(`  order ${n}: on ${at(start)}  ${rule} ${target} ${deck} ${cards}  shipped ${at(ship.slice(5))}  ${score}`);
}
console.log(`the trailer's 3.2 s: ${BEST} .. ${BEST + 3.2}`);

const scratch = mkdtempSync(join(tmpdir(), 'shipshape-encode-'));
try {
  const silence = join(scratch, 'silence.wav');
  await run('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
    '-t', String(FRAMES / 30), silence]);
  const out = join(OUT, 'shipshape.mp4');
  await encode({ frames: frames.map(toRgb), audio: silence, out });
  await run('ffmpeg', ['-v', 'error', '-y', '-i', out, '-vf', 'scale=1920:1080:flags=area,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-c:a', 'copy', '-movflags', '+faststart',
    join(OUT, 'shipshape-preview.mp4')]);
  console.log(`${out}\n${join(OUT, 'shipshape-preview.mp4')}`);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
