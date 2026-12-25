// Films Hidden Maze (~/htdocs/hidden-maze) for the trailer: the game's own
// Lua (its maze generator, physics and drawing) run headless by pdpreview,
// a Random game on a pinned seed and scene (hiddenmaze-pre.lua), played to
// the slot by a crank the planner worked out with the game's own physics,
// and framed in the Playdate's edge as the other Playdate games are
// (toolbox/trailer/frame.mjs).
//
//   node trailer/capture/hiddenmaze.mjs            plan, record, encode
//   node trailer/capture/hiddenmaze.mjs --stills   plan, then a PNG every
//                                                  half second in /tmp/high-trailer
//
// Two passes of pdpreview. The first plans: planMaze() searches the crank's
// speed, a frame at a time, through HiddenMaze.step (the hook main.lua keeps
// for its tests) until the marble rolls out of the slot. The second plays
// it: Ⓐ on the title's Random at frame 1, then every frame's crank change as
// pdpreview's --keys, read by the game's own playdate.getCrankChange(). The
// marble is never drawn in play (that is the game): what shows is the box
// turning and the walls it knocks, until it is out and the maze is revealed.
//
// Out: out/captures/hiddenmaze.mp4 (3840 x 2160, 30 fps, H.264, a silent
// track) and out/captures/hiddenmaze-preview.mp4 (1080p). The same every
// run: the seed, the scene and the clock are fixed.
//
// The pass, in clip seconds (the script prints the crank's turns):
//   0.0  the box level, the slot's arrow blinking (it does for the game's
//        first 3 s); the crank turns it +96° at once, the marble's first
//        knocks lighting walls
//   0.9  a long slow turn, then +108° (2.6) and +60° (3.7), walls flashing
//        and fading all the way
//   5.2  -160° back the other way, and at 5.83 the marble is out of the
//        slot: the box stops, the whole maze is shown, "Out in 0:05"
//   to 7.37  the reveal held
// The trailer's 2.4 s: from 0.0 (BEST), the box turning, the arrow showing
// the way out, walls lighting up. For the escape instead: from 3.9.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOME = homedir();
const TOOLBOX = join(HOME, 'htdocs/toolbox/trailer');
const { record, toRgb, W, H } = await import(join(TOOLBOX, 'record.mjs'));
const { encode } = await import(join(TOOLBOX, 'frame.mjs'));
const { encodePng } = await import(join(TOOLBOX, 'png.mjs'));

const run = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const SOURCE = join(HOME, 'htdocs/hidden-maze/source');
const PRE = readFileSync(join(here, 'hiddenmaze-pre.lua'), 'utf8');
const OUT = join(here, '..', 'out', 'captures');
const CLOCK = join(TOOLBOX, 'fixed-clock.mjs');

// Seed 128 (the clock at 128 s): of seeds 1-400 its maze is among the
// shortest from the start to the slot (34 cells), and the planner gets out
// in 178 frames, under 6 s. Scene 2, Space: of the five, the one the light
// box stands out of best.
const SHOT = { seed: 128, scene: Number(process.env.SCENE || 2) };
const BEST = 0.0;
// After the marble is out: the reveal held this long, in frames.
const HOLD = 45;
// The clip starts at game frame FROM: frame 1 is the title's Ⓐ (the game
// is up in it already, the box still), and the crank first turns at 5.
const FROM = 4;

const pre = `SHOT = {seed = ${SHOT.seed}, scene = ${SHOT.scene}}\n${PRE}`;

async function plan() {
  const dir = mkdtempSync(join(tmpdir(), 'hiddenmaze-plan-'));
  try {
    const file = join(dir, 'pre.lua');
    writeFileSync(file, pre);
    const env = { ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --import=${CLOCK}` };
    const { stdout } = await run('pdpreview', ['render', SOURCE, '--pre', file, '--frames', '1', '--eval', 'planMaze()'],
      { env, maxBuffer: 1 << 26 });
    const m = stdout.match(/frames=(\d+) length=(\d+) turns=([-\d ]+)/);
    if (!m) throw new Error(`no plan: ${stdout}`);
    return m[3].trim().split(' ').map(Number);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const turns = await plan();
// Turn i (0-based) is game frame i + 2: frame 1 starts the game.
const keys = ['1:a', ...turns.flatMap((t, i) => (t ? [`${i + 2}:crank${t > 0 ? '+' : ''}${t}`] : []))];
const outFrame = turns.length + 1;          // the frame the marble leaves the box
const count = outFrame - FROM + 1 + HOLD;
console.log(`plan: ${turns.length} frames of crank, out at game frame ${outFrame}`);

const { frames, value } = await record({ source: SOURCE, pre, keys: keys.join(','), from: FROM, count, check: 'shotState()' });
console.log(`recorded ${frames.length} frames; after them: ${value}`);
if (frames.length !== count) throw new Error(`recorded ${frames.length} frames, not ${count}`);
if (!/screen=won/.test(value)) throw new Error('the marble never got out');

// Where the crank turns, in clip seconds, and when it is out.
const at = (gameFrame) => ((gameFrame - FROM) / 30).toFixed(2);
let runStart = null;
const runs = [];
turns.forEach((t, i) => {
  const moving = t !== 0;
  if (moving && runStart === null) runStart = i;
  if ((!moving || i === turns.length - 1) && runStart !== null) {
    const seg = turns.slice(runStart, moving ? i + 1 : i), sum = seg.reduce((a, b) => a + b, 0);
    runs.push(`${at(runStart + 2)}-${at((moving ? i : i - 1) + 2)} ${sum > 0 ? '+' : ''}${sum}°`);
    runStart = null;
  }
});
console.log(`crank turns (clip s): ${runs.join(', ')}`);
console.log(`out of the slot at clip ${at(outFrame)} s; clip ${(count / 30).toFixed(2)} s; the trailer's 2.4 s from ${BEST}`);

if (process.argv.includes('--stills')) {
  mkdirSync('/tmp/high-trailer', { recursive: true });
  for (let i = 0; i < frames.length; i += 15) {
    writeFileSync(`/tmp/high-trailer/hm-${SHOT.scene}-${String(i).padStart(3, '0')}.png`, encodePng(W, H, toRgb(frames[i])));
  }
  process.exit(0);
}

const scratch = mkdtempSync(join(tmpdir(), 'hiddenmaze-encode-'));
try {
  const silence = join(scratch, 'silence.wav');
  await run('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
    '-t', String(count / 30), silence]);
  const out = join(OUT, 'hiddenmaze.mp4');
  await encode({ frames: frames.map(toRgb), audio: silence, out });
  await run('ffmpeg', ['-v', 'error', '-y', '-i', out, '-vf', 'scale=1920:1080:flags=area,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-c:a', 'copy', '-movflags', '+faststart',
    join(OUT, 'hiddenmaze-preview.mp4')]);
  console.log(`${out}\n${join(OUT, 'hiddenmaze-preview.mp4')}`);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
