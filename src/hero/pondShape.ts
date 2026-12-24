// The pond's outline and its water when it's calm, shared by the hero
// (pondScene.ts) and the link preview image (scripts/make-og.mjs). What grows
// around it is in pondBank.ts.
// All in cells: one cell is one pixel of the 38×32 duck sprite.

import { AQUA, ULTRAMARINE } from '../lib/palette.ts'

export const HULL = 23 // sprite rows above the waterline
const HEAD = 25 // cells kept free above the far shore, for the duck's head
const SIDE = 8 // and for the bank, at the sides
const NEAR = 7 // and in front

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

// Dark to light: the deep water, up to where it catches the sky
export const RAMP: [number, number, number][] = [
  [0x10, 0x19, 0x42],
  [0x16, 0x23, 0x5e],
  [0x1d, 0x2f, 0x86],
  [0x25, 0x3c, 0xab],
  ULTRAMARINE,
  [0x43, 0x6d, 0xda],
  [0x5c, 0x98, 0xe2],
  [0x74, 0xc1, 0xe9],
  AQUA,
]
export const MOON: [number, number, number] = [0xcf, 0xf3, 0xf0]

/** Which of the ramp's colors a shade is. Right between two of them, a
 *  checkerboard softens the step. */
export const level = (shade: number, x: number, y: number) =>
  clamp(Math.floor(shade + ((x + y) & 1 ? 0.6 : 0.4)), 0, RAMP.length - 1)

export type PondShape = ReturnType<typeof pondShape>

export function pondShape(cols: number) {
  const rx = cols / 2 - SIDE
  const ry = Math.round(rx * 0.3)
  const cx = cols / 2
  const cy = HEAD + ry
  const rows = HEAD + ry * 2 + NEAR

  /** How far out a point is: 1 on the shore. `by` widens it, in cells. */
  const out = (x: number, y: number, by = 0) => {
    const dx = (x - cx) / (rx + by)
    const dy = (y - cy) / (ry + by * 0.6)
    const a = Math.atan2(dy, dx)
    // a few slow bends, so it's a pond and not a plate
    const r = 0.95 + 0.03 * Math.cos(2 * a - 0.35) + 0.035 * Math.sin(3 * a + 0.5) + 0.016 * Math.sin(7 * a + 1.2)
    return Math.hypot(dx, dy) / r
  }
  const inside = (x: number, y: number) => out(x, y) < 1

  const wet = new Uint8Array(cols * rows) // 1 inside the pond
  const rest = new Float32Array(cols * rows) // each cell's shade when it's calm
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      if (!inside(x, y)) continue
      const i = y * cols + x
      wet[i] = 1
      const v = clamp((y - (cy - ry)) / (ry * 2), 0, 1) // 0 far shore, 1 near
      // it catches the sky at the far side and gets deeper toward you
      rest[i] = 3.5 * (1 - v) ** 1.5 + 2.5
      // the bank's shadow under the far shore, a thin light line at the near
      if (!inside(x, y - 1)) rest[i] = 1
      else if (!inside(x, y - 2)) rest[i] = 2.4
      else if (!inside(x, y + 1)) rest[i] += 1.6
    }

  const moon = { x: Math.round(cx - rx * 0.46), y: Math.round(cy - ry * 0.3), r: Math.round(ry * 0.26) }
  return { cols, rows, cx, cy, rx, ry, out, inside, wet, rest, moon }
}

/** The slow, wide patches of light and dark that drift over the water */
export const drift = (x: number, y: number, t: number) =>
  0.5 * Math.sin(x * 0.055 + t * 0.35) * Math.sin(y * 0.5 - t * 0.45 + x * 0.03)

/** The moon in the water: 2 on it, 1 on the glitter it trails toward you.
 *  `tilt` is how the water's sloping there, which bends it out of shape. */
export function moonlight({ moon }: PondShape, x: number, y: number, t: number, tilt: number) {
  const dy = y - moon.y
  const dx = x - moon.x + tilt * 16 + Math.sin(y * 1.25 + t * 1.1) * Math.max(0.15, 0.4 + dy * 0.13)
  const { r } = moon
  const from = (dx / 1.2) ** 2 + dy * dy
  if (from < r * r) {
    // ripples cut a line through the bottom of it
    if (dy > r * 0.5 && Math.sin(y * 2.2 + t * 0.6) > 0.72) return 0
    return from < (r - 1.1) ** 2 ? 2 : 1
  }
  if (dy <= r || dy > r * 4.4) return 0
  // broken into dashes, fewer and shorter the nearer they are
  const reach = r * 1.15 * (1 - (dy - r) / (r * 4.4))
  return Math.abs(dx) < reach * (0.55 + 0.45 * Math.sin(y * 2.4 + t * 0.9)) && y % 2 === 0 ? 1 : 0
}
