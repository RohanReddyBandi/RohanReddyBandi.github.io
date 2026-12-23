import { useEffect, useRef } from 'react'
import duckUrl from '../assets/duck.svg'
import { reducedMotion } from '../lib/motion'
import { quack } from '../lib/quack'
import { pageReady } from '../lib/sequence'
import { PondScene } from './pondScene'

// The little pond at the side of the hero (the scene itself is in
// pondScene.ts). This part wires it to the page: size, pointer, and a button
// over the duck so it can be tabbed to and pressed.

export default function Pond() {
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const duck = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const el = root.current!
    const button = duck.current!
    const scene = new PondScene(canvas.current!, button, reducedMotion.matches)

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
    pageReady.then(() => live && seen.observe(el))

    // it watches the pointer anywhere over the hero
    const hero = el.closest('section')!
    const onPoint = (e: PointerEvent) => {
      const box = canvas.current!.getBoundingClientRect()
      scene.pointerAt(e.clientX - box.left, e.clientY - box.top, e.type === 'pointerdown')
    }
    const onPress = () => {
      quack()
      scene.hop()
    }
    hero.addEventListener('pointermove', onPoint, { passive: true })
    el.addEventListener('pointerdown', onPoint)
    button.addEventListener('click', onPress)

    return () => {
      live = false
      size.disconnect()
      seen.disconnect()
      scene.stop()
      hero.removeEventListener('pointermove', onPoint)
      el.removeEventListener('pointerdown', onPoint)
      button.removeEventListener('click', onPress)
    }
  }, [])

  return (
    <div ref={root} className="pond">
      <canvas ref={canvas} className="pond__canvas" aria-hidden="true" />
      <button ref={duck} type="button" className="pond__duck" aria-label="Ducky the rubber duck. Press to quack." />
    </div>
  )
}
