// Prepares what the stage composites: every frame of every footage window
// (cropped, at the master's size), the small looping footage of the end's
// grid, the ident's frames, and the soundtrack.
//
//   node trailer/prep.mjs [--scale 2] [--only clips|grid|ident|audio] [--ids a,b]
//
// --scale 2 is the 4K master (3840 x 2160), 1 a 1080p draft.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FPS, W, H, SHOTS, CLIPS, IDENT, MUSIC, BEAT, MUSIC_FIRST_DOWNBEAT, T0, END, END_IDENT, at, OUTDIR } from './edit.mjs';
import { TILE } from './grid.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
const S = +arg('--scale', 2);
const only = arg('--only', null);
const ids = arg('--ids', null)?.split(',');
const want = (id) => !ids || ids.includes(id);
const ff = (...a) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...a], { stdio: 'inherit' });
const OUT = join(here, OUTDIR, `prep-${S}x`);   // CUT=v2: out/v2/prep-<S>x

if (!only || only === 'clips') {
  for (const [beat, beats, kind, id] of SHOTS) {
    if (kind !== 'clip' || !want(id)) continue;
    const c = CLIPS[id];
    if (!existsSync(c.file)) { console.warn('MISSING footage', id, c.file); continue; }
    // the shot's length, plus a little either side for the cut to breathe
    const dur = beats * BEAT + 0.4;
    const dir = join(OUT, 'clips', id);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    const crop = c.crop ? `crop=${c.crop[2]}:${c.crop[3]}:${c.crop[0]}:${c.crop[1]},` : '';
    ff('-ss', String(c.in), '-t', String(dur), '-i', c.file,
      '-vf', `fps=${FPS},${crop}scale=${W * S}:${H * S}:flags=lanczos:force_original_aspect_ratio=increase,crop=${W * S}:${H * S},setsar=1`,
      '-q:v', '2', join(dir, '%04d.jpg'));
    console.log('clip', id, c.in, '+', dur.toFixed(2));
  }
}

if (!only || only === 'grid') {
  // the end's tiles: each project's footage, small, from its in-point, as
  // long as the end lasts (the stage loops what there is)
  const endBeat = SHOTS.find((s) => s[2] === 'end')[0];
  const dur = END - at(endBeat) + 0.2;
  for (const [id, c] of Object.entries(CLIPS)) {
    if (!want(id)) continue;
    if (!existsSync(c.file)) { console.warn('MISSING footage', id); continue; }
    const dir = join(OUT, 'grid', id);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    const crop = c.crop ? `crop=${c.crop[2]}:${c.crop[3]}:${c.crop[0]}:${c.crop[1]},` : '';
    const [tw, th] = [TILE.w * S, TILE.h * S];
    ff('-ss', String(c.in), '-t', String(dur), '-i', c.file,
      '-vf', `fps=${FPS},${crop}scale=${tw}:${th}:flags=lanczos:force_original_aspect_ratio=increase,crop=${tw}:${th},setsar=1`,
      '-q:v', '3', join(dir, '%04d.jpg'));
    console.log('grid', id);
  }
}

if (!only || only === 'ident') {
  const dir = join(OUT, 'ident');
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  ff('-i', IDENT.file, '-vf', `fps=${FPS},scale=${W * S}:${H * S}:flags=lanczos`, '-q:v', '2', join(dir, '%04d.jpg'));
  console.log('ident');
}

if (!only || only === 'audio') {
  // The ident's sting at 0, and again for the end's ident, its strike on the
  // track's last downbeat. The music placed so its first downbeat is T0,
  // played to bar spliceFromBar, then from bar spliceToBar to its end.
  const bar = 4 * BEAT;
  const a = MUSIC_FIRST_DOWNBEAT;
  const splice = MUSIC.spliceFromBar != null;
  const cutA = splice ? a + MUSIC.spliceFromBar * bar : null;   // in the file
  const cutB = splice ? a + MUSIC.spliceToBar * bar : null;
  const start = T0 - a;                            // the file's 0 in the trailer
  const music = join(here, MUSIC.file);
  if (!existsSync(music)) throw new Error('missing ' + music);
  mkdirSync(join(here, OUTDIR), { recursive: true });
  // a 20 ms crossfade at the splice hides the seam's click and nothing else;
  // the whole mix is set to YouTube's -14 LUFS (the track alone is -9)
  const d2 = Math.round(END_IDENT * 1000);
  const strike = END_IDENT + 1.245;               // the end sting's strike (its LAND)
  const STING = 2.5;                               // +8 dB
  const ms = Math.round(start * 1000);
  const track = splice
    ? `[0:a]atrim=0:${cutA + 0.02},asetpts=PTS-STARTPTS[m1];` +
      `[1:a]atrim=${cutB}:,asetpts=PTS-STARTPTS[m2];` +
      `[m1][m2]acrossfade=d=0.02:c1=tri:c2=tri,`
    : `[0:a]anull,`;
  ff('-i', music, '-i', music, '-i', IDENT.sting, '-i', IDENT.sting,
    '-filter_complex',
    // the chime: the sting 8 dB up (alone at the start, it was quieter than
    // the music after it; at the end the last chord buried it), and the
    // music 4 dB down under the end's strike, back over a second
    track + `aresample=48000,adelay=${ms}|${ms},volume=0.9,` +
    `volume=eval=frame:volume='1-0.37*clip((t-${(strike - 0.06).toFixed(3)})/0.06\\,0\\,1)*clip((${(strike + 1.4).toFixed(3)}-t)/0.9\\,0\\,1)'[mus];` +
    `[2:a]aresample=48000,volume=${STING}[st];` +
    `[3:a]aresample=48000,volume=${STING},adelay=${d2}|${d2}[st2];` +
    `[st][st2][mus]amix=inputs=3:normalize=0:duration=longest,apad=whole_dur=${END + 0.5},volume=-4.3dB,alimiter=limit=0.89:level=false:latency=1,atrim=0:${END},afade=t=out:st=${END - 0.4}:d=0.4[o]`,
    '-map', '[o]', '-ac', '2', '-ar', '48000', join(here, OUTDIR, 'audio.wav'));
  console.log('audio:', splice ? `music ${cutA.toFixed(3)} -> ${cutB.toFixed(3)}` : 'the whole track', 'starts at', start.toFixed(3), 'ends', END.toFixed(2), 'in', OUTDIR);
}
