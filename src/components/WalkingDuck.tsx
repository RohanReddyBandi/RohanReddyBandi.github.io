import gsap from 'gsap'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import santaUrl from '../assets/duck-santa.svg'
import duckUrl from '../assets/duck.svg'
import { crumbs } from '../lib/crumbs'
import { quack } from '../lib/duckSounds'
import { reducedMotion } from '../lib/motion'
import { pageReady } from '../lib/sequence'

// Easter egg: Ducky waddles along the bottom edge now and then. Click it and
// it quacks, bursts into breadcrumbs, and hurries off. In December it's the
// Santa duck from Duck Days. ?duck in the URL summons it at once.

const FIRST = [18000, 40000] // ms after the page is ready
const AGAIN = [60000, 120000]
const MAX_VISITS = 3
const CROSSING_S = 11
const DASH = 2.6 // times faster, once clicked
const EDGE = 10 // px its words keep from the sides of the screen

const plain = { img: duckUrl, says: 'Quack!', label: 'A duck. Press to say hello.' }
const santa = { img: santaUrl, says: 'Merry Christmas!', label: 'A duck in a Santa hat. Press to say hello.' }

const between = ([a, b]: number[]) => a + Math.random() * (b - a)

export default function WalkingDuck() {
  const root = useRef<HTMLButtonElement>(null)
  const bird = useRef<HTMLSpanElement>(null)
  const words = useRef<HTMLSpanElement>(null)
  const walk = useRef<gsap.core.Tween | null>(null)
  const [walking, setWalking] = useState(false)
  const [said, setSaid] = useState(false)
  const [duck] = useState(() => (new Date().getMonth() === 11 ? santa : plain))

  // Schedule visits
  useEffect(() => {
    if (reducedMotion.matches) return
    let live = true
    let timer = 0
    let visits = 0
    const summon = new URLSearchParams(location.search).has('duck')
    const next = (wait: number) => {
      timer = window.setTimeout(() => {
        if (document.hidden) return next(5000) // wait until someone's looking
        visits++
        setWalking(true)
      }, wait)
    }
    pageReady.then(() => live && next(summon ? 1500 : between(FIRST)))
    const onDone = () => {
      if (visits < MAX_VISITS) next(between(AGAIN))
    }
    window.addEventListener('duck:gone', onDone)
    return () => {
      live = false
      clearTimeout(timer)
      window.removeEventListener('duck:gone', onDone)
    }
  }, [])

  // One crossing, right to left (the duck faces left), with a waddle.
  // Layout effect so it's placed off-screen before its first paint.
  useLayoutEffect(() => {
    if (!walking) return
    const el = root.current!
    const ctx = gsap.context(() => {
      const width = el.offsetWidth
      gsap.fromTo(bird.current, { rotation: -7 }, { rotation: 7, duration: 0.2, ease: 'sine.inOut', yoyo: true, repeat: -1 })
      gsap.to(bird.current, { y: -3, duration: 0.1, ease: 'sine.inOut', yoyo: true, repeat: -1 })
      walk.current = gsap.fromTo(
        el,
        { x: window.innerWidth + width },
        {
          x: -width * 1.5,
          duration: CROSSING_S,
          ease: 'none',
          onComplete: () => {
            setWalking(false)
            setSaid(false)
            window.dispatchEvent(new Event('duck:gone'))
          },
        },
      )
    }, el)
    return () => ctx.revert()
  }, [walking])

  const onClick = () => {
    // slide the words along if they'd run off the side of the screen
    const w = words.current!
    w.style.setProperty('--shift', '0px')
    const { left, right } = w.getBoundingClientRect()
    const shift = Math.max(EDGE - left, Math.min(0, window.innerWidth - EDGE - right))
    w.style.setProperty('--shift', `${shift}px`)

    const r = bird.current!.getBoundingClientRect()
    quack()
    crumbs(r.left + r.width / 2, r.top + r.height / 3)
    setSaid(true)
    gsap.fromTo(bird.current, { scale: 1 }, { scale: 1.25, duration: 0.12, yoyo: true, repeat: 1, ease: 'power2.out' })
    walk.current?.timeScale(DASH) // startled: off it goes
  }

  if (!walking) return null

  return (
    <button ref={root} type="button" className="walking-duck" onClick={onClick} aria-label={duck.label}>
      <span ref={words} className={`duck-says ${said ? 'is-shown' : ''}`} aria-hidden="true">
        {duck.says}
      </span>
      <span ref={bird} className="walking-duck__bird">
        <img src={duck.img} alt="" width={38} height={32} />
      </span>
    </button>
  )
}
