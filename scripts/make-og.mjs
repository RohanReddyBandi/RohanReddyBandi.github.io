// Renders the link-preview image (public/og.png, 1200×630) like the hero:
// the name and tagline, with Ducky on the little pond beside them and the
// night sky above. Also the
// PNG favicons. Drawn as SVG and rendered with resvg. The name is in General
// Sans, the site's stand-in for San Francisco (which Apple doesn't license
// for this).
// Run with `npm run og`, then commit the PNGs. Needs curl and unzip, and
// Node 22.18+ (it imports the pond straight from the .ts file).
import { Resvg } from '@resvg/resvg-js'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { drawBank, drawNearBank, drawPads, drawReeds } from '../src/hero/pondBank.ts'
import { drawMoon, MOON_R, star } from '../src/hero/skyShape.ts'
import { drift, HULL, level, MOON, moonlight, pondShape, RAMP } from '../src/hero/pondShape.ts'

const root = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const W = 1200
const H = 630

// tokens.css
const BG = '#090d16'
const FG = '#e9edf5'
const MUTED = '#8b94a8'
const ULTRAMARINE = '#2e4ad1'
const AQUA = '#8ceaef'

// resvg needs TTFs; the site's woff2 files won't do. Fetch once into a cache.
const cache = root('node_modules/.cache/og-fonts')
function ttf(url, file) {
  const out = `${cache}/${file.split('/').pop()}`
  if (!existsSync(out)) {
    mkdirSync(cache, { recursive: true })
    const zip = `${cache}/${encodeURIComponent(url).slice(-40)}.zip`
    if (!existsSync(zip)) execFileSync('curl', ['-fsSL', url, '-o', zip])
    execFileSync('unzip', ['-q', '-o', '-j', zip, file, '-d', cache])
  }
  return out
}
const fonts = [
  ttf('https://api.fontshare.com/v2/fonts/download/clash-display', '*/Fonts/WEB/fonts/ClashDisplay-Semibold.ttf'),
  ttf('https://api.fontshare.com/v2/fonts/download/general-sans', '*/Fonts/WEB/fonts/GeneralSans-Medium.ttf'),
  ttf('https://api.fontshare.com/v2/fonts/download/general-sans', '*/Fonts/WEB/fonts/GeneralSans-Semibold.ttf'),
  ttf('https://github.com/JetBrains/JetBrainsMono/releases/download/v2.304/JetBrainsMono-2.304.zip', 'fonts/ttf/JetBrainsMono-Medium.ttf'),
]
const render = (svg, width) =>
  new Resvg(svg, { fitTo: { mode: 'width', value: width }, font: { fontFiles: fonts, loadSystemFonts: false } }).render()

// ------------------------------------------------------------ the pond
const P = 4 // px per cell
const pond = pondShape(142)
const pondX = W - 36 - pond.cols * P
const pondY = 104
const rect = (x, y, w, fill, alpha = 1) =>
  `<rect x="${x * P}" y="${y * P}" width="${w * P}" height="${P}" fill="${fill}"${alpha < 1 ? ` fill-opacity="${alpha.toFixed(3)}"` : ''}/>`

const water = []
for (let y = 0; y < pond.rows; y++)
  for (let x = 0; x < pond.cols; x++) {
    const i = y * pond.cols + x
    if (!pond.wet[i]) continue
    const glow = moonlight(pond, x, y, 2, 0)
    const color = glow === 2 ? MOON : RAMP[level(pond.rest[i] + drift(x, y, 2) + (glow === 1 ? 2.6 : 0), x, y)]
    water.push(rect(x, y, 1, `rgb(${color.join(',')})`))
  }

const painted = (draw) => {
  const rects = []
  draw((x, y, w, color, alpha) => rects.push(rect(x, y, w, color, alpha)))
  return rects.join('')
}
const calm = () => 0
const behind = painted((strip) => {
  drawBank(pond, strip)
  drawReeds(pond, calm, strip)
  drawPads(pond, false, calm, strip)
})
const inFront = painted((strip) => {
  drawPads(pond, true, calm, strip)
  drawNearBank(pond, strip)
})

// the sprite's rects (all one pixel tall), by row
const sprite = [...readFileSync(root('src/assets/duck.svg'), 'utf8').matchAll(
  /<rect x="(\d+)" y="(\d+)" width="(\d+)" height="1" fill="(#\w+)"\/>/g,
)].map(([, x, y, w, fill]) => ({ x: +x, y: +y, w: +w, fill }))
const duckX = Math.round(pond.cx) - 24
const line = pond.cy + 3 // the row its waterline sits on
const duck = sprite.filter((r) => r.y <= HULL).map((r) => rect(duckX + r.x, line - HULL + r.y, r.w, r.fill))
const reflection = sprite
  .filter((r) => r.y <= HULL && r.y > HULL - 9)
  .map((r) => rect(duckX + r.x, line + 1 + HULL - r.y, r.w, r.fill, 0.3 * (1 - (HULL - r.y) / 9)))

// ------------------------------------------------------------ the sky
const horizon = pondY + (pond.cy - pond.ry - 9) * P
const moonX = pondX + (pond.moon.x + 0.5) * P
const moonY = 92
const moon = []
drawMoon((x, y, w, color) => moon.push(rect(x, y, w, color)))
const stars = []
for (let i = 0; i < 150; i++) {
  const s = star(i)
  const x = Math.round((s.u * W) / 3) * 3
  const y = Math.round((16 + s.v * (horizon + 60)) / 3) * 3
  // not on the moon, the logo or the pond
  if (Math.hypot(x - moonX, y - moonY) < MOON_R * P * 1.6 || (x < 130 && y < 90)) continue
  if (x > pondX - 12 && y > horizon + 10) continue
  const dot = (dx, dy, alpha) => stars.push(`<rect x="${x + dx * 3}" y="${y + dy * 3}" width="3" height="3" fill="${s.color}" fill-opacity="${alpha.toFixed(2)}"/>`)
  dot(0, 0, s.alpha)
  if (s.bright) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) dot(dx, dy, 0.38)
}

// ------------------------------------------------------------ the image
const margin = 56
const og = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <radialGradient id="glow" gradientUnits="userSpaceOnUse" cx="880" cy="290" r="560">
      <stop offset="0" stop-color="${ULTRAMARINE}" stop-opacity="0.22"/>
      <stop offset="0.45" stop-color="${ULTRAMARINE}" stop-opacity="0.08"/>
      <stop offset="1" stop-color="${ULTRAMARINE}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="moonglow">
      <stop offset="0" stop-color="${AQUA}" stop-opacity="0.17"/>
      <stop offset="0.38" stop-color="${AQUA}" stop-opacity="0.06"/>
      <stop offset="1" stop-color="${AQUA}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="${BG}"/>
  <rect width="${W}" height="${H}" fill="url(#glow)"/>
  <text x="${margin}" y="70" font-family="Clash Display" font-weight="600" font-size="24" fill="${FG}">RRB</text>

  <g shape-rendering="crispEdges">${stars.join('')}</g>
  <circle cx="${moonX}" cy="${moonY}" r="190" fill="url(#moonglow)"/>
  <g shape-rendering="crispEdges" transform="translate(${moonX - (MOON_R + 0.5) * P} ${moonY - (MOON_R + 0.5) * P})">${moon.join('')}</g>

  <g shape-rendering="crispEdges" transform="translate(${pondX} ${pondY})">
    ${water.join('')}${behind}${reflection.join('')}${duck.join('')}${inFront}
  </g>

  <g font-family="General Sans">
    <text x="${margin - 5}" y="484" font-weight="600" font-size="104" letter-spacing="-3.6" fill="${FG}">Rohan Reddy Bandi</text>
    <text x="${margin}" y="560" font-weight="500" font-size="32" fill="${MUTED}">CS @ Purdue. Building cool stuff.</text>
  </g>
</svg>`

writeFileSync(root('public/og.png'), render(og, W).asPng())
const favicon = readFileSync(root('public/favicon.svg'), 'utf8')
writeFileSync(root('public/favicon-32.png'), render(favicon, 32).asPng())
writeFileSync(root('public/apple-touch-icon.png'), render(favicon, 180).asPng())
console.log('og: wrote public/og.png, public/favicon-32.png, public/apple-touch-icon.png')
