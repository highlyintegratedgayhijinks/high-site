/**
 * Déjà Nuit hover clip: the card's street, then a slow walk down it.
 *
 * The card's still (high/public/img/dejanuit/street@2x.webp) was made on
 * 2026-11-30 by a headless grab of `?at=3820,233` at 1280x720, DPR 2, after 12 s,
 * with the UI hidden, cropped 2560x563+0+500 and resized to 2000x440. This does
 * the same, on the game's dev server (:8740), with Playwright's clock in
 * control (paused, stepped 1/60 s at a time) so every frame is shot whole and
 * the motion is even.
 *
 *   node dn-capture.mjs still <out.png>
 *   node dn-capture.mjs walk <outDir> <seconds> [aimX,aimZ]
 *
 * walk: one second standing at the still's moment (pre-NNNN.png), then the
 * player walks, at half pace, toward a point down the pavement (the game's own click-to-walk aim, fed in through a system's
 * `control` hook, as a held pointer would). The camera is held at the still's
 * azimuth and follows the player smoothly. Writes one full 2560x1440 PNG per
 * 1/30 s.
 */
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const require = createRequire('/Users/manfroze/htdocs/toolbox/node_modules/')
const { chromium } = require('playwright')

const URL = 'http://localhost:8740/?at=3820,233&nosave'
const HIDE = '#phone,#pockets,#title,#bubbles,#prompt,#hint,#nav,#choices{display:none!important}'
const STEP = 1000 / 60

const [mode, out, secondsS, aimS] = process.argv.slice(2)

const browser = await chromium.launch({
  headless: true, channel: 'chromium',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 })
  const problems = []
  page.on('pageerror', (e) => problems.push(`pageerror ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console ${m.text()}`) })
  const start = new Date('2026-11-30T21:00:00Z')
  await page.clock.install({ time: start })
  await page.clock.pauseAt(start)
  await page.goto(URL, { waitUntil: 'load' })
  await page.waitForFunction(() => window.game !== undefined, null, { timeout: 120000 })
  // The original waited 12 s before its shot: the title has gone by then.
  for (let i = 0; i < 12 * 60; i++) await page.clock.runFor(STEP)
  await page.addStyleTag({ content: HIDE })
  await page.clock.runFor(STEP)
  const info = await page.evaluate(() => {
    const g = window.game
    return { player: [g.player.pos.x, g.player.pos.z, g.player.yaw], az: g.view.azimuth, target: [g.view.target.x, g.view.target.z], scale: g.view.scale ?? 1, zoom: g.view.zoom, w: g.view.w, h: g.view.h, clock: g.clock.label }
  })
  console.log(JSON.stringify(info))

  if (mode === 'still') {
    await page.screenshot({ path: out })
  }

  if (mode === 'walk') {
    mkdirSync(out, { recursive: true })
    const [ax, az] = (aimS ?? '').split(',').map(Number)
    await page.evaluate(({ ax, az }) => {
      const g = window.game, v = g.view
      const lock = { az: v.azimuth, focus: v.target.clone(), off: v.target.clone().sub(g.player.pos), last: performance.now() }
      window.__lock = lock
      // Held at the still's azimuth; the focus eases after the player (time
      // constant 0.6 s), keeping the still's offset from them.
      const setIso = v.setIso.bind(v)
      v.setIso = () => {
        const now = performance.now(), dt = Math.min(0.05, (now - lock.last) / 1000)
        lock.last = now
        const k = 1 - Math.exp(-dt / 0.6)
        lock.focus.x += (g.player.pos.x + lock.off.x - lock.focus.x) * k
        lock.focus.z += (g.player.pos.z + lock.off.z - lock.focus.z) * k
        lock.focus.y = v.target.y
        v.azimuth = lock.az
        v.target.copy(lock.focus)
        setIso()
      }
      // Walk toward the aim, as a held pointer does (input.read's `aim`), once
      // __walk is set; at half the walking pace (the game's own `boost`, which
      // coffee raises), so the legs keep time with it: a stroll.
      g.systems.push({ control: (c) => (window.__walk ? { ...c, forward: 0, turn: 0, run: false, aim: { x: ax, y: g.player.pos.y, z: az } } : c) })
      g.player.boost = 0.5
    }, { ax, az })
    // One second standing first: the frames that lead into the first one, for
    // the loop's crossfade back to the start.
    for (let i = 0; i < 30; i++) {
      await page.screenshot({ path: join(out, `pre-${String(i).padStart(4, '0')}.png`) })
      await page.clock.runFor(STEP)
      await page.clock.runFor(STEP)
    }
    await page.evaluate(() => { window.__walk = true })
    const frames = Math.round(Number(secondsS) * 30)
    const log = []
    for (let i = 0; i < frames; i++) {
      await page.screenshot({ path: join(out, `${String(i).padStart(4, '0')}.png`) })
      log.push(await page.evaluate(() => [+window.game.player.pos.x.toFixed(2), +window.game.player.pos.z.toFixed(2)]))
      await page.clock.runFor(STEP)
      await page.clock.runFor(STEP)
    }
    console.log('player path', JSON.stringify(log.filter((_, i) => i % 30 === 0)))
  }
  console.log(problems.length ? problems.slice(0, 10).join('\n') : 'no page errors')
} finally {
  await browser.close()
}
