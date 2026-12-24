// The duck's quack, synthesized so there's no audio file (its burp is a
// recording: burp.ts). They only ever follow a click, so the site makes no sound unless
// someone asks for it.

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
