/**
 * Renders the animated box-art loop, frame by frame, through the game's own
 * box-art lab code (a scratch copy with an animation clock: lab/boxArtAnim.ts).
 *
 *   node render-frames.mjs [frames=240] [outDir=work/frames]
 *
 * The copy has to sit inside the game repo to import its models and shaders,
 * so it is copied in as UNTRACKED files (src/lab/boxArtAnim.ts,
 * labs/box-art-anim.html), served by the game's own dev server on :5182, and
 * deleted again when done. Nothing tracked is touched.
 *
 * Frame i is the loop at phase i / frames, format high-card (2000 x 568),
 * whole painting (sky + ship), as the lab paints it.
 */
import { createRequire } from 'node:module'
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire('/Users/manfroze/htdocs/toolbox/node_modules/')
const { chromium } = require('playwright')

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = '/Users/manfroze/htdocs/void-junker'
const frames = Number(process.argv[2] ?? 240)
const out = process.argv[3] ?? join(HERE, 'work/frames')
mkdirSync(out, { recursive: true })

const placed = [
  [join(HERE, 'lab/boxArtAnim.ts'), join(REPO, 'src/lab/boxArtAnim.ts')],
  [join(HERE, 'lab/box-art-anim.html'), join(REPO, 'labs/box-art-anim.html')],
]
for (const [from, to] of placed) copyFileSync(from, to)
try {
  const browser = await chromium.launch({
    headless: true, channel: 'chromium',
    args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
  })
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } })
    const problems = []
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text()}`) })
    await page.goto('http://localhost:5182/labs/box-art-anim.html?bare=1&format=high-card')
    await page.waitForFunction(() => window.boxArt?.ready === true, null, { timeout: 120_000 })
    const t0 = Date.now()
    for (let i = 0; i < frames; i++) {
      const url = await page.evaluate((t) => window.boxArt.frame(t), i / frames)
      writeFileSync(join(out, `${String(i).padStart(4, '0')}.png`), Buffer.from(url.split(',')[1], 'base64'))
    }
    console.log(`${frames} frames in ${((Date.now() - t0) / 1000).toFixed(0)}s -> ${out}`)
    console.log(problems.length ? problems.join('\n') : 'no page errors')
  } finally {
    await browser.close()
  }
} finally {
  for (const [, to] of placed) rmSync(to, { force: true })
}
