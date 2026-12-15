/** Pure timeline helpers shared by the player and the CLI (no DOM, no fs). */
import type { Segment, Term, VoiceClip } from './types'

export interface Span {
  start: number
  end: number
}

/** Index of the last item with start <= t (items sorted by start), or -1. */
export function lastStartingBefore<T extends Span>(items: readonly T[], t: number): number {
  let lo = 0
  let hi = items.length - 1
  let ans = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (items[mid].start <= t) {
      ans = mid
      lo = mid + 1
    } else hi = mid - 1
  }
  return ans
}

/** The item covering t (start <= t < end), or undefined. */
export function activeAt<T extends Span>(items: readonly T[], t: number): T | undefined {
  const i = lastStartingBefore(items, t)
  return i >= 0 && t < items[i].end ? items[i] : undefined
}

/** Greedy split at sentence/comma/word boundaries, each chunk at most `limit` characters. */
function greedySplit(clean: string, limit: number): string[] {
  const parts = clean.split(/(?<=[.?!;:,])\s+/)
  const out: string[] = []
  let cur = ''
  for (let p of parts) {
    while (p.length > limit) {
      let cut = p.lastIndexOf(' ', limit)
      if (cut <= 0) cut = limit
      if (cur) {
        out.push(cur)
        cur = ''
      }
      out.push(p.slice(0, cut))
      p = p.slice(cut).trim()
    }
    if (cur && cur.length + 1 + p.length > limit) {
      out.push(cur)
      cur = p
    } else cur = cur ? `${cur} ${p}` : p
  }
  if (cur) out.push(cur)
  return out
}

/**
 * Split long text into subtitle-sized chunks at sentence/comma/word boundaries, at most `maxChars` each.
 * Chunks are balanced (two halves of a long line rather than a full line and a two-word tail).
 */
export function splitText(text: string, maxChars = 86): string[] {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= maxChars) return clean ? [clean] : []
  const fewest = greedySplit(clean, maxChars).length
  const even = Math.ceil(clean.length / fewest)
  for (const limit of [Math.ceil(even * 1.15), Math.ceil(even * 1.3)]) {
    if (limit >= maxChars) break
    const balanced = greedySplit(clean, limit)
    if (balanced.length === fewest) return balanced
  }
  return greedySplit(clean, maxChars)
}

/** Split every cue longer than `maxChars` into chunks timed in proportion to their length (original subtitles). */
export function splitCues<T extends Span & { text: string }>(cues: readonly T[], maxChars: number): T[] {
  const out: T[] = []
  for (const c of cues) {
    const chunks = splitText(c.text, maxChars)
    if (chunks.length <= 1) {
      out.push(c)
      continue
    }
    const total = chunks.reduce((n, x) => n + x.length, 0)
    let a = c.start
    chunks.forEach((chunk, k) => {
      const b = k === chunks.length - 1 ? c.end : a + ((c.end - c.start) * chunk.length) / total
      out.push({ ...c, text: chunk, start: a, end: b })
      a = b
    })
  }
  return out
}

export interface SubtitleCue extends Span {
  seg: number
  text: string
}

/**
 * Translated subtitle cues. Timing follows the dub clip when one exists (so the text matches the voice),
 * otherwise the original speech span. Long lines are split proportionally to character count.
 */
export function buildSubtitleCues(segments: readonly Segment[], clips: readonly VoiceClip[] = [], maxChars = 86): SubtitleCue[] {
  const bySeg = new Map(clips.map((c) => [c.seg, c]))
  const timed = segments
    .filter((s) => s.text.trim())
    .map((s) => {
      const c = bySeg.get(s.id)
      return { seg: s.id, text: s.text, start: c ? c.t0 : s.start, end: c ? c.t0 + c.dur : s.end }
    })
    .sort((a, b) => a.start - b.start)
  const out: SubtitleCue[] = []
  timed.forEach((s, i) => {
    const next = timed[i + 1]?.start ?? Number.POSITIVE_INFINITY
    const chunks = splitText(s.text, maxChars)
    const total = chunks.reduce((n, c) => n + c.length, 0) || 1
    let a = s.start
    chunks.forEach((chunk, k) => {
      let b = a + ((s.end - s.start) * chunk.length) / total
      if (k === chunks.length - 1) b = Math.min(b + 0.6, next - 0.02) // linger a little, never overlap the next line
      out.push({ seg: s.seg, text: chunk, start: a, end: Math.max(b, a + 0.3) })
      a = b
    })
  })
  return out
}

// ---------------------------------------------------------------------------------------------
// Terms
// ---------------------------------------------------------------------------------------------

export interface TermCard extends Span {
  term: Term
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Word-boundary-ish, case-insensitive, Unicode-aware phrase matcher. */
export function phraseRegex(phrases: readonly string[]): RegExp | null {
  const list = phrases.map((p) => p.trim()).filter(Boolean)
  if (!list.length) return null
  // Longest first so "World War II" wins over "World War".
  const alt = [...list].sort((a, b) => b.length - a.length).map(esc).join('|')
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${alt})(?![\\p{L}\\p{N}])`, 'iu')
}

export interface Mention {
  termId: string
  t: number
}

/** Every time a term is mentioned, in the translation (dub timing) or in the original speech. */
export function findMentions(
  terms: readonly Term[],
  segments: readonly Segment[],
  sourceCues: readonly { start: number; text: string }[],
  clips: readonly VoiceClip[] = [],
): Mention[] {
  const bySeg = new Map(clips.map((c) => [c.seg, c.t0]))
  const out: Mention[] = []
  for (const term of terms) {
    const rt = phraseRegex(term.matchTarget)
    const rs = phraseRegex(term.matchSource)
    if (rt) for (const s of segments) if (rt.test(s.text)) out.push({ termId: term.id, t: bySeg.get(s.id) ?? s.start })
    if (rs) for (const c of sourceCues) if (rs.test(c.text)) out.push({ termId: term.id, t: c.start })
  }
  return out.sort((a, b) => a.t - b.t)
}

/**
 * Turn mentions into on-screen cards: each mention shows the card for `hold` seconds; a repeat mention
 * while the card is visible (or within `merge` seconds after it hid) just extends it, so cards do not flicker.
 */
export function buildTermCards(terms: readonly Term[], mentions: readonly Mention[], hold = 12, merge = 20): TermCard[] {
  const byId = new Map(terms.map((t) => [t.id, t]))
  const open = new Map<string, TermCard>()
  const cards: TermCard[] = []
  for (const m of mentions) {
    const term = byId.get(m.termId)
    if (!term) continue
    const cur = open.get(m.termId)
    if (cur && m.t <= cur.end + merge) {
      cur.end = Math.max(cur.end, m.t + hold)
      continue
    }
    const card = { term, start: m.t, end: m.t + hold }
    open.set(m.termId, card)
    cards.push(card)
  }
  return cards.sort((a, b) => a.start - b.start)
}

/** Cards visible at t, newest first, at most `max`. */
export function visibleCards(cards: readonly TermCard[], t: number, max = 2): TermCard[] {
  const out: TermCard[] = []
  for (let i = lastStartingBefore(cards, t); i >= 0 && out.length < max; i--) {
    if (t < cards[i].end) out.push(cards[i])
  }
  return out
}
