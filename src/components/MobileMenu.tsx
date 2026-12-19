import gsap from 'gsap'
import { useEffect, useRef, type MouseEvent, type RefObject } from 'react'
import { site } from '../content/site'
import { goTo, lockScroll, reducedMotion } from '../lib/motion'

/**
 * Full-screen menu for phones. Grows out of the Menu button as a circle and
 * shrinks back into it (from wherever it is, if you change your mind
 * halfway), traps focus between the Close button and its links, and closes
 * on Escape. The section you're in is marked.
 */
export default function MobileMenu({
  open,
  onClose,
  toggle,
  active = -1,
}: {
  open: boolean
  onClose: () => void
  toggle: RefObject<HTMLButtonElement | null>
  active?: number
}) {
  const panel = useRef<HTMLDivElement>(null)
  const pending = useRef<string | null>(null)

  useEffect(() => {
    const el = panel.current!
    const links = el.querySelectorAll<HTMLElement>('.menu__link-inner')
    const still = reducedMotion.matches
    gsap.killTweensOf([el, links])

    // the circle's center (the Menu button) and a radius that covers the screen
    const b = toggle.current?.getBoundingClientRect()
    const x = b ? b.left + b.width / 2 : innerWidth - 24
    const y = b ? b.top + b.height / 2 : 24
    const r = Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)))

    if (open) {
      const wasHidden = el.hidden
      el.hidden = false
      lockScroll(true)
      el.querySelector<HTMLElement>('a')?.focus()
      if (still) return
      if (wasHidden) {
        gsap.set(el, { clipPath: `circle(0px at ${x}px ${y}px)` })
        gsap.set(links, { yPercent: 110 })
      }
      gsap.to(el, { clipPath: `circle(${r}px at ${x}px ${y}px)`, duration: 0.45, ease: 'power3.out' })
      gsap.to(links, { yPercent: 0, duration: 0.7, ease: 'expo.out', stagger: 0.05, delay: 0.1 })
      return
    }

    if (el.hidden) return
    lockScroll(false)
    // Navigate once scrolling is unlocked, while the panel wipes away
    if (pending.current) goTo(pending.current)
    else toggle.current?.focus()
    pending.current = null
    const done = () => {
      el.hidden = true
    }
    if (still) done()
    else gsap.to(el, { clipPath: `circle(0px at ${x}px ${y}px)`, duration: 0.35, ease: 'power3.inOut', onComplete: done })
  }, [open, toggle])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key !== 'Tab') return
      // Keep Tab inside: the Close button plus the menu's own links
      const stops = [toggle.current, ...panel.current!.querySelectorAll<HTMLElement>('a')].filter(Boolean) as HTMLElement[]
      const i = stops.indexOf(document.activeElement as HTMLElement)
      const next = e.shiftKey ? (i <= 0 ? stops.length - 1 : i - 1) : i === stops.length - 1 ? 0 : i + 1
      e.preventDefault()
      stops[next].focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose, toggle])

  const go = (hash: string) => (e: MouseEvent) => {
    e.preventDefault()
    pending.current = hash
    onClose()
  }

  return (
    <div id="menu" ref={panel} className="menu" role="dialog" aria-modal="true" aria-label="Menu" hidden>
      <nav aria-label="Menu" className="site-grid">
        <ul className="col-span-full">
          {site.nav.map((item, i) => (
            <li key={item.href} className="menu__item">
              <a
                href={item.href}
                onClick={go(item.href)}
                className="menu__link"
                aria-current={active === i ? 'location' : undefined}
              >
                <span className="menu__link-inner">{item.label}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="site-grid label mt-auto pb-8">
        {__HAS_RESUME__ && (
          <a href={site.links.resume} target="_blank" rel="noopener" className="col-span-2 py-3 text-accent">
            Resume ↗
          </a>
        )}
        <a
          href={site.links.github}
          target="_blank"
          rel="noopener"
          className="col-span-2 col-start-3 justify-self-end py-3 text-fg"
        >
          GitHub ↗
        </a>
      </div>
    </div>
  )
}
