// The night sky over the pond: where each star goes, and what the moon looks
// like. Shared by the hero (skyScene.ts) and the link preview image
// (scripts/make-og.mjs).

import type { Strip } from './pondBank.ts'

export type Star = {
  /** Where it is, 0–1 across the sky and down to the horizon */
  u: number
  v: number
  color: string
  alpha: number
  /** A bigger one, with points */
  bright: boolean
  /** How fast it twinkles, or 0 */
  twinkle: number
  phase: number
}

// mostly white, some blue and aqua, and the odd one duck yellow
const COLORS = ['#e9edf5', '#e9edf5', '#e9edf5', '#a9bdf7', '#a9bdf7', '#8ceaef', '#8ceaef', '#f7dc8c']

/** 0–1, the same every time for the same two numbers */
function roll(i: number, salt: number) {
  let n = Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)
  n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d)
  n = Math.imul(n ^ (n >>> 12), 0x297a2d39)
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296
}

/** Star number `i`, the same for everyone. Each one lands in the biggest gap
 *  left by the ones before it, give or take, so it looks right however many
 *  there are. */
export function star(i: number): Star {
  const scatter = (salt: number) => (roll(i, salt) - 0.5) * 0.11
  const wrap = (n: number) => ((n % 1) + 1) % 1
  const size = roll(i, 3)
  return {
    u: wrap(0.5 + i * 0.7548776662 + scatter(1)),
    v: wrap(0.5 + i * 0.5698402911 + scatter(2)) ** 1.12,
    color: COLORS[Math.floor(roll(i, 4) * COLORS.length)],
    alpha: size > 0.92 ? 0.95 : size > 0.68 ? 0.7 : 0.3 + size * 0.3,
    bright: size > 0.92,
    twinkle: roll(i, 5) < 0.22 ? 0.7 + roll(i, 6) * 1.1 : 0,
    phase: roll(i, 7) * 6.3,
  }
}

export const MOON_R = 9 // cells; it's twice this and one across

const SEAS = [
  // x, y, how wide, how tall
  [-3.2, -3.4, 3.4, 2.6],
  [2.2, -2.6, 2.6, 2.2],
  [-4.4, 1.4, 2.4, 3],
  [0.6, 1.2, 2.6, 1.8],
  [3.4, 4.2, 1.9, 1.5],
]

/** The moon, full like its reflection, from its top left corner */
export function drawMoon(strip: Strip) {
  for (let y = -MOON_R; y <= MOON_R; y++)
    for (let x = -MOON_R; x <= MOON_R; x++) {
      const from = Math.hypot(x, y)
      if (from > MOON_R + 0.35) continue
      const checker = (x + y) & 1
      // seas are darker, with a checkered shore; the lower right is in shade
      const sea = Math.min(...SEAS.map(([sx, sy, w, h]) => Math.hypot((x - sx) / w, (y - sy) / h)))
      const shade = (x + y * 0.8) / MOON_R + (checker ? 0.12 : -0.12)
      const color = sea < 0.8 || (sea < 1.1 && checker) ? (shade > 0.55 ? '#8dbccd' : '#a5d3dc') : shade > 0.85 ? '#a5d3dc' : shade > -0.75 ? '#cff3f0' : '#effffc'
      strip(x + MOON_R, y + MOON_R, 1, color)
    }
}
