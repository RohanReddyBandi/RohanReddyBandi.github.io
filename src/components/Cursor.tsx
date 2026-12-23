import gsap from 'gsap'
import { useEffect, useRef } from 'react'
import { finePointer, reducedMotion } from '../lib/motion'

// Eight thin rings that trail the mouse, each a little slower and fainter
// than the last. Over a link or button they swell into one big ring that
// bursts into static and pulls itself together.
//
// After Codrops' sketch 015, "Custom Cursor with SVG filter 3" (MIT):
// https://github.com/codrops/codrops-sketches/tree/main/015-custom-cursor-filter-3
//
// Over elements tagged data-cursor="open", a small tag says so. The system
// cursor itself stays: a page-drawn one always lags a frame or two behind.
// Mouse/trackpad with motion allowed only, and it rests when the mouse does.

// how far each closes in on the mouse per 60th of a second, and its opacity
const RINGS: [number, number][] = [
  [0.15, 1],
  [0.13, 0.7],
  [0.115, 0.6],
  [0.1, 0.5],
  [0.085, 0.4],
  [0.07, 0.3],
  [0.055, 0.2],
  [0.04, 0.1],
]
const SMALL = 15 // radius, px
const BIG = 40 // over something to press
const BURST_S = 0.5
const FILTER = 'cursor-static'

const PRESSABLE = 'a, button'
const LABELS: Record<string, string> = { open: 'Open ↗' }
const TAG_OFFSET = { x: 34, y: 32 } // clear of the big ring

export default function Cursor() {
  const root = useRef<HTMLDivElement>(null)
  const noise = useRef<SVGFETurbulenceElement>(null)
  const tag = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!finePointer.matches || reducedMotion.matches) return
    const html = document.documentElement
    const el = root.current!
    const turbulence = noise.current!
    el.classList.add('is-on')

    const rings = [...el.querySelectorAll<SVGSVGElement>('.cursor__ring')].map((svg, i) => {
      const [speed, alpha] = RINGS[i]
      return { svg, circle: svg.querySelector('circle')!, speed, alpha, x: 0, y: 0, r: SMALL, a: alpha }
    })
    const mouse = { x: 0, y: 0 }
    let over: Element | null = null
    let visible = false
    let moving = false

    const tagX = gsap.quickSetter(tag.current, 'x', 'px')
    const tagY = gsap.quickSetter(tag.current, 'y', 'px')

    const step = (_time: number, deltaMs: number) => {
      const frames = Math.min(deltaMs, 50) / (1000 / 60)
      let left = 0 // the most anything still has to go
      for (const ring of rings) {
        const by = 1 - (1 - ring.speed) ** frames
        const dx = mouse.x - ring.x
        const dy = mouse.y - ring.y
        const dr = (over ? BIG : SMALL) - ring.r
        const da = (over ? 1 : ring.alpha) - ring.a
        ring.x += dx * by
        ring.y += dy * by
        ring.svg.style.transform = `translate3d(${ring.x.toFixed(2)}px, ${ring.y.toFixed(2)}px, 0)`
        // these repaint the ring, so only while they're changing
        if (Math.abs(dr) > 0.02) ring.circle.setAttribute('r', (ring.r += dr * by).toFixed(2))
        if (Math.abs(da) > 0.004) ring.svg.style.opacity = (ring.a += da * by).toFixed(3)
        left = Math.max(left, Math.abs(dx), Math.abs(dy), Math.abs(dr), Math.abs(da) * 30)
      }
      if (left < 0.15) rest()
    }
    const wake = () => {
      if (moving) return
      moving = true
      gsap.ticker.add(step)
    }
    const rest = () => {
      moving = false
      gsap.ticker.remove(step)
    }

    // static, thinning out until the ring is whole again
    const grain = { size: 1 }
    const burst = gsap.fromTo(
      grain,
      { size: 1 },
      {
        size: 0,
        duration: BURST_S,
        ease: 'sine.in',
        paused: true,
        immediateRender: false,
        onUpdate: () => turbulence.setAttribute('baseFrequency', grain.size.toFixed(4)),
        onComplete: () => el.classList.remove('is-static'),
      },
    )

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      mouse.x = e.clientX
      mouse.y = e.clientY
      if (!visible) {
        // start where the mouse came in, not wherever it was last
        visible = true
        for (const ring of rings) Object.assign(ring, mouse)
        el.classList.add('is-visible')
      }
      tagX(e.clientX + TAG_OFFSET.x)
      tagY(e.clientY + TAG_OFFSET.y)
      wake()
    }
    const onOver = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const target = e.target as Element
      const words = LABELS[target.closest<HTMLElement>('[data-cursor]')?.dataset.cursor ?? '']
      if (words) tag.current!.textContent = words
      tag.current!.classList.toggle('is-shown', Boolean(words))

      const now = target.closest(PRESSABLE)
      if (now === over) return
      over = now
      if (now) {
        el.classList.add('is-static')
        burst.restart()
      } else {
        burst.pause()
        el.classList.remove('is-static')
      }
      wake()
    }
    const onLeave = () => {
      visible = false
      el.classList.remove('is-visible')
    }

    document.addEventListener('pointermove', onMove, { passive: true })
    document.addEventListener('pointerover', onOver)
    html.addEventListener('mouseleave', onLeave)
    return () => {
      document.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerover', onOver)
      html.removeEventListener('mouseleave', onLeave)
      rest()
      burst.kill()
      el.classList.remove('is-on', 'is-visible', 'is-static')
    }
  }, [])

  return (
    <div ref={root} className="cursor" aria-hidden="true">
      <svg className="cursor__defs" width="0" height="0">
        <filter id={FILTER} x="-50%" y="-50%" width="200%" height="200%">
          <feTurbulence ref={noise} type="fractalNoise" baseFrequency="0" numOctaves="1" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" xChannelSelector="R" yChannelSelector="G" scale="30" />
        </filter>
      </svg>
      {RINGS.map(([speed, alpha]) => (
        <svg key={speed} className="cursor__ring" width="100" height="100" viewBox="0 0 100 100" style={{ opacity: alpha }}>
          <circle cx="50" cy="50" r={SMALL} />
        </svg>
      ))}
      <span ref={tag} className="cursor__tag label" />
    </div>
  )
}
