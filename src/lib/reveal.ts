import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useLayoutEffect, type RefObject } from 'react'
import { reducedMotion } from './motion'

gsap.registerPlugin(ScrollTrigger)

// The one scroll-in reveal left: a section's hairline wiping across as it
// comes into view (the content itself is just there). Plays once; with
// reduced motion nothing is hidden or moved.

const START = 'top 85%'

/** Wipe an element in from the bottom edge with a clip-path. */
export function useRevealClip(ref: RefObject<HTMLElement | null>, { delay = 0, from = 'inset(100% 0% 0% 0%)' } = {}) {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || reducedMotion.matches) return
    const ctx = gsap.context(() => {
      gsap.fromTo(
        el,
        { clipPath: from },
        {
          clipPath: 'inset(0% 0% 0% 0%)',
          duration: 1.4,
          ease: 'expo.inOut',
          delay,
          scrollTrigger: { trigger: el, start: START, once: true },
        },
      )
    })
    return () => ctx.revert()
  }, [ref, delay, from])
}
