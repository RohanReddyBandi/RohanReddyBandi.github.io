import { wakeAudio } from './duckSounds'

// A big, goofy cartoon burp: "bwuuUUUOOOORRRP". No audio files.
//
//   sawtooth ─┐
//             ├─ flutter ─ three formants ─┐
//   noise ────┘                            ├─ distortion ─ loudness ─ out
//   the "buh" ─────────────────────────────┘
//
// The flutter is what makes it a burp: the throat flaps open and shut a couple
// of dozen times a second, never evenly. The formants are the mouth going
// uh, oh, ah, then closing on "rp". Every play comes out a little different.

export type BurpTuning = {
  /** seconds */
  duration: number
  /** of the sawtooth, Hz */
  pitch: number
  /** flaps a second */
  flutter: number
  /** 0–1 */
  wetness: number
}

export const BURP: Readonly<BurpTuning> = { duration: 0.55, pitch: 95, flutter: 27, wetness: 0.35 }

/** What the duck burps with. The tuner (?burp in the URL) changes it live. */
export const tuning: BurpTuning = { ...BURP }

const VOLUME = 0.2
const RES = 2000 // curve points a second

const between = (a: number, b: number) => a + Math.random() * (b - a)
const about = (v: number, by: number) => v * between(1 - by, 1 + by)

/** A line eased through [when, value] points, when running 0–1 */
function track(points: [number, number][]) {
  return (t: number) => {
    const i = points.findIndex(([at]) => at >= t)
    if (i < 1) return points[i === 0 ? 0 : points.length - 1][1]
    const [t0, a] = points[i - 1]
    const [t1, b] = points[i]
    const u = (t - t0) / (t1 - t0)
    return a + (b - a) * u * u * (3 - 2 * u)
  }
}

// a pop, a dip, the swell, then a stumble before the "rp"
const loudness = track([[0, 0], [0.012, 0.9], [0.045, 0.7], [0.085, 0.26], [0.2, 0.5], [0.52, 1], [0.74, 0.95], [0.88, 0.55], [0.905, 0.2], [0.935, 0.68], [0.978, 0.5], [1, 0]])
const pitchBend = track([[0, 0.82], [0.1, 0.92], [0.46, 1.17], [0.68, 1.02], [0.9, 0.7], [1, 0.58]])
const flutterSpeed = track([[0, 1.15], [0.5, 1.1], [0.78, 0.85], [1, 0.5]])

// The mouth:       closed    uh         uh           oh           AH            or           r            p
const FORMANTS = [
  { path: track([[0, 310], [0.1, 500], [0.26, 540], [0.42, 470], [0.62, 860], [0.78, 620], [0.92, 440], [1, 290]]), q: 4.5, gain: 1 },
  { path: track([[0, 640], [0.1, 980], [0.26, 1060], [0.42, 790], [0.62, 1300], [0.78, 1040], [0.92, 960], [1, 680]]), q: 6, gain: 0.95 },
  { path: track([[0, 2100], [0.1, 2300], [0.26, 2350], [0.42, 2250], [0.62, 2600], [0.78, 1950], [0.92, 1550], [1, 1650]]), q: 7, gain: 0.6 },
]

/** The flapping, and how it nudges the pitch. Each flap snaps open and sags
 *  shut, with its own length, strength and pitch, so it never settles into
 *  a motor. */
function flaps(seconds: number, speed: number) {
  const n = Math.max(2, Math.ceil(seconds * RES))
  const open = new Float32Array(n)
  const nudge = new Float32Array(n)
  let from = 0
  let length = 0
  let strength = 1
  let off = 0
  for (let i = 0; i < n; i++) {
    const s = i / RES
    if (s >= from + length) {
      from = s
      length = between(0.6, 1.4) / (speed * flutterSpeed(s / seconds))
      if (Math.random() < 0.14) length *= 1.5 // one sticks
      strength = between(0.55, 1)
      off = between(-0.08, 0.08)
    }
    const p = (s - from) / length
    open[i] = 0.07 + 0.93 * strength * (p < 0.16 ? p / 0.16 : Math.exp((0.16 - p) * 2.9))
    nudge[i] = 1 + off + 0.07 * (0.5 - p)
  }
  return { open, nudge }
}

const throat = new Float32Array(1025).map((_, i) => {
  const x = i / 512 - 1
  return Math.tanh(x * 2.4 + 0.18) - Math.tanh(0.18) // lopsided, so it growls
})

/** Build one burp in any audio context. Returns how long it runs. */
export function playBurp(ctx: BaseAudioContext, wanted: BurpTuning) {
  const seconds = about(wanted.duration, 0.05)
  const pitch = about(wanted.pitch, 0.07)
  const wet = Math.min(1, about(wanted.wetness, 0.15))
  const at = ctx.currentTime + 0.02
  const { open, nudge } = flaps(seconds, about(wanted.flutter, 0.08))
  const n = open.length
  const curve = (param: AudioParam, value: (t: number, i: number) => number) =>
    param.setValueCurveAtTime(Float32Array.from({ length: n }, (_, i) => value(i / (n - 1), i)), at, seconds)
  const gain = (value: number) => {
    const node = ctx.createGain()
    node.gain.value = value
    return node
  }
  const filter = (type: BiquadFilterType, frequency: number, q = 0.7) => {
    const node = ctx.createBiquadFilter()
    node.type = type
    node.frequency.value = frequency
    node.Q.value = q
    return node
  }

  // end of the line first: distortion, loudness, out
  const grit = ctx.createWaveShaper()
  grit.curve = throat
  grit.oversample = '2x'
  const swell = gain(0)
  curve(swell.gain, loudness)
  const out = gain(VOLUME)
  grit.connect(filter('highpass', 55)).connect(swell).connect(out).connect(ctx.destination)

  // the flutter
  const flutter = gain(0)
  curve(flutter.gain, (_, i) => open[i])

  // the mouth
  for (const { path, q, gain: loud } of FORMANTS) {
    const formant = filter('bandpass', 500, q)
    const lean = between(0.95, 1.05)
    curve(formant.frequency, (t) => path(t) * lean)
    flutter.connect(formant).connect(gain(loud * 4.4)).connect(grit)
  }
  // and some chest under it
  flutter.connect(filter('lowpass', 210)).connect(gain(0.3)).connect(grit)

  // the growl
  const growl = ctx.createOscillator()
  growl.type = 'sawtooth'
  curve(growl.frequency, (t, i) => pitch * pitchBend(t) * nudge[i])
  growl.connect(gain(0.8)).connect(flutter)

  // the wet
  const hiss = ctx.createBufferSource()
  hiss.buffer = noise(ctx, seconds + 0.1)
  const spit = gain(0)
  curve(spit.gain, (_, i) => wet * 1.7 * open[i])
  hiss.connect(filter('lowpass', 1500)).connect(spit).connect(flutter)

  // "buh"
  const buh = ctx.createOscillator()
  buh.type = 'triangle'
  buh.frequency.setValueAtTime(pitch * 2, at)
  buh.frequency.exponentialRampToValueAtTime(pitch * 0.75, at + 0.075)
  const thump = gain(0)
  thump.gain.setValueAtTime(0.8, at)
  thump.gain.exponentialRampToValueAtTime(0.001, at + 0.085)
  buh.connect(thump).connect(grit)
  const puff = gain(0)
  puff.gain.setValueAtTime(0.9, at)
  puff.gain.exponentialRampToValueAtTime(0.001, at + 0.045)
  hiss.connect(filter('lowpass', 620)).connect(puff).connect(grit)

  // the lips closing on the "p"
  const lips = gain(0)
  lips.gain.setValueAtTime(0, at)
  lips.gain.setValueAtTime(0.5, at + seconds)
  lips.gain.exponentialRampToValueAtTime(0.001, at + seconds + 0.03)
  hiss.connect(filter('lowpass', 750)).connect(lips).connect(out)

  growl.start(at)
  growl.stop(at + seconds)
  buh.start(at)
  buh.stop(at + 0.1)
  hiss.start(at)
  hiss.stop(at + seconds + 0.04)
  return { seconds, stop: () => out.gain.setTargetAtTime(0, ctx.currentTime, 0.01) }
}

function noise(ctx: BaseAudioContext, seconds: number) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return buffer
}

let last: ReturnType<typeof playBurp> | null = null

/** Burp out loud, cutting off any burp still going. A bigger meal makes for a
 *  longer one. Returns its length in seconds. */
export function burp(meal = 1) {
  const wanted = { ...tuning, duration: tuning.duration * (1 + 0.12 * (meal - 1)) }
  const ctx = wakeAudio()
  if (!ctx) return wanted.duration
  last?.stop()
  last = playBurp(ctx, wanted)
  return last.seconds
}
