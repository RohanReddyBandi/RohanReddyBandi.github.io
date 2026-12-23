// The duck's two noises, synthesized so there are no audio files. They only
// ever follow a click, so the site makes no sound unless someone asks for it.

let audio: AudioContext | null = null

/** Browsers only let sound start from a click. Call this in one, and noises
 *  can follow a little later. */
export function wakeAudio() {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') audio.resume().catch(() => {})
  } catch {
    // no Web Audio: a silent duck is still a duck
  }
  return audio
}

/** Two nasal blips: sawtooth through a bandpass, pitch falling */
export function quack() {
  const ctx = wakeAudio()
  if (!ctx) return
  const t = ctx.currentTime
  const blips: [number, number][] = [
    [0, 0.12],
    [0.16, 0.15],
  ]
  for (const [start, length] of blips) {
    const osc = ctx.createOscillator()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(560, t + start)
    osc.frequency.exponentialRampToValueAtTime(280, t + start + length)

    const nasal = ctx.createBiquadFilter()
    nasal.type = 'bandpass'
    nasal.frequency.value = 1150
    nasal.Q.value = 2.5

    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, t + start)
    gain.gain.exponentialRampToValueAtTime(0.16, t + start + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + start + length)

    osc.connect(nasal).connect(gain).connect(ctx.destination)
    osc.start(t + start)
    osc.stop(t + start + length + 0.02)
  }
}

/** The burp itself, sample by sample, the way a real one works: gas flapping
 *  the throat open in uneven little pulses, ringing through a mouth that opens
 *  and closes ("uh-ah-uh"), and sputtering out as the pressure drops. */
export function burpSamples(rate: number, seconds: number) {
  const n = Math.round(rate * seconds)
  const out = new Float32Array(n)
  const mix = (a: number, b: number, t: number) => a + (b - a) * t
  const wild = (by: number) => 1 + (Math.random() * 2 - 1) * by

  // where the mouth rings (Hz): closed, open; then how sharply, and how loud
  const formants = [
    { shut: 390, open: 690, width: 95, gain: 1, a: 0, b: 0 },
    { shut: 820, open: 1180, width: 130, gain: 0.8, a: 0, b: 0 },
    { shut: 2250, open: 2500, width: 260, gain: 0.32, a: 0, b: 0 },
    { shut: 3300, open: 3500, width: 380, gain: 0.12, a: 0, b: 0 },
  ]

  let phase = 0
  let pitch = 60
  let push = 1 // how hard this pulse is
  let gurgle = 1 // slow wobble in the pressure
  let before = 0
  let power = 0
  for (let i = 0; i < n; i++) {
    const t = i / n
    phase += pitch / rate
    if (phase >= 1) {
      phase -= 1
      // up quickly, then slower and slower until you can hear each flap
      const base = t < 0.22 ? mix(58, 92, t / 0.22) : mix(92, 34, ((t - 0.22) / 0.78) ** 1.3)
      pitch = base * wild(0.2) * (Math.random() < 0.14 ? 0.55 : 1)
      push = wild(0.38)
      gurgle += (wild(0.45) - gurgle) * 0.35
    }
    // each flap swells and snaps shut; the snap is what rings the mouth
    const open = phase / 0.62
    const flap = open < 1 ? Math.sin(Math.PI * 0.5 * open) * open * open : 0
    const wet = (Math.random() * 2 - 1) * (open < 1 ? 0.3 : 0.05)
    const now = (flap + wet * 0.35) * push * gurgle
    const air = now - before * 0.98 // what gets out is the change in flow
    before = now

    const mouth = Math.sin(Math.PI * Math.min(1, t * 1.25) ** 0.8) ** 0.7 || 0
    let v = 0
    for (const f of formants) {
      const r = Math.exp((-Math.PI * f.width) / rate)
      const w = (2 * Math.PI * mix(f.shut, f.open, mouth)) / rate
      const y = (1 - r) * Math.sin(w) * air + 2 * r * Math.cos(w) * f.a - r * r * f.b
      f.b = f.a
      f.a = y
      v += y * f.gain
    }
    out[i] = v
    power += v * v
  }
  // even it out, round off the hardest snaps, and ease in and out
  const level = Math.sqrt(power / n) || 1
  for (let i = 0; i < n; i++) {
    const swell = Math.min(1, (i / rate) * 55) * Math.min(1, (1 - i / n) * 5) ** 0.8
    out[i] = Math.tanh((out[i] / level) * 0.45) * swell * 0.15
  }
  return out
}

export function burp(seconds: number) {
  const ctx = audio
  if (!ctx) return
  const samples = burpSamples(ctx.sampleRate, seconds)
  const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate)
  buffer.copyToChannel(samples, 0)
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.connect(ctx.destination)
  source.start()
}
