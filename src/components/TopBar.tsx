import gsap from 'gsap'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { site } from '../content/site'
import { onScroll, reducedMotion } from '../lib/motion'
import { pageReady } from '../lib/sequence'
import Clock from './Clock'
import MobileMenu from './MobileMenu'
import RollLink from './RollLink'

/**
 * Fixed top bar. Transparent over the hero; once you scroll it gets a solid
 * backing, tucks away while you scroll down and comes back when you scroll up.
 * A green bar under the nav marks the section you're in, gliding from one
 * link to the next as you scroll.
 */
export default function TopBar() {
  const bar = useRef<HTMLElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuOpenRef = useRef(false)
  const navList = useRef<HTMLUListElement>(null)
  const mark = useRef<HTMLSpanElement>(null)
  const markShown = useRef(false)
  const [active, setActive] = useState(-1)

  useEffect(() => {
    menuOpenRef.current = menuOpen
  }, [menuOpen])

  useEffect(() => {
    let last = 0
    const el = bar.current!
    // Keyboard focus landing in the bar brings it back into view
    const reveal = () => (el.dataset.hidden = 'false')
    el.addEventListener('focusin', reveal)
    const stop = onScroll((y) => {
      el.dataset.scrolled = String(y > 8)
      if (Math.abs(y - last) < 6) return
      el.dataset.hidden = String(y > last && y > 160 && !menuOpenRef.current && !el.contains(document.activeElement))
      last = y
    })
    return () => {
      stop()
      el.removeEventListener('focusin', reveal)
    }
  }, [])

  // The section whose top has passed the middle of the screen (none over
  // the hero), or the last one once the page can't scroll any further
  useEffect(() => {
    const sections = site.nav.map((item) => document.querySelector<HTMLElement>(item.href))
    const update = () => {
      let i = -1
      sections.forEach((s, k) => {
        if (s && s.getBoundingClientRect().top <= innerHeight / 2) i = k
      })
      const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4
      setActive(atEnd && i >= 0 ? sections.length - 1 : i)
    }
    update()
    const stop = onScroll(update)
    window.addEventListener('resize', update)
    return () => {
      stop()
      window.removeEventListener('resize', update)
    }
  }, [])

  // Put the bar under the active link: it glides there from the last one
  // (transform only), or fades in on the spot if it was hidden
  useLayoutEffect(() => {
    const list = navList.current!
    const bar = mark.current!
    const place = () => {
      const link = list.querySelectorAll<HTMLElement>('.nav-link')[active]
      if (!link) {
        bar.style.opacity = '0'
        markShown.current = false
        return
      }
      const from = list.getBoundingClientRect().left
      const box = link.getBoundingClientRect()
      const jump = !markShown.current
      if (jump) bar.style.transition = 'opacity 0.2s'
      bar.style.transform = `translateX(${box.left - from}px) scaleX(${box.width / 100})`
      bar.style.opacity = '1'
      if (jump) {
        void bar.offsetWidth // commit the jump before the glide comes back
        bar.style.transition = ''
      }
      markShown.current = true
    }
    place()
    const resize = new ResizeObserver(place)
    resize.observe(list)
    return () => resize.disconnect()
  }, [active])

  useLayoutEffect(() => {
    if (reducedMotion.matches) return
    let cancelled = false
    const ctx = gsap.context(() => gsap.set('.topbar__item', { yPercent: -140, autoAlpha: 0 }), bar)
    pageReady.then(() => {
      if (cancelled) return
      ctx.add(() =>
        gsap.to('.topbar__item', { yPercent: 0, autoAlpha: 1, duration: 1, ease: 'expo.out', stagger: 0.05, delay: 0.9 }),
      )
    })
    return () => {
      cancelled = true
      ctx.revert()
    }
  }, [])

  return (
    <>
      <a href="#content" className="skip-link label">
        Skip to content
      </a>
      <header ref={bar} className="topbar" data-menu={menuOpen}>
        <div className="site-grid items-center py-5">
          <div className="topbar__item col-span-1 md:col-span-2">
            <a href="#top" className="topbar__logo" aria-label={`${site.name.first} ${site.name.last}, back to top`}>
              {site.initials}
            </a>
          </div>

          <Clock className="topbar__item col-span-2 justify-self-center md:col-span-4 md:col-start-3 md:justify-self-start" />

          <nav aria-label="Primary" className="hidden justify-self-end md:col-span-6 md:col-start-7 md:block">
            <ul ref={navList} className="relative flex items-center gap-6 lg:gap-8">
              {site.nav.map((item, i) => (
                <li key={item.href} className="topbar__item">
                  <RollLink
                    href={item.href}
                    className="nav-link label text-fg"
                    aria-current={active === i ? 'location' : undefined}
                  >
                    {item.label}
                  </RollLink>
                </li>
              ))}
              {__HAS_RESUME__ && (
                <li className="topbar__item">
                  <RollLink href={site.links.resume} target="_blank" rel="noopener" className="label text-accent">
                    Resume ↗
                  </RollLink>
                </li>
              )}
              <span ref={mark} className="nav-mark" aria-hidden="true" />
            </ul>
          </nav>

          <button
            ref={menuButton}
            type="button"
            className="topbar__item label col-start-4 justify-self-end py-2 text-fg md:hidden"
            aria-expanded={menuOpen}
            aria-controls="menu"
            onClick={() => setMenuOpen((o) => !o)}
          >
            {menuOpen ? 'Close' : 'Menu'}
          </button>
        </div>
      </header>
      <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)} toggle={menuButton} active={active} />
    </>
  )
}
