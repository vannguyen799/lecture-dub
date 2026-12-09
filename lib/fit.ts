/** Pure placement of dub clips on the video timeline (used by the CLI, unit-tested). */
import type { Segment } from './types'

export const MAX_TEMPO = 1.3
export const GAP = 0.05

export interface Placement {
  seg: number
  t0: number
  /** atempo factor applied to the raw clip (1 = untouched). */
  tempo: number
  /** Duration after tempo. */
  dur: number
}

/**
 * Each clip starts at its segment start (or right after the previous clip if that one overran).
 * If the raw clip is longer than the room before the next segment, speed it up — at most MAX_TEMPO;
 * beyond that the clip overruns and pushes the next one (reported by `validate` as drift).
 */
export function placeClips(
  segments: readonly Pick<Segment, 'id' | 'start' | 'end'>[],
  rawDur: ReadonlyMap<number, number>,
  videoDuration: number,
  maxTempo = MAX_TEMPO,
): Placement[] {
  const out: Placement[] = []
  let prevEnd = -Infinity
  const segs = [...segments].sort((a, b) => a.start - b.start)
  segs.forEach((s, i) => {
    const d = rawDur.get(s.id)
    if (d === undefined) return
    const slotEnd = i + 1 < segs.length ? segs[i + 1].start : videoDuration
    const t0 = Math.max(s.start, prevEnd + GAP)
    const room = Math.max(0.2, slotEnd - t0 - GAP)
    const tempo = d > room ? Math.min(maxTempo, d / room) : 1
    const dur = d / tempo
    out.push({ seg: s.id, t0: round3(t0), tempo: round3(tempo), dur: round3(dur) })
    prevEnd = t0 + dur
  })
  return out
}

export const round3 = (x: number) => Math.round(x * 1000) / 1000
