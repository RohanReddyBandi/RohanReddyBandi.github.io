// Renders the link-preview image (public/og.png, 1200×630) like the hero:
// Ducky floating on the pixel pond, the signature in the water below it and
// the tagline beside it. Also the PNG favicons. Drawn as SVG and rendered
// with resvg and the real fonts.
// Run with `npm run og`, then commit the PNGs. Needs curl and unzip, and
// Node 22.18+ (it imports the signature paths straight from the .ts file).
import { Resvg } from '@resvg/resvg-js'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { signature } from '../src/content/signature.ts'

const root = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const W = 1200
const H = 630

// tokens.css
const BG = '#0a0c0b'
const FG = '#ecefe9'
const MUTED = '#878d88'
const BRAND = '#2bef6a'
const SHADOW = '#0b5c27'

// resvg needs TTFs; the site's woff2 files won't do. Fetch once into a cache.
const cache = root('node_modules/.cache/og-fonts')
function ttf(url, file) {
  const out = `${cache}/${file.split('/').pop()}`
  if (!existsSync(out)) {
    mkdirSync(cache, { recursive: true })
    const zip = `${cache}/${encodeURIComponent(url).slice(-40)}.zip`
    execFileSync('curl', ['-fsSL', url, '-o', zip])
    execFileSync('unzip', ['-q', '-o', '-j', zip, file, '-d', cache])
  }
  return out
}
const fonts = [
  ttf('https://api.fontshare.com/v2/fonts/download/clash-display', '*/Fonts/WEB/fonts/ClashDisplay-Semibold.ttf'),
  ttf('https://api.fontshare.com/v2/fonts/download/general-sans', '*/Fonts/WEB/fonts/GeneralSans-Medium.ttf'),
  ttf('https://github.com/JetBrains/JetBrainsMono/releases/download/v2.304/JetBrainsMono-2.304.zip', 'fonts/ttf/JetBrainsMono-Medium.ttf'),
]
const render = (svg, width) =>
  new Resvg(svg, { fitTo: { mode: 'width', value: width }, font: { fontFiles: fonts, loadSystemFonts: false } }).render()

// ------------------------------------------------------------ the pond
// Same cells as the hero (src/hero/pondScene.ts): one cell is one pixel of
// the 38×32 duck sprite, here 10px.
const P = 10
const cols = W / P
const rows = H / P
const rest = 40 // the surface's row
const swell = (c) => 0.45 * Math.sin(c * 0.21 + 2.2) + 0.3 * Math.sin(c * 0.083 - 1.4)
const surface = Array.from({ length: cols }, (_, c) => Math.round(rest + swell(c)))

// the sprite's rects (all one pixel tall), by row
const sprite = [...readFileSync(root('src/assets/duck.svg'), 'utf8').matchAll(
  /<rect x="(\d+)" y="(\d+)" width="(\d+)" height="1" fill="(#\w+)"\/>/g,
)].map(([, x, y, w, fill]) => ({ x: +x, y: +y, w: +w, fill }))

// The duck floats with four rows of hull under water, a little right of
// the middle, facing left toward the name (as the sprite's drawn)
const duckX = 71 // sprite column 0, in cells
const duckTop = rest + 4 - 27 // so sprite row 27, the hull's bottom, is 4 under
const duck = sprite
  .map((r) => `<rect x="${(duckX + r.x) * P}" y="${(duckTop + r.y) * P}" width="${r.w * P}" height="${P}" fill="${r.fill}"/>`)
  .join('')

// its reflection: the rows above water, mirrored and fading with depth
const REFLECT = 9
const reflection = sprite
  .map((r) => {
    const y = duckTop + r.y
    if (y >= rest) return ''
    const depth = rest - y - 1
    if (depth >= REFLECT) return ''
    const alpha = (0.2 * (1 - depth / REFLECT)).toFixed(3)
    return `<rect x="${(duckX + r.x) * P}" y="${(rest + depth) * P}" width="${r.w * P}" height="${P}" fill="${r.fill}" fill-opacity="${alpha}"/>`
  })
  .join('')

const water = surface.map((s, c) => `<rect x="${c * P}" y="${s * P}" width="${P}" height="${(rows - s) * P}"/>`).join('')
const shadowRow = surface.map((s, c) => `<rect x="${c * P}" y="${(s + 1) * P}" width="${P}" height="${P}"/>`).join('')
const brandRow = surface
  .map((s, c) => {
    const lowest = Math.max(surface[c - 1] ?? s, surface[c + 1] ?? s) - 1
    return `<rect x="${c * P}" y="${s * P}" width="${P}" height="${Math.max(1, lowest - s + 1) * P}"/>`
  })
  .join('')

// glints drifting under the surface, as in the hero
const glints = Array.from({ length: Math.floor(cols / 9) }, (_, k) => {
  const x = Math.round((k * 37.3 + 4) % (cols + 12)) - 6
  const y = rest + 3 + ((k * 7) % 13)
  return y > (surface[Math.max(0, Math.min(cols - 1, x))] ?? rest) + 1
    ? `<rect x="${x * P}" y="${y * P}" width="${(2 + (k % 3)) * P}" height="${P}"/>`
    : ''
}).join('')

// ------------------------------------------------------------ the words
// The signature sits in the water bottom-left, as in the hero
const margin = 50
const sigWidth = 600
const sigScale = sigWidth / signature.width
const sigTop = H - 52 - signature.height * sigScale
const sig = signature.letters.map((l) => `<path d="${l.d}"/>`).join('')

const og = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges">
  <defs>
    <linearGradient id="water" gradientUnits="userSpaceOnUse" x1="0" y1="${rest * P}" x2="0" y2="${H}">
      <stop offset="0" stop-color="rgb(4,38,17)" stop-opacity="0.92"/>
      <stop offset="0.5" stop-color="rgb(3,26,12)" stop-opacity="0.85"/>
      <stop offset="1" stop-color="rgb(3,26,12)" stop-opacity="0.35"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="${BG}"/>
  <text x="${margin}" y="56" font-family="Clash Display" font-weight="600" font-size="24" fill="${FG}">RRB</text>
  <text x="${W - margin}" y="55" text-anchor="end" font-family="JetBrains Mono" font-weight="500" font-size="15" letter-spacing="2" fill="${MUTED}">ROHANREDDYBANDI.GITHUB.IO</text>

  <g>${duck}</g>
  <g fill="url(#water)">${water}</g>
  <g fill="${SHADOW}" fill-opacity="0.6">${glints}</g>
  <g>${reflection}</g>
  <g fill="${SHADOW}">${shadowRow}</g>
  <g fill="${BRAND}">${brandRow}</g>

  <g transform="translate(${(duckX + 5) * P} ${(duckTop - 1) * P})">
    <rect x="0" y="-38" width="104" height="34" rx="7" fill="${BRAND}"/>
    <text x="52" y="-15.5" text-anchor="middle" font-family="JetBrains Mono" font-weight="500" font-size="15" letter-spacing="2.4" fill="${BG}">QUACK!</text>
  </g>

  <g fill="${FG}" shape-rendering="geometricPrecision" transform="translate(${margin - 6} ${sigTop}) scale(${sigScale})">${sig}</g>
  <g font-family="General Sans" font-weight="500" font-size="25" fill="${MUTED}" shape-rendering="geometricPrecision">
    <text x="${W / 2 + 92}" y="${H - 92}">CS @ Purdue.</text>
    <text x="${W / 2 + 92}" y="${H - 60}">Building things people actually use.</text>
  </g>
</svg>`

writeFileSync(root('public/og.png'), render(og, W).asPng())
const favicon = readFileSync(root('public/favicon.svg'), 'utf8')
writeFileSync(root('public/favicon-32.png'), render(favicon, 32).asPng())
writeFileSync(root('public/apple-touch-icon.png'), render(favicon, 180).asPng())
console.log('og: wrote public/og.png, public/favicon-32.png, public/apple-touch-icon.png')
