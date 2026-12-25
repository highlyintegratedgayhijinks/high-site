// Films Lil' Junker (~/htdocs/lil-junker) for the trailer. The game is C,
// which pdpreview cannot run, so its own src/sim and src/render are built
// for the Mac with liljunker.c, as the game's tools/screens.c builds them
// for its store shots: the same session, world and screen_draw the
// Playdate runs, flown by a pilot through the game's own Input (d-pad,
// crank angle, Ⓐ). Framed in the Playdate's edge as the other Playdate
// games are (toolbox/trailer/frame.mjs).
//
//   node trailer/capture/liljunker.mjs            build, record, encode
//   node trailer/capture/liljunker.mjs --stills   a PNG every half second
//                                                 in /tmp/high-trailer
//                                                 (STEP=n: every n frames)
//   node trailer/capture/liljunker.mjs --search   score seeds 1-60 at a few
//                                                 depths (how SHOT was found)
//
// The binary is built in a scratch folder in /tmp; nothing of the game's
// repo is written. Out: out/captures/liljunker.mp4 (3840 x 2160, 30 fps,
// H.264, a silent track) and out/captures/liljunker-preview.mp4 (1080p).
// The same every run: the seed fixes the field, and the pilot is
// deterministic.
//
// The pass, in clip seconds (the script prints it), 507 m to 526 m in
// Junkin', the first band, a pirate at a time, the hold 21 -> 30 of 40:
//   0.0  the laser on a rock from the first frame; it breaks at 0.43
//   0.77 Ⓐ: GUN; the crank swings the turret onto a pirate closing in,
//        shots land, and at 1.93 it bursts into sparks and spilled ore
//   1.97 Ⓐ: LASER, onto the next rock; one breaks at 3.13
//   4.17 Ⓐ: GUN on the next pirate, killed at 5.67; 5.70 LASER again,
//        a long cut on a big rock, broken at 7.47
//   never hurt (the pilot sidesteps the pirates' shots)
// The trailer's 2.4 s: from 0.0 (BEST), all of it: mine, switch, kill,
// back to mining.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOME = homedir();
const TOOLBOX = join(HOME, 'htdocs/toolbox/trailer');
const { toRgb, W, H } = await import(join(TOOLBOX, 'record.mjs'));
const { encode } = await import(join(TOOLBOX, 'frame.mjs'));
const { encodePng } = await import(join(TOOLBOX, 'png.mjs'));

const run = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const GAME = join(HOME, 'htdocs/lil-junker/src');
const OUT = join(here, '..', 'out', 'captures');

// The run: seed, depth (metres) at its start, frames flown before the
// first recorded one, frames recorded. Found by --search (its best at the
// time; SEED, DEPTH and PRE in the environment try another).
const SHOT = { seed: Number(process.env.SEED || 8), depth: Number(process.env.DEPTH || 450), pre: Number(process.env.PRE || 675), frames: 225 };
const BEST = 0.0;

const scratch = mkdtempSync(join(tmpdir(), 'liljunker-'));
try {
  const bin = join(scratch, 'liljunker');
  const srcs = ['render', 'sim'].flatMap((d) => readdirSync(join(GAME, d)).filter((f) => f.endsWith('.c')).map((f) => join(GAME, d, f)));
  await run('cc', ['-std=c11', '-O2', '-Wall', '-Wextra', `-I${GAME}`, join(here, 'liljunker.c'), ...srcs, '-lm', '-o', bin]);

  if (process.argv.includes('--search')) {
    const { stdout } = await run(bin, ['search', '1', '60', '250', '450', '650', '850'], { maxBuffer: 1 << 26 });
    console.log(stdout.trim().split('\n').sort((a, b) => parseFloat(b) - parseFloat(a)).slice(0, 20).join('\n'));
    process.exit(0);
  }

  const file = join(scratch, 'frames.bin');
  const { stdout } = await run(bin, ['record', String(SHOT.seed), String(SHOT.depth), String(SHOT.pre), String(SHOT.frames), file],
    { maxBuffer: 1 << 26 });
  const bits = readFileSync(file), size = W * H / 8, frames = [];
  for (let i = 0; i < bits.length / size; i++) {
    const f = new Uint8Array(W * H), base = i * size;
    for (let p = 0; p < W * H; p++) f[p] = (bits[base + (p >> 3)] >> (7 - (p & 7))) & 1;
    frames.push(f);
  }
  if (frames.length !== SHOT.frames) throw new Error(`recorded ${frames.length} frames, not ${SHOT.frames}`);

  // What happened, in clip seconds.
  const log = stdout.trim().split('\n').map((l) => Object.fromEntries(l.split(' ').slice(1).map((kv) => kv.split('='))));
  const s = (i) => (i / 30).toFixed(2);
  const when = (key) => log.flatMap((t, i) => (t[key] !== '0' ? [s(i)] : []));
  const beamOn = log.filter((t) => t.beam === '1').length;
  console.log(`recorded ${frames.length} frames (seed ${SHOT.seed}, from ${log[0].depth} m to ${log.at(-1).depth} m)`);
  console.log(`  beam on rock ${beamOn} frames; hold ${log[0].hold} -> ${log.at(-1).hold}; hull ${log.at(-1).hull}, shield ${log.at(-1).shield}`);
  console.log(`  rocks broken: ${when('broken').join(' ')}`);
  console.log(`  Ⓐ (LASER <-> GUN): ${log.flatMap((t, i) => (t.switch === '1' ? [`${s(i)} ${t.mode}`] : [])).join(', ')}`);
  console.log(`  pirates killed: ${when('killed').join(' ')}; shots landed: ${when('hit').length}; hurt: ${when('hurt').join(' ') || 'never'}`);
  console.log(`the trailer's 2.4 s: from ${BEST}`);

  if (process.argv.includes('--stills')) {
    mkdirSync('/tmp/high-trailer', { recursive: true });
    for (let i = 0; i < frames.length; i += Number(process.env.STEP || 15))
      writeFileSync(`/tmp/high-trailer/lj-${String(i).padStart(3, '0')}.png`, encodePng(W, H, toRgb(frames[i])));
    process.exit(0);
  }

  const silence = join(scratch, 'silence.wav');
  await run('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
    '-t', String(SHOT.frames / 30), silence]);
  const out = join(OUT, 'liljunker.mp4');
  await encode({ frames: frames.map(toRgb), audio: silence, out });
  await run('ffmpeg', ['-v', 'error', '-y', '-i', out, '-vf', 'scale=1920:1080:flags=area,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-c:a', 'copy', '-movflags', '+faststart',
    join(OUT, 'liljunker-preview.mp4')]);
  console.log(`${out}\n${join(OUT, 'liljunker-preview.mp4')}`);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
