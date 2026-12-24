import { useEffect, useRef, useState } from 'react'
import duckUrl from '../assets/duck.svg'
import { burp, loadBurp } from '../lib/burp'
import { quack, wakeAudio } from '../lib/duckSounds'
import { reducedMotion } from '../lib/motion'
import { pageReady } from '../lib/sequence'
import { addTreat, treatsFed } from '../lib/treats'
import { PondScene } from './pondScene'

// The little pond at the side of the hero (the scene itself is in
// pondScene.ts). This part wires it to the page: size, pointer, sounds, the
// duck's words, and a button over it so it can be tabbed to and
// pressed. Pressing the duck, or the water, drops it some bread. Under it is
// a count of the treats everyone's fed it.

export default function Pond() {
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const duck = useRef<HTMLButtonElement>(null)
  const words = useRef<HTMLSpanElement>(null)
  const [treats, setTreats] = useState<number | null>(null) // null: not known, so not shown

  useEffect(() => {
    const el = root.current!
    const water = canvas.current!
    const button = duck.current!
    const says = words.current!
    // answers can come back out of order, but the count only goes up
    const count = (total: number | null) => {
      if (total !== null) setTreats((n) => Math.max(n ?? 0, total))
    }
    const scene = new PondScene(water, button, reducedMotion.matches, {
      say: (text) => {
        if (text) says.textContent = text // keep the old words while it fades
        says.classList.toggle('is-shown', text !== '')
      },
      burp,
      ate: () => {
        setTreats((n) => (n === null ? n : n + 1)) // don't wait to hear back
        addTreat().then(count)
      },
    })

    const img = new Image()
    img.src = duckUrl
    img
      .decode()
      .then(() => scene.setSprite(img))
      .catch(() => {})

    const size = new ResizeObserver(() => scene.layout(el.clientWidth))
    size.observe(el)

    // only run while it's on screen, and not behind the intro
    let live = true
    const seen = new IntersectionObserver(([entry]) => (entry.isIntersecting ? scene.start() : scene.stop()))
    pageReady.then(() => {
      if (!live) return
      seen.observe(el)
      loadBurp()
      treatsFed().then(count)
    })

    // it watches the pointer anywhere over the hero
    const hero = el.closest('section')!
    const at = (e: MouseEvent) => {
      const box = water.getBoundingClientRect()
      return [e.clientX - box.left, e.clientY - box.top] as const
    }
    const onPoint = (e: PointerEvent) => {
      const onWater = scene.pointerAt(...at(e), e.type === 'pointerdown')
      water.classList.toggle('is-water', onWater)
    }
    const onClick = (e: MouseEvent) => {
      if (button.contains(e.target as Node)) {
        quack()
        scene.press()
      } else {
        wakeAudio()
        scene.feed(...at(e))
      }
    }

    // "Feed me!" on hover or keyboard focus. Nothing hovers on a touch
    // screen, so there it asks once by itself.
    const onAsk = (e: Event) => {
      if (e.type === 'focus' ? button.matches(':focus-visible') : (e as PointerEvent).pointerType !== 'touch') scene.wait(true)
    }
    const onLeave = () => scene.wait(false)
    if (matchMedia('(hover: none)').matches) scene.askOnce()

    hero.addEventListener('pointermove', onPoint, { passive: true })
    el.addEventListener('pointerdown', onPoint)
    el.addEventListener('click', onClick)
    button.addEventListener('pointerenter', onAsk)
    button.addEventListener('pointerleave', onLeave)
    button.addEventListener('focus', onAsk)
    button.addEventListener('blur', onLeave)

    return () => {
      live = false
      size.disconnect()
      seen.disconnect()
      scene.stop()
      hero.removeEventListener('pointermove', onPoint)
      el.removeEventListener('pointerdown', onPoint)
      el.removeEventListener('click', onClick)
      button.removeEventListener('pointerenter', onAsk)
      button.removeEventListener('pointerleave', onLeave)
      button.removeEventListener('focus', onAsk)
      button.removeEventListener('blur', onLeave)
    }
  }, [])

  return (
    <div ref={root} className="pond">
      <canvas ref={canvas} className="pond__canvas" aria-hidden="true" />
      <button ref={duck} type="button" className="pond__duck" aria-label="Ducky the rubber duck. Press to feed it.">
        <span ref={words} className="duck-says" aria-hidden="true" />
      </button>
      {treats !== null && (
        <p className="pond__treats">
          Treats fed to the duck:{' '}
          <span key={treats} className="pond__count">
            {treats.toLocaleString('en-US')}
          </span>
        </p>
      )}
    </div>
  )
}
