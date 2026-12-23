import gsap from 'gsap'
import { BREAD, CRUST } from './palette'

// A one-off burst of breadcrumbs, drawn on a throwaway full-screen canvas
// that removes itself when they've fallen.

const COUNT = 70
const LIFE = 1.7 // seconds
const FADE_FROM = 0.55 // of its life
const COLORS = [CRUST, BREAD, BREAD, '#d9a765']

export function crumbs(x: number, y: number) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const canvas = document.createElement('canvas')
  canvas.className = 'crumbs'
  canvas.width = innerWidth * dpr
  canvas.height = innerHeight * dpr
  canvas.setAttribute('aria-hidden', 'true')
  document.body.appendChild(canvas)
  const ctx = canvas.getContext('2d')!
  ctx.scale(dpr, dpr)

  const bits = Array.from({ length: COUNT }, () => {
    const angle = -Math.PI / 2 + gsap.utils.random(-1.15, 1.15)
    const speed = gsap.utils.random(5, 13)
    return {
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: gsap.utils.random([3, 4, 5, 6]),
      spin: gsap.utils.random(-0.3, 0.3),
      turn: 0,
      color: gsap.utils.random(COLORS),
    }
  })

  let age = 0
  const step = (_time: number, deltaMs: number) => {
    const f = Math.min(deltaMs, 50) / (1000 / 60) // in 60ths of a second
    age += f / 60
    if (age > LIFE) {
      gsap.ticker.remove(step)
      canvas.remove()
      return
    }
    ctx.clearRect(0, 0, innerWidth, innerHeight)
    ctx.globalAlpha = Math.min(1, (1 - age / LIFE) / (1 - FADE_FROM))
    const drag = 0.985 ** f
    for (const b of bits) {
      b.vy += 0.32 * f // gravity
      b.vx *= drag
      b.vy *= drag
      b.x += b.vx * f
      b.y += b.vy * f
      b.turn += b.spin * f
      ctx.save()
      ctx.translate(b.x, b.y)
      ctx.rotate(b.turn)
      ctx.fillStyle = b.color
      ctx.fillRect(-b.size / 2, -b.size / 2, b.size, b.size)
      ctx.restore()
    }
  }
  gsap.ticker.add(step)
}
