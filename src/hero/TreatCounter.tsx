import { useEffect, useId, useRef, useState } from 'react'

// The count under the pond, with an info icon that says what it's counting.
// Hover or tab to the icon, or tap it, to read the note. Escape, or a press
// anywhere else, puts it away.

export default function TreatCounter({ total }: { total: number }) {
  const root = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const note = useId()

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={root} className="treats" onPointerLeave={(e) => e.pointerType === 'mouse' && setOpen(false)}>
      <p>
        Treat counter:{' '}
        <span key={total} className="treats__count">
          {total.toLocaleString('en-US')}
        </span>
      </p>
      <button
        type="button"
        className="treats__info"
        aria-label="What this counts"
        aria-describedby={note}
        onPointerEnter={(e) => e.pointerType === 'mouse' && setOpen(true)}
        onFocus={(e) => e.currentTarget.matches(':focus-visible') && setOpen(true)}
        onBlur={() => setOpen(false)}
        // a tap opens and closes it; with a mouse it's already open
        onClick={(e) => setOpen((e.nativeEvent as PointerEvent).pointerType === 'touch' ? !open : true)}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="6.75" />
          <path d="M8 7.4v3.7M8 4.7v.2" />
        </svg>
      </button>
      <div className={open ? 'treats__note is-open' : 'treats__note'}>
        <p id={note} role="tooltip">
          <span>Based on everyone who’s ever fed the duck a treat.</span> <span>Each star is one of those treats.</span>
        </p>
      </div>
    </div>
  )
}
