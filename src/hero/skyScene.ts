import gsap from 'gsap'
import { BREAD } from '../lib/palette'
import { drawMoon, MOON_R, star, type Star } from './skyShape'

// The stars, one for every treat the duck's been fed. When it eats, a spark
// floats up out of the pond and becomes the new one. The pointer pushes them
// out of its way, and they spring back behind it. A small canvas scaled up by
// CSS, like the pond, so redrawing it costs next to nothing.
//
// With reduced motion nothing moves: new stars are just there.

const CELL = 2 // CSS px
const TOP = 64 // clear of the menu
const ROOM = 1200 // px² of sky each star needs. Past that, the oldest go out.
const RISE = 1.9 // seconds
const FLASH = 0.8
const MANY = 6 // more at once than this just fade in

// the pointer: how far it reaches and how far it pushes, in px, then the
// spring that does the moving (a little loose, so they wobble home)
const REACH = 130
const PUSH = 58
const SPRING = 85
const DRAG = 10

export type SkyView = {
  width: number
  /** Where the stars stop */
  horizon: number
  /** How far down sparks can come from */
  bottom: number
  /** The moon's middle, over its reflection, and how big its cells are */
  moonX: number
  cell: number
}

/** Where it belongs, in cells, and how far it's been pushed, in px */
type Placed = Star & { x: number; y: number; dx: number; dy: number; vx: number; vy: number }
type Arrival = { at: number; from: [number, number] | null }

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

export class SkyScene {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private moon: HTMLElement
  private still: boolean

  private view: SkyView | null = null
  private moonY = 0
  private max = 0
  private count: number | null = null
  private placed = new Map<number, Placed>()
  private arrivals = new Map<number, Arrival>()

  private t = 0
  private sinceDraw = 0
  private running = false
  private pointer: [number, number] | null = null
  private stirred = false // some are out of place

  constructor(canvas: HTMLCanvasElement, moon: HTMLElement, still: boolean) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
    this.moon = moon
    this.still = still
    const face = moon.querySelector('canvas')!
    face.width = face.height = MOON_R * 2 + 1
    const paint = face.getContext('2d')!
    drawMoon((x, y, w, color) => {
      paint.fillStyle = color
      paint.fillRect(x, y, w, 1)
    })
  }

  layout(view: SkyView) {
    this.view = view
    const { width, horizon, bottom, moonX, cell } = view
    this.canvas.width = Math.ceil(width / CELL)
    this.canvas.height = Math.ceil(bottom / CELL)
    this.canvas.style.width = `${this.canvas.width * CELL}px`
    this.canvas.style.height = `${this.canvas.height * CELL}px`
    this.moonY = TOP + (horizon - TOP) * 0.3
    this.moon.style.transform = `translate(${Math.round(moonX)}px, ${Math.round(this.moonY)}px)`
    this.moon.style.setProperty('--moon', `${(MOON_R * 2 + 1) * cell}px`)
    this.max = Math.floor((width * Math.max(0, horizon - TOP)) / ROOM)
    this.placed.clear()
    this.draw()
  }

  /** There have been this many treats. New ones come `from` the duck. */
  show(total: number, from: [number, number] | null = null) {
    const had = this.count
    if (total === had) return
    this.count = total
    const added = had === null ? total : total - had
    for (let i = Math.max(had ?? 0, total - this.max); i < total; i++) {
      const rises = had !== null && added <= MANY
      this.arrivals.set(i, {
        at: this.t + (rises ? (i - had) * 0.3 : Math.random() * 1.4),
        from: rises ? from : null,
      })
    }
    if (this.still) this.draw()
  }

  get empty() {
    return this.count === null
  }

  /** The pointer's here, in CSS px from the sky's corner, or gone */
  point(at: [number, number] | null) {
    if (this.still) return
    this.pointer = at
    this.stirred = true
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

  private tick = (_time: number, deltaMs: number) => {
    const dt = Math.min(deltaMs / 1000, 0.05)
    this.t += dt
    this.sinceDraw += dt
    if (this.stirred) this.push(dt)
    // twinkling's slow, and sparks and pushing aren't
    if (this.sinceDraw < (this.stirred ? 0 : this.arrivals.size ? 1 / 30 : 1 / 12) - 0.004) return
    this.sinceDraw = 0
    this.draw()
  }

  /** Move every star toward where the pointer leaves room for it */
  private push(dt: number) {
    const { pointer } = this
    this.stirred = false
    for (const s of this.placed.values()) {
      let toX = 0
      let toY = 0
      if (pointer) {
        const x = s.x * CELL - pointer[0]
        const y = s.y * CELL - pointer[1]
        const away = Math.hypot(x, y) || 1
        if (away < REACH) {
          const by = (PUSH * (1 - away / REACH)) / away
          toX = x * by
          toY = y * by
        }
      }
      if (!toX && !toY && !s.dx && !s.dy) continue
      s.vx += ((toX - s.dx) * SPRING - s.vx * DRAG) * dt
      s.vy += ((toY - s.dy) * SPRING - s.vy * DRAG) * dt
      s.dx += s.vx * dt
      s.dy += s.vy * dt
      const rest = Math.abs(toX - s.dx) + Math.abs(toY - s.dy) < 0.3 && Math.abs(s.vx) + Math.abs(s.vy) < 2
      if (rest) {
        s.dx = toX
        s.dy = toY
        s.vx = s.vy = 0
      } else this.stirred = true
    }
  }

  private place(i: number) {
    const { width, horizon, moonX, cell } = this.view!
    const s = star(i)
    let x = s.u * width
    let y = TOP + s.v * (horizon - TOP)
    // none on the moon's face: they're moved out past its glow
    const clear = MOON_R * cell * 1.5
    const away = Math.hypot(x - moonX, y - this.moonY) || 1
    if (away < clear) {
      x = moonX + ((x - moonX) / away) * (clear + away)
      y = this.moonY + ((y - this.moonY) / away) * (clear + away)
    }
    // dimmer low down, in the haze
    const alpha = s.alpha * clamp((horizon - y) / 110, 0.35, 1)
    const placed = { ...s, alpha, x: Math.round(x / CELL), y: Math.round(y / CELL), dx: 0, dy: 0, vx: 0, vy: 0 }
    this.placed.set(i, placed)
    return placed
  }

  private dot(x: number, y: number, color: string, alpha: number, size = 1) {
    this.ctx.globalAlpha = clamp(alpha, 0, 1)
    this.ctx.fillStyle = color
    this.ctx.fillRect(Math.round(x), Math.round(y), size, size)
  }

  /** Points on a star, `reach` cells long */
  private points(x: number, y: number, color: string, reach: number, alpha: number) {
    for (let k = 1; k <= reach; k++)
      for (const [dx, dy] of [[k, 0], [-k, 0], [0, k], [0, -k]]) this.dot(x + dx, y + dy, color, alpha / k)
  }

  private draw() {
    const { ctx, canvas, count, t } = this
    ctx.globalAlpha = 1
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    if (!this.view || count === null) return
    for (let i = Math.max(0, count - this.max); i < count; i++) {
      const s = this.placed.get(i) ?? this.place(i)
      const x = s.x + s.dx / CELL
      const y = s.y + s.dy / CELL
      const arrival = this.still ? undefined : this.arrivals.get(i)
      let here = 1
      if (arrival) {
        const age = t - arrival.at
        const flash = arrival.from ? (age - RISE) / FLASH : age / FLASH
        if (flash >= 1) this.arrivals.delete(i)
        if (arrival.from && flash < 0) {
          if (age > 0) this.spark(s, arrival.from, age / RISE)
          continue
        }
        if (arrival.from) this.points(x, y, s.color, flash < 0.35 ? 3 : flash < 0.7 ? 2 : 1, 0.9 * (1 - flash))
        else here = clamp(flash, 0, 1)
      }
      const shine = s.twinkle && !this.still ? 0.62 + 0.38 * Math.sin(t * s.twinkle + s.phase) : 1
      this.dot(x, y, s.color, s.alpha * shine * here)
      if (s.bright) this.points(x, y, s.color, 1, 0.38 * shine * here)
    }
  }

  /** On its way up from the pond, `p` of the way there, with a short tail */
  private spark(to: Placed, from: [number, number], p: number) {
    for (let k = 4; k >= 0; k--) {
      const at = p - k * 0.022
      if (at < 0) continue
      const eased = 1 - (1 - at) ** 2.4
      const x = from[0] / CELL + (to.x - from[0] / CELL) * eased + Math.sin(at * 7) * 5 * (1 - at)
      const y = from[1] / CELL + (to.y - from[1] / CELL) * eased
      this.dot(x, y, k ? BREAD : '#fff3d6', (1 - k / 5) * 0.9, k ? 1 : 2)
    }
  }
}
