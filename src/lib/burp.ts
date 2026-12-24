import burpUrl from '../assets/burp.mp3'
import { wakeAudio } from './duckSounds'

// The duck's burp, from a recording (src/assets/burp.mp3). To change it, swap
// the file: silence at either end is skipped, so the duck's mouth stays in
// time with it.

const VOLUME = 1.35 // the recording's a little quiet
const QUIET = 0.004

type Sound = { buffer: AudioBuffer; from: number; seconds: number }
let sound: Sound | null = null
let loading = false

/** Fetch it ahead of time, so it's ready by the first mouthful */
export async function loadBurp() {
  if (loading) return
  loading = true
  try {
    const file = await (await fetch(burpUrl)).arrayBuffer()
    // decoding doesn't need a click the way playing does
    const buffer = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(file)
    const data = buffer.getChannelData(0)
    const loud = (v: number) => Math.abs(v) > QUIET
    const from = Math.max(0, data.findIndex(loud) / buffer.sampleRate - 0.005)
    const to = data.findLastIndex(loud) / buffer.sampleRate + 0.02
    sound = { buffer, from, seconds: to - from }
  } catch {
    loading = false // a silent burp; it can try again next time
  }
}

let last: AudioBufferSourceNode | null = null

/** Burp out loud, cutting off any burp still going. Returns its length in
 *  seconds. */
export function burp() {
  const ctx = wakeAudio()
  if (!sound) loadBurp()
  if (!ctx || !sound) return 0.4
  const { buffer, from, seconds } = sound
  last?.stop()
  last = ctx.createBufferSource()
  last.buffer = buffer
  const volume = ctx.createGain()
  volume.gain.value = VOLUME
  last.connect(volume).connect(ctx.destination)
  last.start(0, from, seconds)
  return seconds
}
