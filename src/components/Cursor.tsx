import gsap from 'gsap'
import { useEffect, useRef } from 'react'
import { finePointer, reducedMotion } from '../lib/motion'
import { Smoke } from '../lib/smoke'

// Behind the system cursor, a faint wisp of smoke that's gone almost as soon
// as you stop (lib/smoke.ts). Over elements tagged data-cursor="open", a
// small tag says so. The system cursor itself is never replaced: a page-drawn
// one only moves when the page draws a frame, so it lags behind the mouse.
// Mouse/trackpad with motion allowed only.

const LABELS: Record<string, string> = { open: 'Open ↗' }
const TAG_OFFSET = { x: 16, y: 20 }

export default function Cursor() {
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const tag = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!finePointer.matches || reducedMotion.matches) return
    const html = document.documentElement
    const el = root.current!
    el.classList.add('is-on')

    const smoke = Smoke.create(canvas.current!)
    const resize = () => smoke?.resize()
    window.addEventListener('resize', resize)

    const tagX = gsap.quickSetter(tag.current, 'x', 'px')
    const tagY = gsap.quickSetter(tag.current, 'y', 'px')

    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      smoke?.move(e.clientX, e.clientY)
      el.classList.add('is-visible')
      tagX(e.clientX + TAG_OFFSET.x)
      tagY(e.clientY + TAG_OFFSET.y)
    }
    const over = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const words = LABELS[(e.target as Element).closest<HTMLElement>('[data-cursor]')?.dataset.cursor ?? '']
      if (words) tag.current!.textContent = words
      tag.current!.classList.toggle('is-shown', Boolean(words))
    }
    const hide = () => {
      el.classList.remove('is-visible')
      smoke?.lift()
    }

    document.addEventListener('pointermove', move, { passive: true })
    document.addEventListener('pointerover', over)
    html.addEventListener('mouseleave', hide)
    return () => {
      document.removeEventListener('pointermove', move)
      document.removeEventListener('pointerover', over)
      html.removeEventListener('mouseleave', hide)
      window.removeEventListener('resize', resize)
      smoke?.destroy()
      el.classList.remove('is-on')
    }
  }, [])

  return (
    <div ref={root} className="cursor" aria-hidden="true">
      <canvas ref={canvas} className="cursor__smoke" />
      <span ref={tag} className="cursor__tag label" />
    </div>
  )
}
