'use client'
/**
 * Plays per-line dub clips in sync with the video clock.
 * Two <audio> elements alternate: one plays the active clip, the other preloads the next one,
 * so line changes are gapless without decoding the whole track up front.
 *
 * Click-free playback:
 *  - the clock passed to tick() must be smooth (see SmoothClock) — YouTube's currentTime moves in steps;
 *  - a playing clip is only re-seeked when it drifts more than SEEK_DRIFT, and at most once per SEEK_COOLDOWN;
 *  - every start/stop/switch goes through a short volume ramp instead of cutting the waveform.
 */
import { activeAt, lastStartingBefore } from '@/lib/timeline'
import type { VoiceClip } from '@/lib/types'
import { unlockAudio } from './platform'

interface Slot {
  el: HTMLAudioElement
  clip: VoiceClip | null
  pendingSeek: number | null
  /** Envelope 0..1 applied on top of volume×gain. */
  env: number
  /** Where the envelope is heading; the slot is paused once it reaches 0. */
  target: 0 | 1
}

const SEEK_DRIFT = 0.5
const SEEK_COOLDOWN = 2000 // ms
/** Seconds into a clip below which we start it from the top instead of seeking (seeking at start clicks). */
const START_SLACK = 0.25
const RAMP = 0.06 // seconds for a full fade
/**
 * The audio element starts a little after the video clock (loading, seeking, decoder latency), so at the clip's nominal
 * end its tail is still unplayed. Instead of fading it out there we let it finish — within this grace window — and,
 * when the next line starts, let a clip that has less than TAIL_KEEP left play out rather than cutting it.
 */
const TAIL_GRACE = 1.2 // seconds past the nominal end
const TAIL_KEEP = 0.5 // seconds of remaining audio worth finishing during a switch

export class DubEngine {
  private slots: [Slot, Slot]
  private current = 0
  private clips: (VoiceClip & { start: number; end: number })[] = []
  private volume = 1
  private gain = 1
  private lastSeek = 0
  private lastTick = 0
  /**
   * The browser refused to start a clip because no user gesture allowed it yet (iOS Safari, or a play started from
   * the YouTube iframe's own button, which our page never sees). Cleared once a clip plays; see unlock().
   */
  blocked = false

  constructor(private basePath = '') {
    const mk = (): Slot => {
      const el = new Audio()
      el.preload = 'auto'
      return { el, clip: null, pendingSeek: null, env: 0, target: 0 }
    }
    this.slots = [mk(), mk()]
  }

  setClips(clips: readonly VoiceClip[], gain = 1): void {
    this.stop()
    this.gain = gain
    this.clips = [...clips].map((c) => ({ ...c, start: c.t0, end: c.t0 + c.dur })).sort((a, b) => a.start - b.start)
    for (const s of this.slots) s.clip = null
  }

  /** Call from a user gesture so both slots may play with sound afterwards (iOS needs this per element). */
  unlock(): void {
    for (const s of this.slots) unlockAudio(s.el, s.target === 1)
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v))
    for (const s of this.slots) this.applyVolume(s)
  }

  stop(): void {
    for (const s of this.slots) {
      s.target = 0
      s.env = 0
      s.pendingSeek = null
      s.el.pause()
    }
  }

  /** Call every animation frame with a smooth video clock. */
  tick(t: number, playing: boolean, rate = 1): void {
    const nowMs = performance.now()
    const dt = this.lastTick ? Math.min(0.1, (nowMs - this.lastTick) / 1000) : 0.016
    this.lastTick = nowMs

    for (const s of this.slots) {
      if (s.pendingSeek !== null && s.el.readyState >= HTMLMediaElement.HAVE_METADATA) {
        s.el.currentTime = s.pendingSeek
        s.pendingSeek = null
      }
    }

    const active = playing ? activeAt(this.clips, t) : undefined
    const cur = this.slots[this.current]
    if (!active) {
      const c = cur.clip
      const finishing = playing && c && !cur.el.paused && !cur.el.ended && t >= c.t0 && t < c.t0 + c.dur + TAIL_GRACE
      cur.target = finishing ? 1 : 0
      this.preloadAfter(t)
    } else {
      let slot = cur
      if (cur.clip?.file !== active.file) {
        // switch: fade the old one out on its own slot, start the new one on the other slot
        const other = this.slots[1 - this.current]
        cur.target = this.remaining(cur) <= TAIL_KEEP && this.remaining(cur) > 0 ? 1 : 0
        if (other.clip?.file !== active.file) this.load(other, active)
        this.current = 1 - this.current
        slot = other
        const offset = t - active.t0
        this.seek(slot, offset > START_SLACK ? offset : 0)
        slot.env = offset > START_SLACK ? 0 : 1 // a clip starting at its own beginning needs no fade-in
        this.applyVolume(slot)
      } else {
        const drift = slot.el.currentTime - (t - active.t0)
        if (
          Math.abs(drift) > SEEK_DRIFT &&
          nowMs - this.lastSeek > SEEK_COOLDOWN &&
          !slot.el.seeking &&
          slot.el.readyState >= HTMLMediaElement.HAVE_METADATA
        ) {
          this.lastSeek = nowMs
          this.seek(slot, Math.max(0, t - active.t0))
          slot.env = 0
        }
      }
      slot.target = 1
      if (slot.el.playbackRate !== rate) slot.el.playbackRate = rate
      if (slot.el.paused && !slot.el.ended) {
        slot.el.play().then(
          () => (this.blocked = false),
          (e: unknown) => {
            if ((e as DOMException)?.name === 'NotAllowedError') this.blocked = true
          },
        )
      }
      else this.blocked = false // playing (e.g. started by unlock() inside the tap)
      this.preloadAfter(active.end - 0.01)
    }

    // envelopes
    for (const s of this.slots) {
      if (s.env !== s.target) {
        const step = dt / RAMP
        s.env = s.target > s.env ? Math.min(1, s.env + step) : Math.max(0, s.env - step)
        this.applyVolume(s)
      }
      if (s.el.ended && s.target === 1 && s !== this.slots[this.current]) s.target = 0 // finished tail of a replaced clip
      if (s.env === 0 && s.target === 0 && !s.el.paused) s.el.pause()
    }
  }

  /** Seconds of audio left in a slot's clip (0 when idle/finished). */
  private remaining(s: Slot): number {
    const el = s.el
    if (!s.clip || el.paused || el.ended || !isFinite(el.duration)) return 0
    return Math.max(0, el.duration - el.currentTime)
  }

  private applyVolume(s: Slot): void {
    s.el.volume = Math.max(0, Math.min(1, this.volume * this.gain * s.env))
  }

  private seek(slot: Slot, time: number): void {
    if (slot.el.readyState >= HTMLMediaElement.HAVE_METADATA) {
      slot.el.currentTime = time
      slot.pendingSeek = null
    } else {
      slot.pendingSeek = time
    }
  }

  private load(slot: Slot, clip: VoiceClip): void {
    slot.clip = clip
    slot.pendingSeek = null
    slot.el.src = this.basePath + clip.file
    slot.env = 0
    slot.target = 0
    this.applyVolume(slot)
  }

  private preloadAfter(t: number): void {
    const i = lastStartingBefore(this.clips, t) + 1
    const next = this.clips[i]
    const idle = this.slots[1 - this.current]
    // never replace a slot that is still fading out
    if (next && idle.clip?.file !== next.file && idle.env === 0) this.load(idle, next)
  }

  destroy(): void {
    for (const s of this.slots) {
      s.el.pause()
      s.el.removeAttribute('src')
    }
  }
}

/**
 * Turns a stepwise media clock (YouTube updates currentTime in coarse steps) into a smooth one:
 * extrapolate with the wall clock while playing, follow small differences slowly, jump on real seeks.
 */
export class SmoothClock {
  private t = 0
  private at = 0

  read(raw: number, playing: boolean, rate: number): number {
    const now = performance.now()
    if (!playing || !this.at) {
      this.t = raw
    } else {
      const predicted = this.t + ((now - this.at) / 1000) * rate
      const err = raw - predicted
      this.t = Math.abs(err) > 0.4 ? raw : predicted + err * 0.05
    }
    this.at = now
    return this.t
  }
}
