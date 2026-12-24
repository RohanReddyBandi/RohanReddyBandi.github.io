// What's around the pond and on it: the grassy bank, stones, reeds and lily
// pads. Everything is painted in strips one cell high, by whatever draws them
// (a canvas in the hero, SVG in the link preview).

import type { PondShape } from './pondShape.ts'

export type Strip = (x: number, y: number, w: number, color: string, alpha?: number) => void

// moonlit teals, dark to light, so the bank stands apart from the blue water
const GRASS = ['#0d1b2b', '#122a3c', '#1a4152', '#286575', '#4fa7ab']
const SOIL = ['#111a35', '#1b2745']
const STONE = ['#1a2440', '#33426a', '#566a99', '#8fa4cf']
const PAD = ['#0f3b46', '#1d6e6c', '#3f9f8d']
const PETAL = ['#f0a9cb', '#fdeef5']
const REED = ['#235a6c', '#3f8d99']
const CATTAIL = ['#7b5644', '#b0805c']

/** The same scatter every time */
function dice(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let n = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296
  }
}

/** A clump of three blades, the middle one tallest */
function tuft(x: number, foot: number, tall: number, roll: () => number, strip: Strip) {
  const lit = roll() < 0.22 // the odd one catches the moon
  for (const b of [-1, 1, 0]) {
    const h = Math.max(2, Math.round((b ? tall * 0.65 : tall) * (0.85 + roll() * 0.3)))
    for (let k = 0; k < h; k++) {
      const at = x + b * 2 + Math.round(b * (k / h) ** 2 * 1.4)
      strip(at, foot - k, 1, GRASS[k === h - 1 ? (lit && !b ? 4 : 3) : k > h * 0.4 ? 2 : 1])
    }
  }
}

/** The ground behind and beside the water */
export function drawBank(pond: PondShape, strip: Strip) {
  const { cols, rows, cx, cy, rx, ry, out, inside } = pond
  const roll = dice(7)
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      if (inside(x, y)) continue
      const edge = out(x, y, 6.5)
      const speck = roll()
      // it thins out into the page
      if (edge > 1 || (edge > 0.965 && (x + y) & 1) || (edge > 0.985 && speck < 0.6)) continue
      // the far bank drops straight to the water: a strip of bare earth
      const face = inside(x, y + 1) ? 0 : inside(x, y + 2) ? 1 : -1
      const patch = Math.sin(x * 0.21) + Math.sin(y * 0.6 + x * 0.09)
      strip(x, y, 1, face >= 0 ? SOIL[face] : GRASS[patch > -0.3 ? 1 : 0])
    }
  // grass along the far bank, taller at the ends
  for (let u = -0.93; u < 0.95; u += 0.045 + roll() * 0.05) {
    const x = Math.round(cx + rx * u)
    let foot = Math.round(cy - ry)
    while (foot < cy && !inside(x, foot + 3)) foot++
    tuft(x, foot, 3 + Math.abs(u) * 3 + roll() * 3, roll, strip)
  }
}

/** A round stone, `w` wide, lit from the upper left */
function stone(x: number, y: number, w: number, strip: Strip) {
  const h = Math.round(w * 0.6)
  for (let k = 0; k < h; k++) {
    // widest near the bottom, like it's sunk in
    const half = (w / 2) * Math.sqrt(1 - (Math.max(0, k - 1) / h) ** 2)
    const left = Math.round(x - half)
    const wide = Math.round(half * 2)
    const lit = Math.round(wide * (k / h) * 0.95)
    strip(left, y - k, wide, STONE[k === 0 ? 0 : 1])
    if (k > 0) strip(left, y - k, lit, STONE[2])
    if (k >= h - 2 && k > 1) strip(left + (k === h - 1 ? 0 : 1), y - k, Math.max(1, Math.round(lit * 0.5)), STONE[3])
  }
}

/** The near bank, in front of the water: grass and stones over its edge */
export function drawNearBank(pond: PondShape, strip: Strip) {
  const { cx, cy, rx, ry, inside } = pond
  const roll = dice(23)
  const shore = (u: number) => {
    const x = Math.round(cx + rx * u)
    let y = Math.round(cy + ry * 1.05)
    while (y > cy && !inside(x, y)) y--
    return [x, y] as const
  }
  for (let u = -0.92; u < 0.94; u += 0.05 + roll() * 0.06) {
    const [x, y] = shore(u)
    tuft(x, y + 4, 4 + Math.abs(u) * 2 + roll() * 2.5, roll, strip)
  }
  for (const [u, w, down] of [
    [-0.74, 9, 2],
    [-0.65, 6, 3],
    [-0.2, 5, 3],
    [0.47, 7, 3],
    [0.55, 11, 3],
    [0.64, 5, 3],
  ]) {
    const [x, y] = shore(u)
    stone(x, y + down, w, strip)
  }
}

// Lily pads: where on the pond (−1 to 1 each way), how wide, which side the
// notch is on, and whether it's flowering. The duck can't quite reach them.
const PADS: [number, number, number, number, boolean][] = [
  [0.1, -0.76, 9, 1, false],
  [0.24, -0.69, 12, -1, false],
  [0.18, 0.8, 11, 1, false],
  [0.33, 0.75, 14, -1, true],
  [-0.42, 0.76, 11, 1, false],
]

/** The far pads or the near ones. `bob` is where each is floating. */
export function drawPads(pond: PondShape, near: boolean, bob: (x: number, y: number, n: number) => number, strip: Strip) {
  PADS.forEach(([u, v, w, notch, flower], n) => {
    if (v > 0 !== near) return
    const x = Math.round(pond.cx + pond.rx * u)
    const y = Math.round(pond.cy + pond.ry * v)
    const up = Math.round(bob(x, y, n))
    const h = Math.round(w * 0.2) + 1
    for (let k = -h; k <= h; k++) {
      const half = Math.round((w / 2) * Math.sqrt(1 - (k / (h + 0.6)) ** 2))
      const row = y + k - up
      if (k === h) strip(x - half, row + 1, half * 2, '#0c1538', 0.6) // its shadow
      strip(x - half, row, half * 2, PAD[k === h ? 0 : 1])
      if (k < h) strip(x - half + 1, row, Math.max(1, half * 2 - 2), PAD[k === -h ? 2 : 1])
      if (k === 0) {
        // the notch, and a vein across from it
        strip(notch > 0 ? x + 1 : x - half, row, half - 1, '#1d2f86')
        strip(notch > 0 ? x - half + 2 : x + 1, row, half - 3, PAD[2])
      }
    }
    if (!flower) return
    const top = y - up - 2
    strip(x - 3, top + 1, 7, PETAL[0])
    strip(x - 2, top, 5, PETAL[1])
    strip(x - 3, top, 1, PETAL[0])
    strip(x + 3, top, 1, PETAL[0])
    strip(x - 1, top - 1, 1, PETAL[1])
    strip(x + 1, top - 1, 1, PETAL[1])
    strip(x, top - 1, 1, '#f2d91c')
    strip(x, top - 2, 1, PETAL[0])
  })
}

// Reeds by the right-hand shore: where along the pond (−1 to 1), how tall,
// which way they lean, and whether it's a cattail
const REEDS: [number, number, number, boolean][] = [
  [0.66, 13, -5, false],
  [0.7, 25, -2, true],
  [0.735, 19, 3, false],
  [0.77, 32, 1, true],
  [0.8, 22, -3, false],
  [0.84, 27, 4, true],
  [0.875, 15, 6, false],
]

export function drawReeds({ cx, cy, rx, ry }: PondShape, sway: (reed: number) => number, strip: Strip) {
  REEDS.forEach(([u, tall, lean, cattail], n) => {
    const x = cx + rx * u
    const foot = Math.round(cy - ry * (0.5 - n * 0.055))
    // each has a broken reflection
    for (let k = 1; k < 9; k += 2) strip(Math.round(x - lean * 0.05 * k), foot + k, 1, REED[0], 0.7 - k * 0.06)
    for (let k = 0; k < tall; k++) {
      const at = Math.round(x + (lean + sway(n)) * (k / tall) ** 2)
      const head = cattail && k > tall - 10 && k < tall - 3
      strip(at, foot - k, 1, head ? CATTAIL[1] : REED[k > tall * 0.45 ? 1 : 0])
      if (head) strip(at + 1, foot - k, 1, CATTAIL[0])
      else if (k < tall * 0.4 && !cattail) strip(at + 1, foot - k, 1, REED[0])
    }
  })
}
