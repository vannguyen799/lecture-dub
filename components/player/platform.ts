'use client'
/**
 * Browser differences the player has to work around, mostly iOS/iPadOS Safari:
 *  - media volume is read-only there (always 1; only `muted` works), for <audio>/<video> and the YouTube iframe alike;
 *  - audio with sound only starts after a user gesture, per element;
 *  - iPhone has no element fullscreen (only a video's own native fullscreen, which would hide our subtitles/panels).
 */

let volumeLocked: boolean | null = null

/** True when setting HTMLMediaElement.volume has no effect (iOS/iPadOS). */
export function isVolumeLocked(): boolean {
  if (volumeLocked === null) {
    try {
      const a = document.createElement('audio')
      a.volume = 0.5
      volumeLocked = a.volume === 1
    } catch {
      volumeLocked = false
    }
  }
  return volumeLocked
}

let silentUrl: string | null = null

/** A 0.1 s silent WAV, used to "unlock" an empty <audio> element inside a user gesture. */
export function silentWav(): string {
  if (silentUrl) return silentUrl
  const rate = 8000
  const samples = rate / 10
  const buf = new ArrayBuffer(44 + samples * 2)
  const v = new DataView(buf)
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  str(0, 'RIFF')
  v.setUint32(4, 36 + samples * 2, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true) // PCM
  v.setUint16(22, 1, true) // mono
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  str(36, 'data')
  v.setUint32(40, samples * 2, true)
  silentUrl = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }))
  return silentUrl
}

/**
 * Call inside a user gesture (click/touchend/keydown): lets this element play with sound later, from code.
 * iOS grants that per element when play() is called during a gesture, even if the play itself is aborted.
 */
export function unlockAudio(el: HTMLAudioElement, keepPlaying: boolean): void {
  if (keepPlaying && !el.paused) return
  const hadSrc = el.getAttribute('src')
  if (!hadSrc) el.src = silentWav()
  const p = el.play()
  p?.catch(() => {})
  if (!keepPlaying) el.pause()
  if (!hadSrc) el.removeAttribute('src')
}

// ---- fullscreen ----

type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void }
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => void }

export function fullscreenElement(): Element | null {
  return document.fullscreenElement ?? (document as FsDoc).webkitFullscreenElement ?? null
}

/** Element fullscreen (standard or webkit-prefixed, e.g. iPadOS). Resolves false when the browser has none or refuses. */
export async function requestElementFullscreen(el: HTMLElement): Promise<boolean> {
  const e = el as FsEl
  try {
    if (typeof e.requestFullscreen === 'function') {
      await e.requestFullscreen()
      return true
    }
    if (typeof e.webkitRequestFullscreen === 'function') {
      e.webkitRequestFullscreen()
      // the prefixed API neither returns a promise nor always throws: check that it took effect
      await new Promise((r) => setTimeout(r, 400))
      return fullscreenElement() !== null
    }
  } catch {
    // refused (not allowed here): fall through to the page-level fallback
  }
  return false
}

export function exitElementFullscreen(): void {
  const d = document as FsDoc
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
  else d.webkitExitFullscreen?.()
}

export const FULLSCREEN_EVENTS = ['fullscreenchange', 'webkitfullscreenchange'] as const
