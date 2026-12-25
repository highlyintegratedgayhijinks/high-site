// Films TG4PD (~/htdocs/telegram-playdate) for the trailer: its own Lua UI,
// run headless by pdpreview, its C side (MTProto, the network) faked by
// tg4pd-pre.lua with a made-up account, framed in the Playdate's edge as
// Quattro and Lone Arrow are (toolbox/trailer/frame.mjs).
//
//   node trailer/capture/tg4pd.mjs
//
// Out: out/captures/tg4pd.mp4 (3840 x 2160, 30 fps, H.264, a silent track)
// and out/captures/tg4pd-preview.mp4 (1080p). The pass, in clip seconds:
//   0.0  the chat list (Ada's chat open beside it), the crank moving down it
//        and back to Lake Day Crew
//   1.0  Ⓐ opens it: "loading…", then the group's messages replace Ada's
//   1.4  the crank scrolls up through them, past a photo of the lake (to 3.0)
//   3.5  and back down to the input bar
//   4.5  Ⓐ: the reply panel; the crank picks "On my way"; Ⓐ sends it (5.7)
//   6.0  sent, read; "Ada is typing…" (6.4), and she answers (7.1)
// The trailer's 3.2 s: from 0.0 (list, open, scroll).
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOME = homedir();
const TOOLBOX = join(HOME, 'htdocs/toolbox/trailer');
const { toRgb, W, H } = await import(join(TOOLBOX, 'record.mjs'));
const { encode } = await import(join(TOOLBOX, 'frame.mjs'));

const run = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const SOURCE = join(HOME, 'htdocs/telegram-playdate/app/Source');
const PRE = join(here, 'tg4pd-pre.lua');
// The device's fallback font (for Ⓐ, say): the SDK's copy.
const ROOBERT = join(HOME, 'Developer/PlaydateSDK/Resources/Fonts/Roobert/Roobert-10-Bold');
const OUT = join(here, '..', 'out', 'captures');

// The clip starts at pdpreview's frame FROM (the list is up by then); every
// beat below is in clip frames, 30 a second.
const FROM = 10, FRAMES = 232;
// Before it: Ada's chat opened (frame 3) and left for the list (frame 7), so
// her messages fill the right pane from the first frame.
const beats = ['3:a-down', '4:a-up', '7:b'];
const at = (t, key) => beats.push(`${FROM + t}:${key}`);
const crank = (t, deg) => at(t, `crank${deg >= 0 ? '+' : ''}${deg}`);
const press = (t, key, hold = 2) => { at(t, `${key}-down`); at(t + hold, `${key}-up`); };

// The list: down three chats, back up one, open it.
crank(1, 30); crank(7, 30); crank(13, 30); crank(21, -30);
press(30, 'a');
// Up through the group's messages, a step every 6 frames.
for (let i = 0; i < 9; i++) crank(42 + i * 6, -30);
// Back down to the input bar, quicker.
for (let i = 0; i < 10; i++) crank(104 + i * 3, 30);
// The reply panel: "On my way" is five rows down.
press(134, 'a');
for (let i = 0; i < 5; i++) crank(142 + i * 5, 30);
press(170, 'a');

async function record() {
  const dir = mkdtempSync(join(tmpdir(), 'tg4pd-record-'));
  const frames = join(dir, 'frames.bin');
  try {
    const env = { ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --import=${join(TOOLBOX, 'fixed-clock.mjs')}` };
    await run('pdpreview', ['render', SOURCE, '--pre', PRE, '--font', `/System/Fonts/Roobert-10-Bold.pft=${ROOBERT}`,
      '--frames', String(FROM + FRAMES - 1), '--from', String(FROM), '--record', frames, '--keys', beats.join(',')],
    { env, maxBuffer: 1 << 26 });
    const bits = readFileSync(frames), size = W * H / 8, out = [];
    for (let i = 0; i < bits.length / size; i++) {
      const f = new Uint8Array(W * H), base = i * size;
      for (let p = 0; p < W * H; p++) f[p] = (bits[base + (p >> 3)] >> (7 - (p & 7))) & 1;
      out.push(f);
    }
    return out;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const frames = await record();
if (frames.length !== FRAMES) throw new Error(`recorded ${frames.length} frames, not ${FRAMES}`);
console.log(`recorded ${frames.length} frames`);

const scratch = mkdtempSync(join(tmpdir(), 'tg4pd-encode-'));
try {
  const silence = join(scratch, 'silence.wav');
  await run('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
    '-t', String(FRAMES / 30), silence]);
  const out = join(OUT, 'tg4pd.mp4');
  await encode({ frames: frames.map(toRgb), audio: silence, out });
  await run('ffmpeg', ['-v', 'error', '-y', '-i', out, '-vf', 'scale=1920:1080:flags=area,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-c:a', 'copy', '-movflags', '+faststart',
    join(OUT, 'tg4pd-preview.mp4')]);
  console.log(`${out}\n${join(OUT, 'tg4pd-preview.mp4')}`);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
