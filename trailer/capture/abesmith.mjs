// Abe Smith: gameplay, filmed from the game's own web build (0.10.2), replayed
// deterministically in headless Chromium and cropped 16:9 at native pixels.
//
// The replay is the one made for the vertical reel (Dec 2026): a fire mage
// (Oranfur Sorceror, Fireweaving 20, Arcing 10, Cinder Staff) set by editing
// the `heroes` save, then driven by the game's own bot ("Diver") through the
// forest. Math.random, crypto and Date.now come from one seed and rAF and
// performance.now run on a virtual clock, so the same inputs give the same
// pixels, at any device scale.
//
// Originals (read only, never written):
//   ~/Documents/PROJECTS/HIGHLY INTEGRATED GAY HIJINKS/ABE SMITH/GAME/abe-smith-0.10.2-macos.zip
//   ~/Documents/PROJECTS/HIGHLY INTEGRATED GAY HIJINKS/ABE SMITH/REEL/source/
//     README.md, tools/ (extract-tauri.cjs, seed.js, fakeclock.js, loadsave.js,
//     replay.cjs, drive.cjs), capture/ (save_fire.json, actions_main.jsonl)
// They are copied to /tmp/high-trailer/abe/, the app is unzipped there and
// its embedded web assets extracted (tools/extract-tauri.cjs) to web0102/,
// which is served with toolbox `serve` on PORT for the run, then stopped.
//
// The film: three shots of the forest run (frame N = N steps of 1/30 s after
// boot, as in the reel's replay.cjs), each a 960 x 540 CSS crop of the
// 1424 x 1500 game at device scale 4, so 3840 x 2160 straight from the
// game's renderer, no rescaling:
//   0.0–3.2 s  burst  3048–3143  a fire beam flickers, the fire bursts into a
//              wide cone at 0.9 s, trees burn around the mage, BURN -13 / -7
//              over the mage from 2.5 s. The trailer's 8-beat window: in 0.
//   3.2–4.8 s  rays   3457–3504  the mage at the top; a beam drops, the light
//              swings, then a starburst of rays.
//   4.8–7.1 s  blaze  2228–2330 at 1.5x, panning right: the forest fire
//              spreads along the tree line (the reel's last shot).
// Crops keep to the map (x >= 348, bottom <= 1445) and leave the bottom-left
// (the trailer's label) to dark ground where they can.
//
//   node trailer/capture/abesmith.mjs [--skip-capture]
// -> trailer/out/captures/abesmith.mp4 (3840 x 2160, 30 fps, crf 12) and
//    abesmith-preview.mp4 (1080p). Work files stay in /tmp/high-trailer/abe/.
import { chromium } from 'playwright';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', 'out', 'captures');
const ABE = join(homedir(), 'Documents/PROJECTS/HIGHLY INTEGRATED GAY HIJINKS/ABE SMITH');
const ZIP = join(ABE, 'GAME/abe-smith-0.10.2-macos.zip');
const REEL = join(ABE, 'REEL/source');
const WORK = '/tmp/high-trailer/abe';
const PORT = 5297;                 // free: `servers ports` lists no project on it
const SEED = 11, W = 1424, H = 1500, DSF = 4, CW = 960, CH = 540, FPS = 30;
const SKIP = process.argv.includes('--skip-capture');

const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
// cam(t): the crop's top-left in CSS px, t from 0 to 1 over the shot
const SHOTS = [
  { id: 'burst', from: 3048, to: 3143, speed: 1, cam: () => ({ x: 348, y: 905 }) },
  { id: 'rays', from: 3457, to: 3504, speed: 1, cam: () => ({ x: 348, y: 660 }) },
  { id: 'blaze', from: 2228, to: 2330, speed: 1.5, cam: t => ({ x: lerp(400, 464, ease(t)), y: 905 }) },
];

// --- the copies in /tmp
function prepare() {
  mkdirSync(join(WORK, 'orig'), { recursive: true });
  const zip = join(WORK, 'orig', 'abe-smith-0.10.2-macos.zip');
  if (!existsSync(zip)) cpSync(ZIP, zip);
  for (const d of ['tools', 'capture']) {
    mkdirSync(join(WORK, d), { recursive: true });
    for (const f of readdirSync(join(REEL, d))) {
      if (!existsSync(join(WORK, d, f))) cpSync(join(REEL, d, f), join(WORK, d, f));
    }
  }
  if (!existsSync(join(WORK, 'web0102', 'main.dart.js'))) {
    rmSync(join(WORK, 'app'), { recursive: true, force: true });
    mkdirSync(join(WORK, 'app'));
    execFileSync('unzip', ['-q', zip, '-d', join(WORK, 'app')]);
    execFileSync('node', [join(WORK, 'tools', 'extract-tauri.cjs'),
      join(WORK, 'app', 'abe-smith.app', 'Contents', 'MacOS', 'abe-smith'), join(WORK, 'web0102')], { stdio: 'ignore' });
  }
}

const portFree = p => new Promise(ok => { const s = createServer().once('error', () => ok(false)).once('listening', () => s.close(() => ok(true))).listen(p, '127.0.0.1'); });

async function serveBuild() {
  if (!(await portFree(PORT))) throw new Error(`port ${PORT} is busy; stop what is on it or change PORT`);
  const srv = spawn('serve', [join(WORK, 'web0102'), String(PORT)], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`http://localhost:${PORT}/`)).ok) return srv; } catch {}
    await new Promise(r => setTimeout(r, 200));
  }
  srv.kill(); throw new Error('the web build did not come up');
}

// which source frames to film, and each one's crop
function plan() {
  const seq = [], crop = new Map();
  for (const s of SHOTS) {
    for (let i = 0; ; i++) {
      const f = Math.round(s.from + i * s.speed);
      if (f > s.to) break;
      seq.push(f);
      const c = s.cam((f - s.from) / (s.to - s.from));
      const q = v => Math.round(v * DSF) / DSF;   // whole device pixels
      crop.set(f, { x: q(c.x), y: q(c.y), width: CW, height: CH });
    }
  }
  return { seq, crop };
}

async function capture(crop) {
  const frames = join(WORK, 'frames');
  rmSync(frames, { recursive: true, force: true });
  mkdirSync(frames, { recursive: true });
  const T = join(WORK, 'tools');
  const actions = readFileSync(join(WORK, 'capture', 'actions_main.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
  const last = Math.max(...crop.keys());
  const srv = await serveBuild();
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: DSF });
    await page.addInitScript({ path: join(T, 'seed.js') });
    await page.addInitScript({ path: join(T, 'fakeclock.js') });
    await page.addInitScript(`window.__SAVE = ${JSON.stringify(readFileSync(join(WORK, 'capture', 'save_fire.json'), 'utf8'))};`);
    await page.addInitScript({ path: join(T, 'loadsave.js') });
    page.on('pageerror', e => console.log('pageerror', String(e)));
    await page.goto(`http://localhost:${PORT}/?seed=${SEED}&manual`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    const step = () => page.evaluate(() => window.__step(1000 / 30));
    for (let i = 0; i < 30; i++) await step();
    let frame = 0, ai = 0;
    while (frame < last) {
      while (ai < actions.length && actions[ai].frame === frame) await page.keyboard.press(actions[ai++].key);
      await step(); frame++;
      if (crop.has(frame)) await page.screenshot({ path: join(frames, `f${String(frame).padStart(5, '0')}.png`), clip: crop.get(frame) });
      if (frame % 500 === 0) console.log('frame', frame);
    }
  } finally {
    await browser.close();
    srv.kill();
  }
}

function encode(seq) {
  const dir = join(WORK, 'seq');
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir);
  seq.forEach((f, i) => symlinkSync(join(WORK, 'frames', `f${String(f).padStart(5, '0')}.png`), join(dir, `${String(i + 1).padStart(4, '0')}.png`)));
  mkdirSync(OUT, { recursive: true });
  const enc = (out, vf, crf, preset) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', String(FPS), '-i', join(dir, '%04d.png'),
    '-vf', vf + ',format=yuv420p', '-an', '-c:v', 'libx264', '-preset', preset, '-crf', String(crf), '-movflags', '+faststart', out]);
  enc(join(OUT, 'abesmith.mp4'), `scale=${CW * DSF}:${CH * DSF}`, 12, 'slow');
  enc(join(OUT, 'abesmith-preview.mp4'), 'scale=1920:1080:flags=lanczos', 20, 'medium');
  console.log(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=width,height,nb_frames', '-of', 'compact', join(OUT, 'abesmith.mp4')]).toString().trim());
}

prepare();
const { seq, crop } = plan();
if (!SKIP) await capture(crop);
encode(seq);
