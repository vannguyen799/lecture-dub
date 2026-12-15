/**
 * "Continue watching": the last playback position per video, kept in localStorage (`lecture-dub:resume`).
 * Pure helpers — the player reads/writes the raw JSON string; everything here is testable without a DOM.
 */

export const RESUME_KEY = 'lecture-dub:resume'

/** Positions this close to the start are not worth resuming (the entry is dropped). */
export const MIN_RESUME = 10
/** Within this many seconds of the end (or past END_RATIO) the video counts as finished (the entry is dropped). */
export const END_MARGIN = 30
export const END_RATIO = 0.97
/** Most recent videos kept; older entries are evicted. */
export const MAX_ENTRIES = 100
/** When the saved point is mid-line, resume at the line's start if it began at most this long before. */
export const LINE_BACKTRACK = 12
/** Otherwise step back this much so playback does not start mid-word. */
export const FALLBACK_BACKTRACK = 2

export interface ResumeEntry {
  /** Position, seconds. */
  t: number
  /** Duration known when saved, seconds (0 if unknown). */
  d: number
  /** Saved at, ms since epoch. */
  at: number
}

export type ResumeStore = Record<string, ResumeEntry>

export function parseStore(raw: string | null | undefined): ResumeStore {
  if (!raw) return {}
  try {
    const v: unknown = JSON.parse(raw)
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
    const out: ResumeStore = {}
    for (const [k, e] of Object.entries(v as Record<string, unknown>)) {
      const x = e as Partial<ResumeEntry> | null
      if (x && Number.isFinite(x.t) && Number.isFinite(x.at)) out[k] = { t: x.t!, d: Number.isFinite(x.d) ? x.d! : 0, at: x.at! }
    }
    return out
  } catch {
    return {}
  }
}

/** True when `t` is too early or too late to be worth resuming. */
export function isTrivial(t: number, duration: number): boolean {
  if (!(t >= MIN_RESUME)) return true
  if (duration > 0 && (t >= duration - END_MARGIN || t >= duration * END_RATIO)) return true
  return false
}

/** Store with `slug` set to `t` (or removed when `t` is trivial), trimmed to MAX_ENTRIES. */
export function withPosition(store: ResumeStore, slug: string, t: number, duration: number, now: number): ResumeStore {
  const next: ResumeStore = { ...store }
  delete next[slug]
  if (!isTrivial(t, duration)) next[slug] = { t: Math.round(t * 10) / 10, d: Math.round(duration), at: now }
  const keys = Object.keys(next)
  if (keys.length > MAX_ENTRIES) {
    keys.sort((a, b) => next[b].at - next[a].at)
    for (const k of keys.slice(MAX_ENTRIES)) delete next[k]
  }
  return next
}

export function withoutVideo(store: ResumeStore, slug: string): ResumeStore {
  if (!(slug in store)) return store
  const next = { ...store }
  delete next[slug]
  return next
}

/**
 * Where to start when reopening `slug`, or null to start from the top.
 * `lines` are the spoken lines (dub clips or subtitle cues); resuming at the start of the line that was playing keeps
 * the dub voice, subtitles and board in step from the first frame.
 */
export function resumeTime(
  store: ResumeStore,
  slug: string,
  duration: number,
  lines: readonly { start: number; end: number }[] = [],
): number | null {
  const e = store[slug]
  if (!e) return null
  const d = duration > 0 ? duration : e.d
  if (isTrivial(e.t, d)) return null
  let line: { start: number; end: number } | undefined
  for (const l of lines) {
    if (l.start <= e.t && e.t < l.end && (!line || l.start > line.start)) line = l
  }
  const target = line && e.t - line.start <= LINE_BACKTRACK ? line.start : e.t - FALLBACK_BACKTRACK
  return Math.max(0, target)
}
