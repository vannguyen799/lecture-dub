'use client'
/** Uniform control surface over a YouTube iframe or a plain <video> element. */

export interface MediaSource {
  /** Seconds. */
  currentTime(): number
  duration(): number
  /** True only while content (not an ad, not buffering) is actually playing. */
  isPlaying(): boolean
  ended(): boolean
  playbackRate(): number
  play(): void
  pause(): void
  seek(t: number): void
  /** 0..1 */
  setVolume(v: number): void
  setMuted(m: boolean): void
  destroy(): void
}

// ------------------------------------------------------------------------------------------------
// YouTube
// ------------------------------------------------------------------------------------------------

let ytApi: Promise<typeof YT> | null = null

function loadYouTubeApi(): Promise<typeof YT> {
  if (ytApi) return ytApi
  ytApi = new Promise((resolve) => {
    const w = window as unknown as { YT?: typeof YT; onYouTubeIframeAPIReady?: () => void }
    if (w.YT?.Player) return resolve(w.YT)
    const prev = w.onYouTubeIframeAPIReady
    w.onYouTubeIframeAPIReady = () => {
      prev?.()
      resolve(w.YT!)
    }
    const s = document.createElement('script')
    s.src = 'https://www.youtube.com/iframe_api'
    document.head.appendChild(s)
  })
  return ytApi
}

/** onError: the video can't be played here (removed, private, embedding disabled, region/bot block…). */
export async function createYouTubeSource(
  host: HTMLElement,
  videoId: string,
  onReady: () => void,
  onError?: (code: number) => void,
): Promise<MediaSource> {
  const Y = await loadYouTubeApi()
  const mount = document.createElement('div')
  host.appendChild(mount)
  let ready = false
  // Before the first play, seekTo() would start playback, so a seek is held here and applied on play.
  let pendingStart: number | null = null
  const applyPending = (p: YT.Player) => {
    if (pendingStart === null) return
    p.seekTo(pendingStart, true)
    pendingStart = null
  }
  const player: YT.Player = await new Promise((resolve) => {
    const p = new Y.Player(mount, {
      videoId,
      width: '100%',
      height: '100%',
      playerVars: {
        playsinline: 1,
        rel: 0,
        modestbranding: 1,
        fs: 0, // our own fullscreen keeps the side panels visible
        cc_load_policy: 0,
        iv_load_policy: 3,
        disablekb: 1,
      },
      events: {
        onReady: () => {
          ready = true
          resolve(p)
          onReady()
        },
        onError: (e) => onError?.(e.data),
        // Started from YouTube's own play button: still honour a held seek.
        onStateChange: (e) => {
          if (e.data === Y.PlayerState.PLAYING) applyPending(e.target)
        },
      },
    })
  })
  return {
    currentTime: () => pendingStart ?? (ready ? player.getCurrentTime() : 0),
    duration: () => (ready ? player.getDuration() : 0),
    isPlaying: () => ready && player.getPlayerState() === Y.PlayerState.PLAYING,
    ended: () => ready && player.getPlayerState() === Y.PlayerState.ENDED,
    playbackRate: () => (ready ? player.getPlaybackRate() : 1),
    play: () => {
      applyPending(player)
      player.playVideo()
    },
    pause: () => player.pauseVideo(),
    seek: (t) => {
      const s = ready ? player.getPlayerState() : Y.PlayerState.UNSTARTED
      if (s === Y.PlayerState.UNSTARTED || s === Y.PlayerState.CUED) pendingStart = t
      else player.seekTo(t, true)
    },
    setVolume: (v) => player.setVolume(Math.round(Math.max(0, Math.min(1, v)) * 100)),
    setMuted: (m) => (m ? player.mute() : player.unMute()),
    destroy: () => {
      player.destroy()
      mount.remove()
    },
  }
}

// ------------------------------------------------------------------------------------------------
// <video> (self-hosted, e.g. R2)
// ------------------------------------------------------------------------------------------------

export function createHtmlVideoSource(
  host: HTMLElement,
  url: string,
  poster: string | undefined,
  onReady: () => void,
  onError?: (code: number) => void,
): MediaSource {
  const v = document.createElement('video')
  v.src = url
  if (poster) v.poster = poster
  v.playsInline = true
  v.preload = 'metadata'
  v.style.width = '100%'
  v.style.height = '100%'
  v.style.background = '#000'
  v.addEventListener('loadedmetadata', onReady, { once: true })
  v.addEventListener('error', () => onError?.(v.error?.code ?? 0), { once: true })
  v.addEventListener('click', () => (v.paused ? v.play() : v.pause()))
  host.appendChild(v)
  return {
    currentTime: () => v.currentTime,
    duration: () => v.duration || 0,
    isPlaying: () => !v.paused && !v.ended && v.readyState >= 3,
    ended: () => v.ended,
    playbackRate: () => v.playbackRate,
    play: () => void v.play(),
    pause: () => v.pause(),
    seek: (t) => (v.currentTime = t),
    setVolume: (x) => (v.volume = Math.max(0, Math.min(1, x))),
    setMuted: (m) => (v.muted = m),
    destroy: () => {
      v.pause()
      v.removeAttribute('src')
      v.load()
      v.remove()
    },
  }
}
