// The Elementon card's pictures, captured from the site itself (its dev
// server, ~/htdocs/elementon: `npm run dev`, port 5183):
// - logo.png: the header's name, the El tile and "Elementon", transparent;
// - table-<shade>.webp: the periodic table, raised tiles and all, coloured by
//   each of SHADES (the site's own "Colour by" buttons), transparent.
//
//   node tools/clips/elementon/make.mjs            (ALL=1: every shade, to choose)
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright'

const here = path.dirname(fileURLToPath(import.meta.url))
const out = path.resolve(here, '../../../public/img/elementon')
const url = process.env.URL ?? 'http://localhost:5183/'
const SHADES = process.env.ALL ? null : ['Family', 'Origin', 'Discovery', 'Ionization energy']
fs.mkdirSync(out, { recursive: true })

const browser = await chromium.launch({ headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  // Transparent behind everything, so the card's own dark shows through.
  await page.addStyleTag({ content: 'html, body, header, main { background: transparent !important; }' })

  // The name at 4x: the card shows it about twice the header's size.
  const big = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 4 })
  await big.goto(url, { waitUntil: 'networkidle' })
  await big.evaluate(() => document.fonts.ready)
  await big.addStyleTag({ content: 'html, body, header { background: transparent !important; }' })
  await big.locator('header h1').screenshot({ path: path.join(out, 'logo.png'), omitBackground: true })
  execFileSync('magick', [path.join(out, 'logo.png'), '-trim', '+repage', path.join(out, 'logo.png')])

  const names = SHADES ?? await page.$$eval('#shades button', (bs) => bs.map((b) => b.textContent.trim()))
  for (const name of names) {
    await page.$$eval('#shades button', (bs, name) => bs.find((b) => b.textContent.trim() === name).click(), name)
    await page.waitForTimeout(700)                         // the tiles ease to their new colours
    // The "Colour by" menu sits in the table's empty top middle: not in the picture.
    await page.addStyleTag({ content: '#explore { visibility: hidden !important; }' })
    const png = path.join(out, `table-${name.toLowerCase().replace(/\s+/g, '-')}.png`)
    await page.locator('#table-grid').screenshot({ path: png, omitBackground: true })
    // 1100 wide: the card shows it at most ~550 CSS px wide, at 2x.
    execFileSync('magick', [png, '-resize', '1100x', '-quality', '88', png.replace(/\.png$/, '.webp')])
    fs.rmSync(png)
  }
} finally { await browser.close() }
console.log(fs.readdirSync(out).join(' '))
