import gsap from 'gsap'
import { drawReeds, drift, HULL, level, pondShape, RAMP, type PondShape } from './pondShape'

// A little pond at night, with Ducky (the Duck Days duck) paddling about in
// it. Drawn one canvas pixel per cell and scaled up by CSS, so the water and
// the duck share the same small pixels and a frame costs next to nothing.
//
//  - The water is a 2D wave grid. Waves travel slower up and down than
//    sideways, which is what makes the rings look like they lie flat.
//  - Its color comes from a short ramp, near-black to ultramarine to aqua:
//    a thin bright line along the far shore where it catches the sky, then
//    darker toward you until the near shore is lost in the night.
//  - Moving the mouse over it, or touching it, makes ripples, and the duck
//    ambles over. Pressing the duck makes it hop.
//
// With reduced motion it's a still picture.

const W = 38 // sprite size
const H = 32

const STEP = 1 / 60
const FRAME = 1 / 30 // draw at 30fps: it's slow water
const WAVE_X = 0.2 // wave speed², per step
const WAVE_Y = 0.045
const KEEP = 0.985

// The eye in the sprite: rows and the columns of white in each. The pupil
// is a 3×3 blob (one corner off) normally at column 14, row 9.
const EYE: [number, number, number][] = [
  [8, 13, 16],
  [9, 12, 17],
  [10, 12, 17],
  [11, 12, 17],
  [12, 13, 16],
]
const PUPIL: [number, number][] = [
  [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2],
]
const INK = [0x17, 0x17, 0x1a]
const WHITE = [255, 255, 255]
const LID = [0xf2, 0xd9, 0x1c]

type Sprites = { look: Map<string, HTMLCanvasElement>; blink: HTMLCanvasElement }

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const rand = (a: number, b: number) => a + Math.random() * (b - a)

/** The sprite with its eye looking each way, and blinking */
function makeSprites(img: CanvasImageSource): Sprites {
  const blank = () => {
    const c = document.createElement('canvas')
    c.width = W
    c.height = H
    return c
  }
  const base = blank().getContext('2d')!
  base.drawImage(img, 0, 0, W, H)
  const src = base.getImageData(0, 0, W, H)
  const variant = (paint: (x: number, y: number) => number[]) => {
    const data = new ImageData(new Uint8ClampedArray(src.data), W, H)
    for (const [y, from, to] of EYE)
      for (let x = from; x <= to; x++) data.data.set([...paint(x, y), 255], (y * W + x) * 4)
    const c = blank()
    c.getContext('2d')!.putImageData(data, 0, 0)
    return c
  }
  const look = new Map<string, HTMLCanvasElement>()
  for (let dx = -2; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++) {
      const pupil = new Set(PUPIL.map(([x, y]) => `${14 + x + dx},${9 + y + dy}`))
      look.set(`${dx},${dy}`, variant((x, y) => (pupil.has(`${x},${y}`) ? INK : WHITE)))
    }
  return { look, blink: variant((_x, y) => (y === 10 ? INK : LID)) }
}

export class PondScene {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private hit: HTMLElement
  private still: boolean
  private sprites: Sprites | null = null

  private P = 2 // CSS px per cell
  private pond: PondShape | null = null
  private now = new Float32Array(0)
  private was = new Float32Array(0)
  private frame: ImageData | null = null

  private t = 0
  private acc = 0
  private sinceDraw = 0
  private running = false
  private placed = ''

  private duck = {
    x: 0,
    y: 0, // the row its waterline sits on
    vx: 0,
    vy: 0,
    facing: -1, // -1 left (as drawn), 1 right
    hop: 0,
    vhop: 0,
    goalX: 0,
    goalY: 0,
    restFor: 2,
    blinkIn: 3,
    blinking: 0,
  }
  private pointer = { x: 0, y: 0, at: -Infinity }

  constructor(canvas: HTMLCanvasElement, hit: HTMLElement, still: boolean) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
    this.hit = hit
    this.still = still
  }

  setSprite(img: CanvasImageSource) {
    this.sprites = makeSprites(img)
    this.draw()
  }

  /** Size to a box `width` CSS px wide; the height follows */
  layout(width: number) {
    if (!width) return
    const P = width > 460 ? 3 : 2
    const cols = Math.floor(width / P)
    if (cols === this.pond?.cols && P === this.P) return
    const d = this.duck
    const across = this.pond ? d.x / this.pond.cols : 0.5
    const pond = (this.pond = pondShape(cols))
    const { rows } = pond
    this.P = P
    this.now = new Float32Array(cols * rows)
    this.was = new Float32Array(cols * rows)
    this.canvas.width = cols
    this.canvas.height = rows
    this.canvas.style.width = `${cols * P}px`
    this.canvas.style.height = `${rows * P}px`
    this.frame = this.ctx.createImageData(cols, rows)

    d.x = across * cols
    d.y = pond.cy + 1
    d.goalX = d.x
    d.goalY = d.y
    this.hit.style.width = `${W * P}px`
    this.hit.style.height = `${(HULL + 4) * P}px`
    this.draw()
  }

  start() {
    if (this.still || this.running) return
    this.running = true
    gsap.ticker.add(this.tick)
  }

  stop() {
    this.running = false
    gsap.ticker.remove(this.tick)
  }

  /** The pointer moved, in CSS px from the pond's corner (it may be outside) */
  pointerAt(px: number, py: number, touch = false) {
    if (this.still || !this.pond) return
    const x = px / this.P
    const y = py / this.P
    const p = this.pointer
    const moved = this.t - p.at < 0.2 ? Math.hypot(x - p.x, y - p.y) : 0
    Object.assign(p, { x, y, at: this.t })
    if (!this.pond.inside(x, y)) return
    this.poke(x, y, touch ? 1.6 : Math.min(0.5, moved * 0.05))
    // it comes to see, and stops a little short
    const d = this.duck
    const side = x < d.x ? 1 : -1
    if (Math.abs(x - d.x) > 24) this.send(x + side * 20, y + 2)
  }

  /** Pressed: a small hop, and rings where it lands */
  hop() {
    if (this.still || this.duck.hop > 0) return
    this.duck.vhop = 34
    this.duck.hop = 0.01
  }

  // ---------------------------------------------------------------- physics

  private send(x: number, y: number) {
    const d = this.duck
    // keep its whole body on the water
    const { cx, cy, rx, ry } = this.pond!
    const lx = rx - 24
    const ly = ry * 0.62
    let u = (x - cx) / lx
    let v = (y - cy - 3) / ly
    const r = Math.hypot(u, v)
    if (r > 1) {
      u /= r
      v /= r
    }
    d.goalX = cx + u * lx
    d.goalY = cy + 3 + v * ly
    d.restFor = rand(3, 7)
  }

  private wander() {
    const { cx, cy, rx, ry } = this.pond!
    this.send(cx + rand(-1, 1) * rx, cy + rand(-1, 1) * ry)
  }

  /** Push the water at a point */
  private poke(x: number, y: number, by: number) {
    const { now } = this
    const { cols, wet } = this.pond!
    for (let j = -2; j <= 2; j++)
      for (let i = -4; i <= 4; i++) {
        const k = (Math.round(y) + j) * cols + Math.round(x) + i
        if (wet[k]) now[k] -= by * Math.exp(-(i * i) / 6 - (j * j) / 1.4)
      }
  }

  private tick = (_time: number, deltaMs: number) => {
    if (!this.pond) return
    const dt = Math.min(deltaMs / 1000, 0.05)
    this.acc += dt
    this.sinceDraw += dt
    while (this.acc >= STEP) {
      this.acc -= STEP
      this.t += STEP
      this.water()
      this.moveDuck(STEP)
    }
    if (this.sinceDraw < FRAME - 0.004) return
    this.sinceDraw = 0
    this.draw()
  }

  private water() {
    const { now, was } = this
    const { cols, rows, wet } = this.pond!
    for (let y = 1; y < rows - 1; y++)
      for (let x = 1; x < cols - 1; x++) {
        const i = y * cols + x
        if (!wet[i]) continue
        const h = now[i]
        // the shore gives the wave back
        const l = wet[i - 1] ? now[i - 1] : h
        const r = wet[i + 1] ? now[i + 1] : h
        const u = wet[i - cols] ? now[i - cols] : h
        const d = wet[i + cols] ? now[i + cols] : h
        was[i] = (2 * h - was[i] + WAVE_X * (l + r - 2 * h) + WAVE_Y * (u + d - 2 * h)) * KEEP
      }
    this.now = was
    this.was = now
  }

  private moveDuck(dt: number) {
    const d = this.duck
    const dx = d.goalX - d.x
    const dy = d.goalY - d.y
    const far = Math.hypot(dx, dy * 2)
    if (far > 2) {
      const speed = Math.min(9, far * 0.8)
      d.vx += ((dx / far) * speed - d.vx) * 1.6 * dt
      d.vy += (((dy * 2) / far) * speed * 0.4 - d.vy) * 1.6 * dt
    } else {
      d.vx *= Math.exp(-1.5 * dt)
      d.vy *= Math.exp(-1.5 * dt)
      d.restFor -= dt
      if (d.restFor <= 0) this.wander()
    }
    d.x += d.vx * dt
    d.y += d.vy * dt
    if (Math.abs(d.vx) > 1.4) d.facing = Math.sign(d.vx)

    if (d.hop > 0) {
      d.vhop -= 150 * dt
      d.hop += d.vhop * dt
      if (d.hop <= 0) {
        d.hop = 0
        this.poke(d.x - 7, d.y, 1.5)
        this.poke(d.x + 7, d.y, 1.5)
      }
    } else {
      // a wake off its tail as it goes
      const v = Math.abs(d.vx)
      if (v > 1) this.poke(d.x - d.facing * 14, d.y, v * 0.0045)
    }

    d.blinking = Math.max(0, d.blinking - dt)
    d.blinkIn -= dt
    if (d.blinkIn <= 0) {
      d.blinking = 0.13
      d.blinkIn = rand(2.5, 6)
    }
  }

  // ---------------------------------------------------------------- drawing

  /** Which way it's looking: at the pointer for a while, else ahead */
  private gaze() {
    const d = this.duck
    if (d.blinking > 0) return this.sprites!.blink
    let dx = -1
    let dy = 0
    const p = this.pointer
    if (this.t - p.at < 4) {
      const lx = (p.x - d.x) * -d.facing // the sprite faces left
      const ly = p.y - (d.y - 14)
      const len = Math.hypot(lx, ly)
      if (len > 4) {
        dx = clamp(Math.round((lx / len) * 2), -2, 1)
        dy = clamp(Math.round((ly / len) * 1.4), -1, 1)
      }
    }
    return this.sprites!.look.get(`${dx},${dy}`)!
  }

  private draw() {
    const { ctx, now, frame, pond, t, still } = this
    if (!frame || !pond) return
    const { cols, rows, wet, rest, rim } = pond
    const out = frame.data
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x
        const o = i * 4
        if (!wet[i]) {
          out[o + 3] = 0
          continue
        }
        // the slope toward you is what catches the light
        const slope = (now[i + cols] ?? 0) - (now[i - cols] ?? 0)
        const shade = rest[i] * (1 + drift(x, y, t) * 0.22) + slope * 7 + rim[i] * 4
        const l = level(shade, x, y)
        const c = RAMP[l]
        out[o] = c[0]
        out[o + 1] = c[1]
        out[o + 2] = c[2]
        out[o + 3] = l ? 255 : 0
      }
    ctx.putImageData(frame, 0, 0)
    drawReeds(
      pond,
      (n) => (still ? 0 : Math.sin(t * 0.8 + n * 1.9) * 1.1),
      (x, y, w, color, alpha) => {
        ctx.globalAlpha = alpha
        ctx.fillStyle = color
        ctx.fillRect(x, y, w, 1)
      },
    )
    ctx.globalAlpha = 1
    if (this.sprites) this.drawDuck()
    this.place()
  }

  private drawDuck() {
    const { ctx, t, still } = this
    const d = this.duck
    const sprite = this.gaze()
    const x = Math.round(d.x)
    const line = Math.round(d.y)
    const bob = still ? 0 : Math.round(Math.sin(t * 1.7) * 0.6)
    const up = Math.round(d.hop)
    ctx.save()
    ctx.translate(x, 0)
    ctx.scale(-d.facing, 1)
    // upside down in the water, wobbling and fading with depth
    for (let r = 0; r < 9; r++) {
      ctx.globalAlpha = 0.3 * (1 - r / 9)
      const wobble = still ? 0 : Math.round(Math.sin(t * 2.4 + r * 0.8) * 0.7)
      ctx.drawImage(sprite, 0, HULL - r, W, 1, -W / 2 + wobble, line + r + 1 + up, W, 1)
    }
    ctx.globalAlpha = 1
    const shown = Math.min(H, HULL + bob + (up ? 4 : 0) + 1)
    ctx.drawImage(sprite, 0, 0, W, shown, -W / 2, line - HULL - bob - up, W, shown)
    ctx.restore()
  }

  /** Keep the (invisible) button over the duck. Only when it's moved a cell. */
  private place() {
    const d = this.duck
    const at = `translate(${(Math.round(d.x) - W / 2) * this.P}px, ${(Math.round(d.y) - HULL) * this.P}px)`
    if (at === this.placed) return
    this.placed = at
    this.hit.style.transform = at
  }
}
