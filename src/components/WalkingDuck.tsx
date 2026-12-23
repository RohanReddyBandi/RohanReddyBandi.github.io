import gsap from 'gsap'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import santaUrl from '../assets/duck-santa.svg'
import duckUrl from '../assets/duck.svg'
import { quack } from '../lib/duckSounds'
import { reducedMotion } from '../lib/motion'
import { pageReady } from '../lib/sequence'

// Easter egg: Ducky waddles along the bottom edge now and then. Click it and
// it stops to say something, then hurries off. In December it wears the Santa
// hat from Duck Days. ?duck in the URL summons it at once.

const FIRST = [18000, 40000] // ms after the page is ready
const AGAIN = [60000, 120000]
const MAX_VISITS = 3
const CROSSING_S = 11
const STOP_S = 2.2
const EDGE = 10 // px the speech bubble keeps from the sides of the screen

const plain = { img: duckUrl, says: 'Quack!', label: 'A duck. Press to say hello.' }
const santa = { img: santaUrl, says: 'Merry Christmas!', label: 'A duck in a Santa hat. Press to say hello.' }

const between = ([a, b]: number[]) => a + Math.random() * (b - a)

export default function WalkingDuck() {
  const root = useRef<HTMLButtonElement>(null)
  const bird = useRef<HTMLSpanElement>(null)
  const bubble = useRef<HTMLSpanElement>(null)
  const greet = useRef<() => void>(() => {})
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
    let going: gsap.core.Tween | undefined
    const ctx = gsap.context(() => {
      const width = el.offsetWidth
      const waddle = gsap
        .timeline()
        .fromTo(bird.current, { rotation: -7 }, { rotation: 7, duration: 0.2, ease: 'sine.inOut', yoyo: true, repeat: -1 }, 0)
        .to(bird.current, { y: -3, duration: 0.1, ease: 'sine.inOut', yoyo: true, repeat: -1 }, 0)
      const walk = gsap.fromTo(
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
      greet.current = () => {
        walk.pause()
        waddle.pause()
        gsap.fromTo(bird.current, { scale: 1, rotation: 0 }, { scale: 1.2, duration: 0.12, yoyo: true, repeat: 1, ease: 'power2.out' })
        going?.kill()
        going = gsap.delayedCall(STOP_S, () => {
          waddle.play()
          walk.timeScale(2).play()
        })
      }
    }, el)
    return () => {
      going?.kill()
      ctx.revert()
    }
  }, [walking])

  const onClick = () => {
    // slide the bubble along if it would run off the side of the screen
    const b = bubble.current!
    b.style.setProperty('--shift', '0px')
    const { left, right } = b.getBoundingClientRect()
    const shift = Math.max(EDGE - left, Math.min(0, window.innerWidth - EDGE - right))
    b.style.setProperty('--shift', `${shift}px`)
    quack()
    setSaid(true)
    greet.current()
  }

  if (!walking) return null

  return (
    <button ref={root} type="button" className="walking-duck" onClick={onClick} aria-label={duck.label}>
      <span ref={bubble} className={`duck-says ${said ? 'is-shown' : ''}`} aria-hidden="true">
        {duck.says}
      </span>
      <span ref={bird} className="walking-duck__bird">
        <img src={duck.img} alt="" width={38} height={32} />
      </span>
    </button>
  )
}
