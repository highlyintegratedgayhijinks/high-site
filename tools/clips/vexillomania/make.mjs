// The Vexillomania card's flag wall: the country flags, sorted by colour as the
// site sorts them, cut into rows (one colour run each) at their true
// proportions. Each row is one strip that tiles seamlessly (the gap after the
// last flag is part of it), so the card can slide it on a loop.
//
//   node tools/clips/vexillomania/make.mjs [path to the vexillomania repo]
//
// Writes public/img/vexillomania/row-N.webp and prints each strip's width.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import sharp from 'sharp'

const repo = process.argv[2] ?? path.join(os.homedir(), 'htdocs/vexillomania')
const out = path.resolve('public/img/vexillomania')
const ROWS = 6
const H = 52        // flag height in px: 26 CSS px at 2x
const GAP = 12      // 6 CSS px

const measured = JSON.parse(fs.readFileSync(path.join(repo, 'src/data/measured.json'), 'utf8'))
const { default: countries } = await import(path.join(repo, 'src/data/atlasCountries.js'))

// The site's own colour grouping and sort (src/lib/colour.js, src/pages/WallPage.jsx).
const GROUPS = ['red', 'orange', 'yellow', 'green', 'light-blue', 'blue', 'black', 'white']
function lab(hex) {
  const n = parseInt(hex.slice(1), 16)
  const [lr, lg, lb] = [n >> 16, (n >> 8) & 255, n & 255].map(v => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  const f = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  const x = f((0.4124 * lr + 0.3576 * lg + 0.1805 * lb) / 0.95047)
  const y = f(0.2126 * lr + 0.7152 * lg + 0.0722 * lb)
  const z = f((0.0193 * lr + 0.1192 * lg + 0.9505 * lb) / 1.08883)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}
function group(hex) {
  const [l, a, b] = lab(hex)
  if (Math.hypot(a, b) < 14) return l < 32 ? 'black' : 'white'
  if (l < 7) return 'black'
  const hue = (Math.atan2(b, a) * 180 / Math.PI + 360) % 360
  if (hue < 48 || hue >= 330) return 'red'
  if (hue < 69) return l < 40 ? 'red' : 'orange'
  if (hue < 106) return 'yellow'
  if (hue < 195) return 'green'
  return l > 50 ? 'light-blue' : 'blue'
}

const flags = countries.map(c => {
  const key = `original/${c.iso2}`
  const m = measured[key]
  if (!m) return null
  const groups = []
  for (const [hex, share] of m.colours) {
    const id = group(hex)
    const g = groups.find(item => item.id === id)
    if (g) g.share += share
    else groups.push({ id, share })
  }
  groups.sort((a, b) => b.share - a.share)
  const ids = groups.filter(g => g.share >= 0.03).map(g => g.id)
  const rank = id => GROUPS.indexOf(id)
  const colourKey = ids.slice(0, 3).reduce((k, id) => k * 10 + rank(id) + 1, 0) * 10 ** (3 - Math.min(3, ids.length))
  return { key, name: c.name, ratio: m.ratio, share: m.colours[0][1], colourKey, width: Math.round(H * m.ratio) }
}).filter(Boolean)

flags.sort((a, b) => a.colourKey - b.colourKey || b.share - a.share || a.name.localeCompare(b.name))

// Cut the run into rows of about equal length.
const total = flags.reduce((s, f) => s + f.width + GAP, 0)
const rows = Array.from({ length: ROWS }, () => [])
let run = 0
for (const f of flags) {
  const row = Math.min(ROWS - 1, Math.floor((run + (f.width + GAP) / 2) / (total / ROWS)))
  rows[row].push(f)
  run += f.width + GAP
}

fs.mkdirSync(out, { recursive: true })
for (const [i, row] of rows.entries()) {
  const width = row.reduce((s, f) => s + f.width + GAP, 0)
  let x = 0
  const layers = []
  for (const f of row) {
    const input = await sharp(path.join(repo, 'public/thumbs', `${f.key}.webp`))
      .resize(f.width, H, { fit: 'fill' }) // the thumb is already the flag's ratio; this only rounds to whole px
      .toBuffer()
    layers.push({ input, left: x, top: 0 })
    x += f.width + GAP
  }
  const file = path.join(out, `row-${i + 1}.webp`)
  await sharp({ create: { width, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(layers).webp({ quality: 88, alphaQuality: 100 }).toFile(file)
  console.log(`row-${i + 1}.webp  ${width}x${H}  ${row.length} flags  ${row[0].name} … ${row.at(-1).name}`)
}

// The wordmark, straight from the site's header (its E and M are CSS flags),
// on a transparent ground: needs the site's dev server (npm run dev, :5174).
const { chromium } = await import('playwright')
const browser = await chromium.launch({ headless: true })
try {
  const page = await browser.newPage({ deviceScaleFactor: 3 })
  await page.goto('http://localhost:5174/', { waitUntil: 'networkidle' })
  await page.addStyleTag({ content: ':root, html, body, .site-header { background: transparent !important; } .brand { zoom: 2; display: inline-block; padding: 0 1px; }' })
  await page.evaluate(() => document.fonts.ready)
  const png = await page.locator('.brand').screenshot({ omitBackground: true })
  const img = sharp(png).trim({ threshold: 0 })
  await img.toFile(path.join(out, 'logo.png'))
  const meta = await sharp(path.join(out, 'logo.png')).metadata()
  console.log(`logo.png  ${meta.width}x${meta.height}`)
} finally {
  await browser.close()
}
