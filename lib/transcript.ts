/** Pure helpers turning word-level ASR (YouTube json3) into display cues and seed segments. */
import type { Cue, Segment } from './types'

/** [ms, word] pairs. */
export type Word = [number, string]

/** Ordered regex → replacement pairs applied to original-language text (ASR fixes). */
export type Fix = [pattern: string, replacement: string]

export function applyFixes(text: string, fixes: readonly Fix[]): string {
  let t = text
  for (const [a, b] of fixes) t = t.replace(new RegExp(a, 'gu'), b)
  return t
    .replace(/\[[^\]]*\]/g, ' ') // sound tags: [snorts], [music]
    .replace(/(?:^|\s)(?:uh|um),?(?=\s|$)/giu, ' ').replace(/\s{2,}/g, ' ').trim()
}

/** json3 → words. Each event's segs carry tOffsetMs relative to the event start. */
export function parseJson3(json: { events?: { tStartMs?: number; segs?: { utf8?: string; tOffsetMs?: number }[] }[] }): Word[] {
  const words: Word[] = []
  for (const ev of json.events ?? []) {
    if (!ev.segs || ev.tStartMs === undefined) continue
    for (const s of ev.segs) {
      const w = (s.utf8 ?? '').trim()
      if (w && w !== '\n') words.push([ev.tStartMs + (s.tOffsetMs ?? 0), w])
    }
  }
  return words.sort((a, b) => a[0] - b[0])
}

/** Short display cues (≈ one subtitle line) — break at punctuation after 45 chars, hard at 92, or at pauses. */
export function wordsToCues(words: readonly Word[], fixes: readonly Fix[] = []): Cue[] {
  const cues: Cue[] = []
  let cur: Word[] = []
  const flush = (end: number) => {
    const text = applyFixes(cur.map((w) => w[1]).join(' '), fixes)
    if (text) cues.push({ id: cues.length, start: cur[0][0] / 1000, end: end / 1000, text })
    cur = []
  }
  words.forEach(([t, w], i) => {
    cur.push([t, w])
    const nxt = i + 1 < words.length ? words[i + 1][0] : t + 1500
    const len = cur.map((x) => x[1]).join(' ').length
    if ((len > 45 && /[.?!,]$/.test(w)) || len > 92 || (nxt - t > 1600 && len > 15)) flush(Math.min(nxt, t + 1200))
  })
  if (cur.length) flush(cur[cur.length - 1][0] + 1000)
  return cues
}

/**
 * Seed translation segments: whole sentences (or pause-delimited runs), 4–14 s, never crossing a pause > 1.2 s.
 * Translators fill `text`; they may merge/split later, keeping ids unique.
 */
export function wordsToSegments(words: readonly Word[], fixes: readonly Fix[] = [], maxSec = 14): Segment[] {
  const segs: Segment[] = []
  let cur: Word[] = []
  const flush = (endMs: number) => {
    const src = applyFixes(cur.map((w) => w[1]).join(' '), fixes)
    if (src) segs.push({ id: segs.length, start: cur[0][0] / 1000, end: endMs / 1000, src, text: '' })
    cur = []
  }
  words.forEach(([t, w], i) => {
    cur.push([t, w])
    const nxt = i + 1 < words.length ? words[i + 1][0] : t + 1000
    const span = (t - cur[0][0]) / 1000
    const sentenceEnd = /[.?!]$/.test(w)
    const pause = nxt - t > 1200
    if ((sentenceEnd && span > 4) || pause || span > maxSec) flush(Math.min(nxt, t + 800))
  })
  if (cur.length) flush(cur[cur.length - 1][0] + 800)
  return segs
}
