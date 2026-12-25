import { useEffect, useRef, useState } from 'react'
import Magnetic from '../components/Magnetic'
import RollLink from '../components/RollLink'
import SectionHead from '../components/SectionHead'
import { site } from '../content/site'

// The end of the page: a big "Contact me" that starts an email, then the
// resume, GitHub and LinkedIn in one short row. Plenty of people have no mail
// app set up, and for them an email link does nothing at all, so it copies the
// address too and says so.

const COPIED_FOR = 4000 // ms

const links = [
  ...(__HAS_RESUME__ ? [{ label: 'Resume (PDF)', href: site.links.resume }] : []),
  { label: 'GitHub', href: site.links.github },
  { label: 'LinkedIn', href: site.links.linkedin },
]

export default function Contact() {
  const address = useRef<HTMLSpanElement>(null)
  const [copied, setCopied] = useState(0) // how many times, so pressing again starts the wait over

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(0), COPIED_FOR)
    return () => clearTimeout(timer)
  }, [copied])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(site.email)
      setCopied((n) => n + 1)
    } catch {
      // not allowed to: select it, ready to copy by hand
      getSelection()?.selectAllChildren(address.current!)
    }
  }

  return (
    <section id="contact" className="contact" aria-labelledby="contact-title">
      <SectionHead label="Contact" id="contact-title" />
      <div className="contact__body site-grid">
        <div className="contact__main">
          <div className="contact__reveal">
            <Magnetic strength={0.2} max={8}>
              <RollLink href={`mailto:${site.email}`} className="contact__cta" onClick={copy}>
                Contact me ↗
              </RollLink>
            </Magnetic>
          </div>
          <p className="contact__reveal label mt-3 text-muted" role="status">
            <span ref={address}>{site.email}</span>
            {copied > 0 && <span className="text-accent"> copied</span>}
          </p>
        </div>
        <ul className="contact__links">
          {links.map((l) => (
            <li key={l.label} className="contact__reveal">
              <RollLink href={l.href} target="_blank" rel="noopener" className="label text-fg">
                {l.label} ↗<span className="sr-only"> (opens in a new tab)</span>
              </RollLink>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
