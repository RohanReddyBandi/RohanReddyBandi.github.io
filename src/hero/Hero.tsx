import gsap from 'gsap'
import { useLayoutEffect, useRef } from 'react'
import ScrollCue from '../components/ScrollCue'
import { site } from '../content/site'
import { reducedMotion } from '../lib/motion'
import { pageReady } from '../lib/sequence'
import './hero.css'
import Pond from './Pond'

export default function Hero() {
  const section = useRef<HTMLElement>(null)

  // Entrance: the lines rise into place, then the pond, sky and scroll cue fade in
  useLayoutEffect(() => {
    if (reducedMotion.matches) return
    let cancelled = false
    const ctx = gsap.context(() => {
      gsap.set('.reveal-line', { yPercent: 110 })
      gsap.set('.pond, .sky, .scroll-cue', { autoAlpha: 0 })
    }, section)
    pageReady.then(() => {
      if (cancelled) return
      ctx.add(() => {
        gsap
          .timeline({ defaults: { ease: 'expo.out' } })
          .to('.reveal-line', { yPercent: 0, duration: 1.1, stagger: 0.08 }, 0.1)
          .to('.pond, .sky', { autoAlpha: 1, duration: 1.2, ease: 'power2.out' }, 0.5)
          .to('.scroll-cue', { autoAlpha: 1, duration: 0.8, ease: 'power2.out' }, 0.9)
      })
    })
    return () => {
      cancelled = true
      ctx.revert()
    }
  }, [])

  return (
    <section ref={section} id="top" className="hero" aria-labelledby="hero-title">
      <Pond />

      <div className="hero__foot">
        <h1 id="hero-title" className="hero-name">
          <span className="reveal-mask">
            <span className="reveal-line">{site.name.first}</span>
          </span>{' '}
          <span className="reveal-mask">
            <span className="reveal-line">{site.name.last}</span>
          </span>
        </h1>
        <div className="hero__aside">
          <p className="hero__tagline text-lead text-muted">
            <span className="reveal-mask">
              <span className="reveal-line">{site.tagline.lead}</span>
            </span>
            <span className="reveal-mask">
              <span className="reveal-line">{site.tagline.rest}</span>
            </span>
          </p>
          <ScrollCue />
        </div>
      </div>
    </section>
  )
}
