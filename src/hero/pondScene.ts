import gsap from 'gsap'
import { BREAD, CRUST } from '../lib/palette'
import { drawBank, drawNearBank, drawPads, drawReeds, type Strip } from './pondBank'
import { drift, HULL, level, MOON, moonlight, pondShape, RAMP, type PondShape } from './pondShape'

// A little pond at night, with Ducky (the Duck Days duck) paddling about in
// it. Drawn one canvas pixel per cell and scaled up by CSS, so the water and
// the duck share the same small pixels and a frame costs next to nothing.
//
//  - The water is a 2D wave grid. Waves travel slower up and down than
//    sideways, which is what makes the rings look like they lie flat.
//  - Its color comes from a ramp, navy to ultramarine to aqua: lighter on the
//    far side where it catches the sky, deeper toward you. The moon's in it
//    too, and the waves bend it.
//  - The bank and what grows on it (pondBank.ts) are painted once and reused.
//  - Moving the mouse over it, or touching it, makes ripples, and the duck
//    ambles over. Hover the duck and it asks for food.
//  - Pressing the duck, or the water, drops a bit of bread. It hurries over,
//    ducks its head, chews, and burps when it's done.
//
// With reduced motion it's a still picture.

const W = 38 // sprite size
const H = 32

const STEP = 1 / 60
const FRAME = 1 / 30 // draw at 30fps: it's slow water
const WAVE_X = 0.2 // wave speed², per step
const WAVE_Y = 0.045
const KEEP = 0.985

const BEAK = 16 // cells from its middle to where it picks bread up
const DIP = 0.36 // seconds: head down and back up
const CHEW = 1.05 // from the start of the dip to the end of the chewing
const MAX_BREAD = 6
const MEAL = 3 // it burps after this many, even if there's more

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

// Its beak, open 1 or 2 rows: [x, y, width, color] over the sprite
const MOUTH = '#5e1b12'
const JAW = '#a74716'
const LINE = '#17171a'
const OPEN: [number, number, number, string][][] = [
  [],
  [[5, 15, 4, MOUTH], [4, 16, 1, LINE], [5, 16, 4, JAW], [5, 17, 5, LINE]],
  [[5, 15, 4, MOUTH], [4, 16, 1, LINE], [5, 16, 4, MOUTH], [4, 17, 1, LINE], [5, 17, 4, JAW], [9, 17, 1, LINE], [5, 18, 4, LINE]],
]

const PUFF = '#b9f2f5'

/** A bit of bread, and where the duck sits to eat it */
type Crumb = { x: number; y: number; z: number; vz: number; spotX: number; spotY: number; side: number }

const FEED_ME = 'Feed me!'
const BURP = '*burp*'

/** What the scene tells the page */
type Voice = {
  say: (text: string) => void
  /** Returns how long it'll go on, in seconds */
  burp: () => number
  /** It swallowed a bit of bread */
  ate: () => void
}

type Sprites = { look: Map<string, HTMLCanvasElement>; blink: HTMLCanvasElement }

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const rand = (a: number, b: number) => a + Math.random() * (b - a)

const stripOn =
  (ctx: CanvasRenderingContext2D): Strip =>
  (x, y, w, color, alpha = 1) => {
    ctx.globalAlpha = alpha
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, 1)
  }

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
  private bank: HTMLCanvasElement | null = null // behind the water
  private nearBank: HTMLCanvasElement | null = null // in front of it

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

  private crumbs: Crumb[] = []
  private bite: Crumb | null = null // the one it's after
  private eating = -1 // seconds into a mouthful, or -1
  private eaten = 0 // since the last burp
  private burpFrom = -Infinity
  private burpFor = 0
  private waiting = false // being hovered: it stays put and asks
  private askFrom = Infinity
  private said = ''
  private voice: Voice

  constructor(canvas: HTMLCanvasElement, hit: HTMLElement, still: boolean, voice: Voice) {
    this.voice = voice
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
    const P = width > 640 ? 4 : width > 400 ? 3 : 2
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
    const once = (paint: (pond: PondShape, strip: Strip) => void) => {
      const c = document.createElement('canvas')
      c.width = cols
      c.height = rows
      paint(pond, stripOn(c.getContext('2d')!))
      return c
    }
    this.bank = once(drawBank)
    this.nearBank = once(drawNearBank)

    d.x = across * cols
    d.y = pond.cy + 1
    d.goalX = d.x
    d.goalY = d.y
    this.crumbs = []
    this.bite = null
    this.eating = -1
    this.hit.style.width = `${W * P}px`
    this.hit.style.height = `${(HULL + 4) * P}px`
    this.draw()
  }

  /** Where things are in the pond's box, in CSS px, for the sky over it */
  view() {
    const { P, pond } = this
    return pond && { cell: P, moonX: (pond.moon.x + 0.5) * P, horizon: (pond.cy - pond.ry - 7) * P }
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

  /** The pointer moved, in CSS px from the pond's corner (it may be outside).
   *  Returns whether it's on the water. */
  pointerAt(px: number, py: number, touch = false) {
    if (this.still || !this.pond) return false
    const x = px / this.P
    const y = py / this.P
    const p = this.pointer
    const moved = this.t - p.at < 0.2 ? Math.hypot(x - p.x, y - p.y) : 0
    Object.assign(p, { x, y, at: this.t })
    if (!this.pond.inside(x, y)) return false
    this.poke(x, y, touch ? 1.6 : Math.min(0.5, moved * 0.05))
    // it comes to see, and stops a little short
    const d = this.duck
    const side = x < d.x ? 1 : -1
    if (Math.abs(x - d.x) > 24) this.send(x + side * 20, y + 2)
    return true
  }

  /** Pressed: a small hop, and bread lands in front of it */
  press() {
    if (this.still) {
      setTimeout(() => this.burp(), 500) // after the quack
      return
    }
    const d = this.duck
    if (d.hop === 0) {
      d.vhop = 34
      d.hop = 0.01
    }
    this.drop(d.x + d.facing * rand(BEAK + 4, BEAK + 12), d.y + rand(-1, 2))
  }

  /** The water was pressed, in CSS px from the pond's corner */
  feed(px: number, py: number) {
    if (this.still || !this.pond?.inside(px / this.P, py / this.P)) return
    this.drop(px / this.P, py / this.P)
  }

  /** Hovered (or not): it stays put and asks to be fed */
  wait(on: boolean) {
    this.waiting = on
    if (this.still) this.say(on ? FEED_ME : '')
  }

  /** Ask by itself, once, a moment after it's first on screen */
  askOnce() {
    this.askFrom = this.t + 3
  }

  // ---------------------------------------------------------------- physics

  /** The nearest place to (x, y) where its whole body is on the water */
  private afloat(x: number, y: number) {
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
    return { x: cx + u * lx, y: cy + 3 + v * ly }
  }

  private send(x: number, y: number) {
    const d = this.duck
    const to = this.afloat(x, y)
    d.goalX = to.x
    d.goalY = to.y
    d.restFor = rand(3, 7)
  }

  /** Drop bread near (x, y), nudged to somewhere the duck can reach */
  private drop(x: number, y: number) {
    if (this.crumbs.length >= MAX_BREAD) return
    const d = this.duck
    // it can eat from either side: whichever's nearer, and least of a nudge
    const [best] = [1, -1]
      .map((side) => {
        const spot = this.afloat(x + side * BEAK, y)
        const nudge = Math.hypot(spot.x - side * BEAK - x, spot.y - y)
        return { side, spot, cost: nudge * 4 + Math.abs(spot.x - d.x) }
      })
      .sort((a, b) => a.cost - b.cost)
    const { side, spot } = best
    this.crumbs.push({ x: spot.x - side * BEAK, y: spot.y, z: 22, vz: 0, spotX: spot.x, spotY: spot.y, side })
    this.askFrom = Infinity
  }

  private dropBread(dt: number) {
    for (const c of this.crumbs) {
      if (c.z <= 0) continue
      c.vz -= 150 * dt
      c.z += c.vz * dt
      if (c.z > 0) continue
      c.z = 0
      this.poke(c.x, c.y, 1.3)
    }
  }

  private burp() {
    if (this.still) {
      this.voice.ate()
      this.voice.burp()
      this.say(BURP)
      setTimeout(() => this.say(this.waiting ? FEED_ME : ''), 1500)
      return
    }
    this.burpFrom = this.t
    this.burpFor = this.voice.burp()
    this.eaten = 0
    const d = this.duck
    this.poke(d.x - 9, d.y, 1.1)
    this.poke(d.x + 9, d.y, 1.1)
  }

  private say(text: string) {
    if (text === this.said) return
    this.said = text
    this.voice.say(text)
  }

  private speak() {
    const { t, askFrom } = this
    const hungry = !this.crumbs.length && this.eating < 0
    const asking = this.waiting || (t > askFrom && t < askFrom + 4)
    this.say(t < this.burpFrom + this.burpFor + 0.7 ? BURP : asking && hungry ? FEED_ME : '')
  }

  /** One mouthful, from the head going down to the last chew */
  private eat(dt: number) {
    const before = this.eating
    this.eating += dt
    if (before < DIP / 2 && this.eating >= DIP / 2) {
      this.crumbs = this.crumbs.filter((c) => c !== this.bite)
      this.bite = null
      this.eaten++
      this.voice.ate()
      this.poke(this.duck.x + this.duck.facing * BEAK, this.duck.y, 0.8)
    }
    const more = this.crumbs.length > 0 && this.eaten < MEAL
    if (this.eating < (more ? 0.6 : CHEW)) return
    this.eating = -1
    if (!more) this.burp()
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
      this.dropBread(STEP)
      this.moveDuck(STEP)
    }
    if (this.sinceDraw < FRAME - 0.004) return
    this.sinceDraw = 0
    this.draw()
    this.speak()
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
    const busy = this.eating >= 0 || this.t < this.burpFrom + this.burpFor
    if (!busy && !this.bite) {
      const near = (c: Crumb) => Math.hypot(c.spotX - d.x, c.spotY - d.y)
      this.bite = this.crumbs.reduce<Crumb | null>((a, c) => (a && near(a) <= near(c) ? a : c), null)
    }
    const { bite } = this
    const dx = (bite ? bite.spotX : d.goalX) - d.x
    const dy = (bite ? bite.spotY : d.goalY) - d.y
    const far = Math.hypot(dx, dy * 2)
    if (busy || (this.waiting && !bite)) {
      d.vx *= Math.exp(-5 * dt)
      d.vy *= Math.exp(-5 * dt)
    } else if (far > 2) {
      // unhurried, unless there's bread
      const speed = bite ? Math.min(34, far * 2) : Math.min(9, far * 0.8)
      const turn = (bite ? 5 : 1.6) * dt
      d.vx += ((dx / far) * speed - d.vx) * turn
      d.vy += (((dy * 2) / far) * speed * 0.4 - d.vy) * turn
    } else {
      d.vx *= Math.exp(-1.5 * dt)
      d.vy *= Math.exp(-1.5 * dt)
      if (bite) {
        d.facing = -bite.side
        if (bite.z === 0 && d.hop === 0) this.eating = 0
      } else {
        d.restFor -= dt
        if (d.restFor <= 0) this.wander()
      }
    }
    if (this.eating >= 0) this.eat(dt)
    d.x += d.vx * dt
    d.y += d.vy * dt
    if (Math.abs(d.vx) > 1.4 && far > 2 && !busy) d.facing = Math.sign(d.vx)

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
      if (v > 1) this.poke(d.x - d.facing * 14, d.y, Math.min(v, 16) * 0.0045)
    }

    d.blinking = Math.max(0, d.blinking - dt)
    d.blinkIn -= dt
    if (d.blinkIn <= 0) {
      d.blinking = 0.13
      d.blinkIn = rand(2.5, 6)
    }
  }

  // ---------------------------------------------------------------- drawing

  /** Which way it's looking: at its food, the pointer for a while, or ahead */
  private gaze() {
    const d = this.duck
    if (d.blinking > 0 || this.t < this.burpFrom + this.burpFor) return this.sprites!.blink
    let dx = -1
    let dy = 0
    const { bite } = this
    const p = bite ? { x: bite.x, y: bite.y - bite.z } : this.pointer
    if (bite || this.t - this.pointer.at < 4) {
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
    const { cols, rows, wet, rest, moon } = pond
    const out = frame.data
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x
        const o = i * 4
        if (!wet[i]) continue
        // the slope toward you is what catches the light
        const slope = (now[i + cols] ?? 0) - (now[i - cols] ?? 0)
        const glow = Math.abs(x - moon.x) < moon.r * 3 && y >= moon.y - moon.r ? moonlight(pond, x, y, t, slope) : 0
        const shade = rest[i] + drift(x, y, t) + slope * 11 + (glow === 1 ? 2.6 : 0)
        const c = glow === 2 ? MOON : RAMP[level(shade, x, y)]
        out[o] = c[0]
        out[o + 1] = c[1]
        out[o + 2] = c[2]
        out[o + 3] = 255
      }
    ctx.putImageData(frame, 0, 0)
    const strip = stripOn(ctx)
    // the pads ride the water under them
    const bob = (x: number, y: number) => clamp(-now[y * cols + x] * 1.2, -1, 1)
    ctx.drawImage(this.bank!, 0, 0)
    drawReeds(pond, (n) => (still ? 0 : Math.sin(t * 0.8 + n * 1.9) * 1.1), strip)
    drawPads(pond, false, bob, strip)
    ctx.globalAlpha = 1
    // whatever's farther back goes first
    const line = this.duck.y
    for (const c of this.crumbs) if (c.y < line && c !== this.bite) this.drawBread(c)
    if (this.sprites) this.drawDuck()
    for (const c of this.crumbs) if (c.y >= line || c === this.bite) this.drawBread(c)
    drawPads(pond, true, bob, strip)
    ctx.globalAlpha = 1
    ctx.drawImage(this.nearBank!, 0, 0)
    this.place()
  }

  private drawBread(c: Crumb) {
    const { ctx } = this
    const x = Math.round(c.x) - 2
    // afloat, its bottom row is under and it rides the ripples
    const y = Math.round(c.y - c.z) - (c.z > 0 ? 3 : 2 + Math.round(Math.sin(this.t * 2.1 + c.x) * 0.6))
    ctx.fillStyle = CRUST
    ctx.fillRect(x + 1, y, 3, 1)
    ctx.fillRect(x, y + 1, 5, c.z > 0 ? 3 : 2)
    ctx.fillStyle = BREAD
    ctx.fillRect(x + 1, y + 1, 3, c.z > 0 ? 2 : 1)
  }

  private drawDuck() {
    const { ctx, t, still } = this
    const d = this.duck
    const sprite = this.gaze()
    const x = Math.round(d.x)
    const line = Math.round(d.y)
    const { eating } = this
    const burping = t - this.burpFrom < this.burpFor
    // head down for the bread, then little nods as it chews
    const dip = eating < 0 ? 0 : eating < DIP ? Math.round(Math.sin((eating / DIP) * Math.PI) * 5) : 0
    const chewing = eating > DIP && Math.sin(eating * 26) > 0
    // its mouth opens and closes with the sound
    const through = (t - this.burpFrom) / this.burpFor
    const open = burping ? (through > 0.22 && through < 0.82 ? 2 : 1) : chewing || (eating >= 0 && eating < DIP / 2) ? 1 : 0
    const bob = still ? 0 : Math.round(Math.sin(t * 1.7) * 0.6) - dip + (burping ? 1 : 0)
    const up = Math.round(d.hop)
    ctx.save()
    ctx.translate(x + (burping ? Math.round(Math.sin(t * 70)) : 0), 0)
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
    for (const [mx, my, w, color] of OPEN[open]) {
      if (my >= shown) continue
      ctx.fillStyle = color
      ctx.fillRect(mx - W / 2, line - HULL - bob - up + my, w, 1)
    }
    // a little puff
    const puff = (t - this.burpFrom) / 0.9
    if (puff < 1) {
      ctx.fillStyle = PUFF
      ctx.globalAlpha = 0.8 * (1 - puff)
      const px = -W / 2 + 1 - Math.round(puff * 9)
      const py = line - HULL + 14 - Math.round(puff * 7)
      ctx.fillRect(px, py, 2, 2)
      ctx.fillRect(px - 3, py - 3, 1, 1)
      ctx.fillRect(px + 2, py - 4, 1, 1)
    }
    ctx.restore()
  }

  /** Keep the (invisible) button over the duck. Only when it's moved a cell. */
  private place() {
    const d = this.duck
    // its head (and so its words) is on the side it faces
    const facing = d.facing < 0 ? 'left' : 'right'
    if (this.hit.dataset.facing !== facing) this.hit.dataset.facing = facing
    const at = `translate(${(Math.round(d.x) - W / 2) * this.P}px, ${(Math.round(d.y) - HULL) * this.P}px)`
    if (at === this.placed) return
    this.placed = at
    this.hit.style.transform = at
  }
}
