// Pictures for four cards of games still in the works (shown on /future/
// only): each from the game itself, on this Mac's dev servers.
//
//   node tools/clips/future/make.mjs [transient|eanasir|wizardsbay ...]
//
// - transient   (npm start in ~/htdocs/transient, :5201): the sky and the egg
//   with the words hidden; the title and the "Be born" bubble, transparent.
// - eanasir     (npm run dev in ~/htdocs/ea-nasir, :5188): the yard, set up as
//   its tools/og.mjs sets it up, with the interface hidden; the name in its
//   Grenze, transparent.
// - wizardsbay  (npm run dev in ~/htdocs/wizards-bay, :5180): the title
//   screen's bay with its words hidden; the name struck in metal by the game's
//   own drawMetalText, transparent.
// (Ship Shape for iPhone has its own: shipshape-ios-room.sh.)
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import sharp from 'sharp'
import { chromium } from 'playwright'

const pub = path.resolve('public/img')
const want = new Set(process.argv.slice(2))
const run = (name) => want.size === 0 || want.has(name)
const dir = (name) => { const d = path.join(pub, name); fs.mkdirSync(d, { recursive: true }); return d }
const trimmed = async (png, file) => {
  await sharp(png).trim({ threshold: 0 }).png().toFile(file)
  const m = await sharp(file).metadata(); console.log(path.relative(pub, file), `${m.width}x${m.height}`)
}
const webp = async (png, file, width) => {
  await sharp(png).resize({ width, withoutEnlargement: true }).webp({ quality: 82 }).toFile(file)
  const m = await sharp(file).metadata(); console.log(path.relative(pub, file), `${m.width}x${m.height}`, `${Math.round(fs.statSync(file).size / 1024)} KB`)
}
const TRANSPARENT = 'html, body { background: transparent !important; } canvas { visibility: hidden !important; }'

const browser = await chromium.launch({ headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  if (run('transient')) {
    const out = dir('transient')
    const p = await browser.newPage({ viewport: { width: 1200, height: 700 }, deviceScaleFactor: 2 })
    await p.goto('http://localhost:5201/', { waitUntil: 'networkidle' }); await p.waitForTimeout(3000)
    const words = await p.addStyleTag({ content: 'header, #field, #middle, footer { visibility: hidden !important; }' })
    await p.waitForTimeout(400)
    await webp(await p.screenshot(), path.join(out, 'scene.webp'), 1600)
    await words.evaluate((s) => s.remove())
    await p.addStyleTag({ content: TRANSPARENT + ' header, footer { visibility: hidden !important; }' })
    await p.waitForTimeout(300)
    await trimmed(await p.locator('#middle h1').screenshot({ omitBackground: true }), path.join(out, 'title.png'))
    // The bubble floats, so it is shot where it is, still for a moment.
    await p.addStyleTag({ content: '*, *::before, *::after { animation-play-state: paused !important; transition: none !important; }' })
    const box = await p.locator('button.bubble').first().boundingBox()
    const pad = 8
    await trimmed(await p.screenshot({ omitBackground: true, clip: { x: box.x - pad, y: box.y - pad, width: box.width + 2 * pad, height: box.height + 2 * pad } }), path.join(out, 'bubble.png'))
    await p.close()
  }

  if (run('eanasir')) {
    const out = dir('eanasir')
    const save = { v: 1, raw: 4e4, silver: 9e5, earned: 6e4, workers: { scrap: 60, hearth: 25, smith: 1, stall: 30, share: 25, boat: 5 }, learned: ['quality', 'thumb', 'slag'], method: 'slag', stock: { slag: 700 }, sold: { slag: 1e4 }, suspicion: {}, tablets: 60, waiting: 14, deals: [], visit: 5, anger: 1, nextOrder: 9e9, runs: 1 }
    const p = await browser.newPage({ viewport: { width: 1000, height: 420 }, deviceScaleFactor: 2 })
    p.on('pageerror', (e) => console.log('ea-nasir page error', e.message))
    await p.addInitScript((s) => localStorage.setItem('ea-nasir', s), JSON.stringify(save))
    await p.goto('http://localhost:5188/'); await p.waitForFunction(() => window.app); await p.waitForTimeout(6000)
    await p.evaluate(async ({ right, zoom, pan }) => {
      app.measure = () => {}; Object.assign(world.pads, { right, bottom: 0, top: 0 }); world.zoom = zoom; world.pan.set(...pan)
      world.work.stop(); world.work.pose('ingot'); world.work.update = () => {}
      const m = world.work.mesh; m.position.set(0.5, 0.02, 0.35); m.rotation.y = Math.PI / 4
      document.querySelector('#ui').style.display = 'none'
    }, { right: Number(process.env.EA_RIGHT ?? -420), zoom: Number(process.env.EA_ZOOM ?? 1.5), pan: (process.env.EA_PAN ?? '-0.2,0,0.7').split(',').map(Number) })
    await p.waitForTimeout(1500)
    await webp(await p.screenshot(), path.join(out, 'scene.webp'), 1600)
    await p.evaluate(async () => {
      const d = document.createElement('div'); d.id = 'card-title'; d.innerHTML = 'Ea-nasir’s<br>Quality Copper'
      d.style.cssText = 'position: fixed; left: 10px; top: 10px; padding: 4px 8px; font: 800 64px/.9 Grenze, serif; color: #fff4da; z-index: 99'
      document.body.append(d); await document.fonts.ready
    })
    await p.addStyleTag({ content: TRANSPARENT })
    await p.waitForTimeout(300)
    await trimmed(await p.locator('#card-title').screenshot({ omitBackground: true }), path.join(out, 'title.png'))
    await p.close()
  }

  if (run('wizardsbay')) {
    const out = dir('wizardsbay')
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 })
    p.on('pageerror', (e) => console.log('wizards-bay page error', e.message))
    await p.goto('http://localhost:5180/', { waitUntil: 'networkidle' }); await p.waitForTimeout(Number(process.env.WB_WAIT ?? 12000))
    // The title's words are drawn on the 2D canvas over the WebGL one.
    await p.evaluate(() => { const cs = [...document.querySelectorAll('canvas')]; const flat = cs.find((c) => c.getContext('2d')) ; if (flat) flat.style.visibility = 'hidden' })
    await p.waitForTimeout(500)
    await webp(await p.screenshot(), path.join(out, 'scene.webp'), 1600)
    const data = await p.evaluate(async () => {
      const metal = await import('/src/ui/metalText.ts'); const theme = await import('/src/ui/theme.ts')
      await theme.loadFonts?.(); await document.fonts.ready
      const c = document.createElement('canvas'); c.width = 1600; c.height = 420
      const size = 150
      metal.drawMetalText(c.getContext('2d'), "Wizard's Bay", 40, 260, `${size}px ${theme.DISPLAY_FONT}`, size, { ...theme.HEADING_METAL, sheen: null, shadow: 0 }, 'left', 1.5 * 3)
      return c.toDataURL('image/png')
    })
    await trimmed(Buffer.from(data.split(',')[1], 'base64'), path.join(out, 'title.png'))
    await p.close()
  }
} finally { await browser.close() }
