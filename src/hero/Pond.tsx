import { useEffect, useRef, useState } from 'react'
import duckUrl from '../assets/duck.svg'
import { burp, loadBurp } from '../lib/burp'
import { quack, wakeAudio } from '../lib/duckSounds'
import { reducedMotion } from '../lib/motion'
import { pageReady } from '../lib/sequence'
import { addTreat, watchTreats } from '../lib/treats'
import { PondScene } from './pondScene'
import { SkyScene } from './skyScene'
import TreatCounter from './TreatCounter'

// The little pond at the side of the hero (the scene itself is in
// pondScene.ts). This part wires it to the page: size, pointer, sounds, the
// duck's words, and a button over it so it can be tabbed to and
// pressed. Pressing the duck, or the water, drops it some bread. Under it is
// a live count of the treats everyone's fed it, and over it a sky with a star
// for each (skyScene.ts).

const PLAIN_SKY = 90 // stars, if the count can't be had
const PATIENCE = 4000 // ms to wait for it

export default function Pond() {
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const duck = useRef<HTMLButtonElement>(null)
  const words = useRef<HTMLSpanElement>(null)
  const stars = useRef<HTMLCanvasElement>(null)
  const moon = useRef<HTMLDivElement>(null)
  const sky = useRef<SkyScene>(null)
  const [treats, setTreats] = useState<number | null>(null) // null: not known, so not shown

  useEffect(() => {
    const el = root.current!
    const water = canvas.current!
    const button = duck.current!
    const says = words.current!
    const hero = el.closest('section')!
    const name = hero.querySelector('h1')!
    const night = (sky.current = new SkyScene(stars.current!, moon.current!, reducedMotion.matches))
    // news can arrive out of order, but the count only goes up
    const count = (total: number) => setTreats((n) => Math.max(n ?? 0, total))
    const treatCount = watchTreats(count)
    const scene = new PondScene(water, button, reducedMotion.matches, {
      say: (text) => {
        if (text) says.textContent = text // keep the old words while it fades
        says.classList.toggle('is-shown', text !== '')
      },
      burp,
      ate: () => {
        setTreats((n) => (n === null ? n : n + 1)) // don't wait to hear back
        addTreat(count)
      },
    })

    const img = new Image()
    img.src = duckUrl
    img
      .decode()
      .then(() => scene.setSprite(img))
      .catch(() => {})

    const size = new ResizeObserver(() => {
      scene.layout(el.clientWidth)
      const view = scene.view()
      if (!view) return
      const nameTop = name.getBoundingClientRect().top - hero.getBoundingClientRect().top
      night.layout({
        width: hero.clientWidth,
        horizon: Math.min(el.offsetTop + view.horizon, nameTop) - 8,
        bottom: el.offsetTop + el.clientHeight,
        moonX: el.offsetLeft + view.moonX,
        cell: view.cell,
      })
    })
    for (const box of [el, hero, name]) size.observe(box)

    // only run while it's on screen, and not behind the intro
    let live = true
    let plain = 0
    const seen = new IntersectionObserver(([entry]) => {
      for (const part of [scene, night]) {
        if (entry.isIntersecting) part.start()
        else part.stop()
      }
      treatCount.listen(entry.isIntersecting)
    })
    pageReady.then(() => {
      if (!live) return
      seen.observe(el)
      loadBurp()
      plain = window.setTimeout(() => night.empty && night.show(PLAIN_SKY), PATIENCE)
    })

    // it watches the pointer anywhere over the hero
    const at = (e: MouseEvent) => {
      const box = water.getBoundingClientRect()
      return [e.clientX - box.left, e.clientY - box.top] as const
    }
    const onPoint = (e: PointerEvent) => {
      const onWater = scene.pointerAt(...at(e), e.type === 'pointerdown')
      water.classList.toggle('is-water', onWater)
    }
    // and the stars get out of its way
    const onSky = (e: PointerEvent) => {
      const box = hero.getBoundingClientRect()
      night.point([e.clientX - box.left, e.clientY - box.top])
    }
    const offSky = () => night.point(null)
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
    hero.addEventListener('pointermove', onSky, { passive: true })
    hero.addEventListener('pointerdown', onSky)
    hero.addEventListener('pointerleave', offSky)
    hero.addEventListener('pointercancel', offSky)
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
      night.stop()
      clearTimeout(plain)
      treatCount.stop()
      hero.removeEventListener('pointermove', onPoint)
      hero.removeEventListener('pointermove', onSky)
      hero.removeEventListener('pointerdown', onSky)
      hero.removeEventListener('pointerleave', offSky)
      hero.removeEventListener('pointercancel', offSky)
      el.removeEventListener('pointerdown', onPoint)
      el.removeEventListener('click', onClick)
      button.removeEventListener('pointerenter', onAsk)
      button.removeEventListener('pointerleave', onLeave)
      button.removeEventListener('focus', onAsk)
      button.removeEventListener('blur', onLeave)
    }
  }, [])

  useEffect(() => {
    if (treats === null) return
    // from the duck's head, wherever it is
    const at = duck.current!.getBoundingClientRect()
    const from = root.current!.closest('section')!.getBoundingClientRect()
    sky.current!.show(treats, [at.left + at.width / 2 - from.left, at.top - from.top])
  }, [treats])

  return (
    <>
      <div className="sky" aria-hidden="true">
        <canvas ref={stars} className="sky__stars" />
        <div ref={moon} className="sky__moon">
          <canvas />
        </div>
      </div>
      <div ref={root} className="pond">
        <canvas ref={canvas} className="pond__canvas" aria-hidden="true" />
        <button ref={duck} type="button" className="pond__duck" aria-label="Ducky the rubber duck. Press to feed it.">
          <span ref={words} className="duck-says" aria-hidden="true" />
        </button>
        {treats !== null && <TreatCounter total={treats} />}
      </div>
    </>
  )
}
