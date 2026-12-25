// Films Tiny Atlas (~/htdocs/tinyatlas) for the trailer: the game's own Lua (Explore: the map at
// zoom level 3, the sidebar with each country's flag and facts, the hit map that picks the country
// under the crosshair, the city names) run headless by pdpreview, with tinyatlas-pre.lua standing in
// for what the shim lacks. A player pans the map with the d-pad from Ireland across Britain, France,
// Switzerland, Italy and Greece to Turkey, where Ⓑ turns through its facts pages. Framed in the
// Playdate's edge as the other Playdate games are (toolbox/trailer/frame.mjs).
//
//   node trailer/capture/tinyatlas.mjs [--stills DIR] [--from F] [--frames N] [--no-video]
//                                      [--mode find [--seed N] [--done N]]
//
// Out: out/captures/tinyatlas.mp4 (3840 x 2160, 30 fps, H.264, a silent track) and
// out/captures/tinyatlas-preview.mp4 (1080p). It prints when each stop is reached, in clip seconds.
// The run is the same every time: the clock is fixed (fixed-clock.mjs) and math.random seeded.
//
// The pass, in clip seconds (the sidebar changes as the crosshair crosses each border):
//   0.0  over the sea onto Ireland, lit, its flag up; east at speed
//   0.6  the United Kingdom (the Union Jack), 1.3 France, 1.8 Switzerland (its cross), a rest
//   2.4  south to Italy (2.9), a rest; past Rome, across the Adriatic to Greece (4.4), a rest
//   6.0  Turkey (the crescent); Ⓑ every 0.3 s: time and calls, plugs and rule, GDP and life
//        expectancy, and back to the flag
// The trailer's 2.4 s: from 0.0 (Ireland, the UK, France, Switzerland).
//
// Two things the pre can't do alone, done here:
//  * The game reads data/hitmap.bin and data/outlines.bin with playdate.file, which pdpreview has
//    not got: they go into the pre as Lua strings (SHOT_FILES).
//  * The crosshair is drawn in XOR, and pdpreview can't read a pixel back: the pre logs the XOR lines
//    on screen at each frame, and they are inverted here, in the recorded frames, a pixel wide as
//    on the device.
//
// The pass, in clip seconds: see the printed list. The trailer's 2.4 s: see BEST below.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const HOME = homedir();
const TOOLBOX = join(HOME, 'htdocs/toolbox/trailer');
const { toRgb, W, H } = await import(join(TOOLBOX, 'record.mjs'));
const { encode } = await import(join(TOOLBOX, 'frame.mjs'));
const { encodePng } = await import(join(TOOLBOX, 'png.mjs'));

const run = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const SOURCE = join(HOME, 'htdocs/tinyatlas/source');
const PRE = join(here, 'tinyatlas-pre.lua');
const OUT = join(here, '..', 'out', 'captures');
const FILES = ['data/hitmap.bin', 'data/outlines.bin'];

const { values: opt } = parseArgs({ options: {
  stills: { type: 'string' }, mode: { type: 'string' }, seed: { type: 'string' }, done: { type: 'string' },
  from: { type: 'string' }, frames: { type: 'string' }, 'no-video': { type: 'boolean' },
} });

// The pass: Explore at zoom level 3 (4096 px round the world), from the Bay of Biscay, east and
// south across Europe with a short rest on each country named, so its flag and facts can be read.
// --mode find films a Find it round instead: seed 166 asks Haiti, then Niger, Botswana, Guyana,
// Algeria, Spain, South Sudan, Mexico, Angola and Kenya (found by trying seeds 1-400 for the longest
// run of countries big enough to find at the world zoom); Haiti, too small for it, is already found.
const ROUTE = [['GBR', 0], ['FRA', 0], ['CHE', 10], ['ITA', 6], ['GRC', 8], { 1: 'TUR', 2: 40, pages: 9 }, ['GEO', 0]];
const lua = (v) => Array.isArray(v) ? `{${v.map(lua).join(', ')}}`
  : typeof v === 'object' ? `{${Object.entries(v).map(([k, x]) => `${/^\d+$/.test(k) ? `[${k}]` : k} = ${lua(x)}`).join(', ')}}` : JSON.stringify(v);
const SHOT = opt.mode === 'find'
  ? { mode: 'find', seed: Number(opt.seed ?? 166), done: Number(opt.done ?? 1) }
  : { mode: 'explore', seed: 1, level: 3, start: [1870, 636, 'IRL'], route: ROUTE };
// The clip is pdpreview's frames FROM .. FROM + FRAMES - 1.
const FROM = Number(opt.from ?? 13), FRAMES = Number(opt.frames ?? 225);
// The trailer's 2.4 s, from this clip second.
const BEST = 0;

// A file's bytes as a Lua string literal.
function luaString(buf) {
  let s = '"';
  for (const b of buf) s += b >= 32 && b < 127 && b !== 34 && b !== 92 ? String.fromCharCode(b) : `\\${String(b).padStart(3, '0')}`;
  return `${s}"`;
}

// Inverts the XOR lines (x1, y1, x2, y2, ...; level or plumb, ends included) in a frame.
function xor(frame, pts) {
  for (let i = 0; i + 3 < pts.length; i += 4) {
    const [x1, y1, x2, y2] = pts.slice(i, i + 4);
    const n = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
    for (let k = 0; k <= n; k++) {
      const x = Math.round(x1 + (n ? (x2 - x1) * k / n : 0)), y = Math.round(y1 + (n ? (y2 - y1) * k / n : 0));
      if (x >= 0 && y >= 0 && x < W && y < H) frame[y * W + x] ^= 1;
    }
  }
}

async function record() {
  const dir = mkdtempSync(join(tmpdir(), 'tinyatlas-record-'));
  const pre = join(dir, 'pre.lua'), frames = join(dir, 'frames.bin');
  try {
    const files = FILES.map((f) => `  [${JSON.stringify(f)}] = ${luaString(readFileSync(join(SOURCE, f)))}`);
    writeFileSync(pre, `SHOT = ${lua(SHOT)}\nSHOT_FILES = {\n${files.join(',\n')}\n}\n${readFileSync(PRE, 'utf8')}`);
    const env = { ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --import=${join(TOOLBOX, 'fixed-clock.mjs')}` };
    const { stdout } = await run('pdpreview', ['render', SOURCE, '--pre', pre,
      '--frames', String(FROM + FRAMES - 1), '--from', String(FROM), '--record', frames, '--eval', 'shotLog()'],
    { env, maxBuffer: 1 << 28 });
    const lines = stdout.split('\n');
    // the XOR lines on screen from each frame on
    const xors = lines.filter((l) => l.startsWith('X ')).map((l) => {
      const [, f, pts = ''] = l.split(' ');
      return { frame: Number(f), pts: pts ? pts.split(',').map(Number) : [] };
    });
    const bits = readFileSync(frames), size = W * H / 8, out = [];
    let x = 0, pts = [];
    for (let i = 0; i < bits.length / size; i++) {
      const f = new Uint8Array(W * H), base = i * size, n = FROM + i;
      for (let p = 0; p < W * H; p++) f[p] = (bits[base + (p >> 3)] >> (7 - (p & 7))) & 1;
      while (x < xors.length && xors[x].frame <= n) pts = xors[x++].pts;
      xor(f, pts);
      out.push(f);
    }
    return { frames: out, log: lines.filter((l) => l.startsWith('Q ')) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const { frames, log } = await record();
if (frames.length !== FRAMES) throw new Error(`recorded ${frames.length} frames, not ${FRAMES}`);
const at = (f) => ((Number(f) - FROM) / 30).toFixed(2);
console.log(`recorded ${frames.length} frames; the questions (clip seconds):`);
for (const line of log) {
  const [, n, start, code, found, right] = line.split(' ');
  console.log(`  ${n}: ${code} asked ${at(start)}, found ${found === 'nil' ? '-' : at(found)}${right === 'true' ? '' : ` (${right})`}`);
}
console.log(`the trailer's 2.4 s: ${BEST} .. ${BEST + 2.4}`);

if (opt.stills) {
  mkdirSync(opt.stills, { recursive: true });
  frames.forEach((f, i) => {
    if (i % 3 === 0) writeFileSync(join(opt.stills, `${String(i).padStart(4, '0')}.png`), encodePng(W, H, toRgb(f)));
  });
}

if (!opt['no-video']) {
  const scratch = mkdtempSync(join(tmpdir(), 'tinyatlas-encode-'));
  try {
    const silence = join(scratch, 'silence.wav');
    await run('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
      '-t', String(FRAMES / 30), silence]);
    const out = join(OUT, 'tinyatlas.mp4');
    await encode({ frames: frames.map(toRgb), audio: silence, out });
    await run('ffmpeg', ['-v', 'error', '-y', '-i', out, '-vf', 'scale=1920:1080:flags=area,format=yuv420p',
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-c:a', 'copy', '-movflags', '+faststart',
      join(OUT, 'tinyatlas-preview.mp4')]);
    console.log(`${out}\n${join(OUT, 'tinyatlas-preview.mp4')}`);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
