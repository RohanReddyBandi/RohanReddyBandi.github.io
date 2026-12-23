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

/** A low, rattling buzz shaped by a mouth opening and closing */
export function burp(seconds: number, ctx: BaseAudioContext | null = audio) {
  if (!ctx) return
  const t = ctx.currentTime
  const end = t + seconds

  const throat = ctx.createOscillator()
  throat.type = 'sawtooth'
  throat.frequency.setValueAtTime(88, t)
  throat.frequency.linearRampToValueAtTime(122, t + seconds * 0.3)
  throat.frequency.linearRampToValueAtTime(66, end)

  // the rattle
  const flutter = ctx.createOscillator()
  flutter.type = 'triangle'
  flutter.frequency.setValueAtTime(31, t)
  flutter.frequency.linearRampToValueAtTime(19, end)
  const depth = ctx.createGain()
  depth.gain.value = 26
  flutter.connect(depth).connect(throat.frequency)

  const mouth = ctx.createBiquadFilter()
  mouth.type = 'lowpass'
  mouth.Q.value = 5
  mouth.frequency.setValueAtTime(320, t)
  mouth.frequency.linearRampToValueAtTime(780, t + seconds * 0.35)
  mouth.frequency.linearRampToValueAtTime(300, end)

  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(0.13, t + 0.03)
  gain.gain.setValueAtTime(0.13, t + seconds * 0.6)
  gain.gain.exponentialRampToValueAtTime(0.0001, end)

  throat.connect(mouth).connect(gain).connect(ctx.destination)
  for (const osc of [throat, flutter]) {
    osc.start(t)
    osc.stop(end + 0.02)
  }
}
