import { useState } from 'react'
import { BURP, burp, tuning, type BurpTuning } from '../lib/burp'
import './burp-tuner.css'

// A little panel for tuning the duck's burp by ear. Only loads with ?burp in
// the URL. The sliders change the burp the duck uses too, until the page is
// reloaded; to keep a setting, put it in BURP (lib/burp.ts).

const SLIDERS: { key: keyof BurpTuning; name: string; min: number; max: number; step: number; show: (v: number) => string }[] = [
  { key: 'duration', name: 'Duration', min: 0.4, max: 1.8, step: 0.05, show: (v) => `${v.toFixed(2)} s` },
  { key: 'pitch', name: 'Pitch', min: 55, max: 160, step: 1, show: (v) => `${v} Hz` },
  { key: 'flutter', name: 'Flutter', min: 10, max: 45, step: 1, show: (v) => `${v} /s` },
  { key: 'wetness', name: 'Wetness', min: 0, max: 1, step: 0.05, show: (v) => `${Math.round(v * 100)}%` },
]

export default function BurpTuner() {
  const [values, setValues] = useState<BurpTuning>({ ...tuning })
  const [copied, setCopied] = useState('')

  const set = (next: BurpTuning) => {
    Object.assign(tuning, next)
    setValues(next)
    setCopied('')
  }

  const copy = async () => {
    const text = SLIDERS.map(({ key }) => `${key} ${values[key]}`).join(', ')
    try {
      await navigator.clipboard.writeText(text)
      setCopied('Copied')
    } catch {
      setCopied(text) // no clipboard: show it to be copied by hand
    }
  }

  return (
    <section className="burp-tuner" aria-label="Burp tuner">
      {SLIDERS.map(({ key, name, min, max, step, show }) => (
        <label key={key} className="burp-tuner__row">
          <span>{name}</span>
          <output>{show(values[key])}</output>
          <input
            type="range"
            min={min}
            max={max}
            step={step}
            value={values[key]}
            onChange={(e) => set({ ...values, [key]: Number(e.target.value) })}
            // hear each change as you let go
            onPointerUp={() => burp()}
            onKeyUp={(e) => e.key.startsWith('Arrow') && burp()}
          />
        </label>
      ))}
      <div className="burp-tuner__buttons">
        <button type="button" className="burp-tuner__play" onClick={() => burp()}>
          Burp
        </button>
        <button type="button" onClick={copy}>
          Copy settings
        </button>
        <button type="button" onClick={() => set({ ...BURP })}>
          Reset
        </button>
      </div>
      <p role="status">{copied}</p>
    </section>
  )
}
