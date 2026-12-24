// The pond's outline and its colors when the water's calm, shared by the
// hero (pondScene.ts) and the link preview image (scripts/make-og.mjs).
// All in cells: one cell is one pixel of the 38×32 duck sprite.

import { AQUA, ULTRAMARINE } from '../lib/palette.ts'

export const HULL = 23 // sprite rows above the waterline
const HEAD = 24 // cells kept free above the far shore, for the duck's head
const MARGIN = 3

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

// Dark to light. The darkest is clear, so the water thins out into the page.
export const RAMP: [number, number, number][] = [
  [0, 0, 0],
  [0x10, 0x1a, 0x3c],
  [0x1c, 0x2d, 0x80],
  ULTRAMARINE,
  [0x5c, 0x98, 0xe2],
  AQUA,
]

/** Which of the ramp's colors a shade is. Between two of them, a
 *  checkerboard softens the step. */
export const level = (shade: number, x: number, y: number) =>
  clamp(Math.floor(shade + ((x + y) & 1 ? 0.62 : 0.38)), 0, RAMP.length - 1)

export type PondShape = ReturnType<typeof pondShape>

export function pondShape(cols: number) {
  const rx = cols / 2 - MARGIN
  const ry = Math.round(rx * 0.27)
  const cx = cols / 2
  const cy = HEAD + ry
  const rows = HEAD + ry * 2 + MARGIN

  /** A soft oval, a bit uneven so it reads as a pond and not a plate */
  const inside = (x: number, y: number) => {
    const dx = (x - cx) / rx
    const dy = (y - cy) / ry
    const a = Math.atan2(dy, dx)
    const r = 0.965 + 0.022 * Math.sin(2 * a + 0.6) + 0.013 * Math.sin(5 * a + 2)
    return dx * dx + dy * dy < r * r
  }

  const wet = new Uint8Array(cols * rows) // 1 inside the pond
  const rest = new Float32Array(cols * rows) // each cell's shade when it's calm
  const rim = new Float32Array(cols * rows) // 0–1, how brightly the shore catches the sky
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      if (!inside(x, y)) continue
      const i = y * cols + x
      wet[i] = 1
      const v = (y - (cy - ry)) / (ry * 2) // 0 far shore, 1 near
      const u = Math.abs(x - cx) / rx
      // deepest toward you, but always bluer than the page
      rest[i] = (1.9 * (1 - v) ** 1.5 + 2) * (1 - 0.14 * u ** 3)
      // both shores catch the light, so the whole pond has an edge: the far
      // one brightly, the near one just enough to see
      if (!inside(x, y - 1) && v < 0.5) rim[i] = clamp(1.5 - u * 1.1, 0.35, 1)
      else if (!inside(x, y + 1) && v >= 0.5) rim[i] = 0.42 - u * 0.12
    }
  return { cols, rows, cx, cy, rx, ry, inside, wet, rest, rim }
}

/** The slow patches of light and dark that drift over the water */
export const drift = (x: number, y: number, t: number) =>
  Math.sin(x * 0.09 + t * 0.5) * Math.sin(y * 0.9 - t * 0.7 + x * 0.02)

// Reeds by the right-hand shore: where along the pond (−1 to 1), how tall,
// which way they lean, and whether it's a cattail
export const REEDS: [number, number, number, boolean][] = [
  [0.69, 14, -4, false],
  [0.73, 27, -1, true],
  [0.77, 20, 3, false],
  [0.8, 34, 2, true],
  [0.845, 17, 6, false],
]
export const REED = '#3450c4'
export const CATTAIL = '#7ea6f2'

/** Paints the reeds with whatever draws a 1-cell-high strip */
export function drawReeds(
  { cx, cy, rx, ry }: PondShape,
  sway: (reed: number) => number,
  strip: (x: number, y: number, w: number, color: string, alpha: number) => void,
) {
  REEDS.forEach(([u, tall, lean, cattail], n) => {
    const x = cx + rx * u
    const foot = Math.round(cy - ry * (0.36 - n * 0.05))
    for (let k = 0; k < tall; k++) {
      const bend = (lean + sway(n)) * (k / tall) ** 2
      const head = cattail && k > tall - 10 && k < tall - 3
      strip(Math.round(x + bend), foot - k, head ? 2 : 1, head ? CATTAIL : REED, 1)
    }
    // and a smudge of each in the water
    for (let k = 1; k < 6; k += 2) strip(Math.round(x - lean * 0.05 * k), foot + k, 1, REED, 0.45)
  })
}
