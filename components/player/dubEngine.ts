'use client'
/**
 * Plays per-line dub clips in sync with the video clock.
 * Two <audio> elements alternate: one plays the active clip, the other preloads the next one,
 * so line changes are gapless without decoding the whole track up front.
 */
import { activeAt, lastStartingBefore } from '@/lib/timeline'
import type { VoiceClip } from '@/lib/types'

interface Slot {
  el: HTMLAudioElement
  clip: VoiceClip | null
}

const DRIFT_TOLERANCE = 0.3

export class DubEngine {
  private slots: [Slot, Slot]
  private current = 0
  private clips: (VoiceClip & { start: number; end: number })[] = []
  private volume = 1
  private gain = 1

  constructor(private basePath = '') {
    const mk = (): Slot => {
      const el = new Audio()
      el.preload = 'auto'
      return { el, clip: null }
    }
    this.slots = [mk(), mk()]
  }

  setClips(clips: readonly VoiceClip[], gain = 1): void {
    this.stop()
    this.gain = gain
    this.clips = [...clips].map((c) => ({ ...c, start: c.t0, end: c.t0 + c.dur })).sort((a, b) => a.start - b.start)
    for (const s of this.slots) s.clip = null
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v))
    const out = Math.min(1, this.volume * this.gain)
    for (const s of this.slots) s.el.volume = out
  }

  stop(): void {
    for (const s of this.slots) s.el.pause()
  }

  /** Call every animation frame with the video clock. */
  tick(t: number, playing: boolean, rate = 1): void {
    const active = playing ? activeAt(this.clips, t) : undefined
    const cur = this.slots[this.current]
    if (!active) {
      if (!cur.el.paused) cur.el.pause()
      this.preloadAfter(t)
      return
    }
    let slot = cur
    if (cur.clip?.file !== active.file) {
      const other = this.slots[1 - this.current]
      if (other.clip?.file === active.file) {
        cur.el.pause()
        this.current = 1 - this.current
        slot = other
      } else {
        this.load(cur, active)
      }
      slot.el.currentTime = Math.max(0, t - active.t0)
    } else if (Math.abs(slot.el.currentTime - (t - active.t0)) > DRIFT_TOLERANCE) {
      slot.el.currentTime = Math.max(0, t - active.t0)
    }
    if (slot.el.playbackRate !== rate) slot.el.playbackRate = rate
    if (slot.el.paused) void slot.el.play().catch(() => {})
    this.preloadAfter(active.end - 0.01)
  }

  private load(slot: Slot, clip: VoiceClip): void {
    slot.clip = clip
    slot.el.src = this.basePath + clip.file
    slot.el.volume = Math.min(1, this.volume * this.gain)
  }

  private preloadAfter(t: number): void {
    const i = lastStartingBefore(this.clips, t) + 1
    const next = this.clips[i]
    const idle = this.slots[1 - this.current]
    if (next && idle.clip?.file !== next.file) this.load(idle, next)
  }

  destroy(): void {
    for (const s of this.slots) {
      s.el.pause()
      s.el.removeAttribute('src')
    }
  }
}
