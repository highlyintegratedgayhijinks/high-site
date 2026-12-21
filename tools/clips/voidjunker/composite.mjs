/**
 * Puts the lab's motion onto the card's real still, so frame 0 IS the still.
 *
 *   node composite.mjs [framesDir=work/frames] [out=work/loop.mkv]
 *
 * The lab today paints the card a hair differently from the files on the site
 * (they were exported on 2026-10-19 from the lab before it was committed; PSNR
 * ~34 dB, mostly the glow round the hull). So rather than replace the still
 * with today's painting, each frame is
 *
 *   out(t) = lab(t) + w * (still - lab(0))       per channel, clamped
 *
 * with w = 1 where the pixel changed little since frame 0 (so it is the still
 * plus the lab's change: a glow breathing) and w = 0 where it changed a lot
 * (a spark or chip arriving or leaving: the lab's own pixel, so nothing that
 * flew off leaves a ghost of the still behind). At frame 0 nothing changed,
 * so out(0) is the still, bit for bit. The still is card-sky.webp with card-ship.webp over it,
 * exactly as the page layers them. Output: lossless FFV1 (rgb24) at 30 fps.
 */
import { spawn, execFileSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const dir = process.argv[2] ?? join(HERE, 'work/frames')
const out = process.argv[3] ?? join(HERE, 'work/loop.mkv')
const W = 2000, H = 568, N = W * H * 3
/** Change, in levels, below which the still is kept whole, and above which the lab's pixel is used. */
const LO = 8, HI = 32
const IMG = '/Users/manfroze/htdocs/high/public/img/voidjunker'

const raw = (args) => execFileSync('ffmpeg', ['-loglevel', 'error', ...args, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: N * 2 })
const still = raw(['-i', `${IMG}/card-sky.webp`, '-i', `${IMG}/card-ship.webp`, '-filter_complex', '[0][1]overlay=format=rgb'])
const files = readdirSync(dir).filter((f) => f.endsWith('.png')).sort()
const lab0 = raw(['-i', join(dir, files[0])])
if (still.length !== N || lab0.length !== N) throw new Error(`size: still ${still.length} lab0 ${lab0.length}`)

const enc = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-r', '30', '-i', '-',
  '-c:v', 'ffv1', '-pix_fmt', 'bgr0', out], { stdio: ['pipe', 'inherit', 'inherit'] })
const done = new Promise((res, rej) => enc.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg ${c}`)))))
const frame = Buffer.alloc(N)
const P = W * H
const d = new Uint8Array(P)
const dd = new Uint8Array(P)
for (const f of files) {
  const lab = raw(['-i', join(dir, f)])
  // How much this pixel changed from frame 0 (largest channel), dilated 3x3
  // so anti-aliased edges count with the object they belong to.
  for (let p = 0, i = 0; p < P; p++, i += 3) {
    d[p] = Math.max(Math.abs(lab[i] - lab0[i]), Math.abs(lab[i + 1] - lab0[i + 1]), Math.abs(lab[i + 2] - lab0[i + 2]))
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let m = 0
      for (let yy = Math.max(0, y - 1); yy <= Math.min(H - 1, y + 1); yy++) {
        for (let xx = Math.max(0, x - 1); xx <= Math.min(W - 1, x + 1); xx++) m = Math.max(m, d[yy * W + xx])
      }
      dd[y * W + x] = m
    }
  }
  for (let p = 0, i = 0; p < P; p++, i += 3) {
    // Small change (a glow breathing): the still plus the change. Big change
    // (a spark or chip arriving or leaving): the lab's own pixel, because the
    // still's correction belongs to whatever stood there at frame 0 -- using
    // it there would leave a ghost of the chip that has flown off.
    const w = Math.min(1, Math.max(0, 1 - (dd[p] - LO) / (HI - LO)))
    for (let c = 0; c < 3; c++) {
      const v = lab[i + c] + w * (still[i + c] - lab0[i + c])
      frame[i + c] = v < 0 ? 0 : v > 255 ? 255 : Math.round(v)
    }
  }
  if (!enc.stdin.write(Buffer.from(frame))) await new Promise((r) => enc.stdin.once('drain', r))
}
enc.stdin.end()
await done
console.log(`${files.length} frames -> ${out}`)
