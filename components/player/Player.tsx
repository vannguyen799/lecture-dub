'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { activeAt, buildSubtitleCues, buildTermCards, findMentions, lastStartingBefore, splitCues, visibleCards } from '@/lib/timeline'
import { RESUME_KEY, parseStore, resumeTime, withPosition, withoutVideo } from '@/lib/resume'
import type { VideoBundle, VideoSourceRef } from '@/lib/types'
import { useT, useUiLang } from '@/components/i18n/useT'
import { ORIGINAL_DUB, localize, pickDubLang, type DubChoice } from '@/lib/i18n'
import Board from './Board'
import { DubEngine, SmoothClock } from './dubEngine'
import { IconBack, IconFull, IconFwd, IconGear, IconList, IconNext, IconPause, IconPlay, IconPrev } from './icons'
import { createHtmlVideoSource, createYouTubeSource, type MediaSource } from './sources'
import {
  FULLSCREEN_EVENTS,
  exitElementFullscreen,
  fullscreenElement,
  isVolumeLocked,
  requestElementFullscreen,
  unlockAudio,
} from './platform'
import styles from './Player.module.css'
import { useSubFit } from './useSubFit'

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? ''
const PREFS_KEY = 'lecture-dub:prefs'

interface Prefs {
  /** Dub language the viewer picked ('' = original audio) and the UI language it was picked under. */
  lang?: string
  langFor?: string
  voice: Record<string, string>
  origVolume: number
  origMuted: boolean
  dubVolume: number
  musicVolume: number
  music: string | null | undefined
  showOriginalSubs: boolean
  showSidePanel: boolean
  autoNext: boolean
}

function loadPrefs(): Partial<Prefs> {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<Prefs>
  } catch {
    return {}
  }
}

const fmt = (t: number) => {
  const s = Math.max(0, Math.floor(t))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

type Popup = 'settings' | 'chapters' | null
/** 'native' = the Fullscreen API; 'page' = our CSS fallback filling the window (iPhone has no element fullscreen). */
type FullMode = 'native' | 'page' | null

/** The controls bar fades out after this long (ms) without activity while the video plays. */
const CONTROLS_IDLE = 3000

/** How often (ms) the playback position is checked and, if it moved, saved for "continue watching". */
const RESUME_SAVE_EVERY = 3000

const sourceLabel = (s: VideoSourceRef, backup: string) => (s.type === 'youtube' ? 'YouTube' : s.label || backup)

/** A source failover, kept as data so the note follows the UI language. */
interface SourceNote {
  from: VideoSourceRef
  to: VideoSourceRef
  code?: number
}

/** Volume sliders use a cubic curve so the quiet end (original audio under the dub) has fine steps. */
const sliderToVol = (x: number) => x ** 3
const volToSlider = (v: number) => Math.cbrt(v)

export default function Player({ bundle }: { bundle: VideoBundle }) {
  const { video, source, langs, music, playlist } = bundle
  const stageRef = useRef<HTMLDivElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const mediaRef = useRef<MediaSource | null>(null)
  const dubRef = useRef<DubEngine | null>(null)
  const musicRef = useRef<HTMLAudioElement | null>(null)
  const popupRef = useRef<HTMLDivElement>(null)
  const tr = useT()
  const uiLang = useUiLang()

  const usable = (list: VideoSourceRef[]) => list.filter((x) => x.type === 'youtube' || x.url.trim())
  const [sources, setSources] = useState<VideoSourceRef[]>(() => usable(video.sources))
  const [sourceNote, setSourceNote] = useState<SourceNote | null>(null)
  const [sourceIdx, setSourceIdx] = useState(0)
  const [ready, setReady] = useState(false)
  const [t, setT] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [duration, setDuration] = useState(video.duration)
  const [popup, setPopup] = useState<Popup>(null)

  const [dubChoice, setDubChoice] = useState<DubChoice | null>(null)
  const [voiceByLang, setVoiceByLang] = useState<Record<string, string>>({})
  const [origVolume, setOrigVolume] = useState(0.15)
  const [origMuted, setOrigMuted] = useState(true)
  const [dubVolume, setDubVolume] = useState(1)
  const [musicVolume, setMusicVolume] = useState(0.25)
  const [musicId, setMusicId] = useState<string | null | undefined>(undefined)
  const [showOriginalSubs, setShowOriginalSubs] = useState(true)
  const [showSidePanel, setShowSidePanel] = useState(true)
  const [autoNext, setAutoNext] = useState(true)
  const [prefsLoaded, setPrefsLoaded] = useState(false)
  /** iOS/iPadOS: media volume can't be set, only muted (see platform.ts). */
  const [volumeLocked, setVolumeLocked] = useState(false)
  /** The dub couldn't start because the browser wants a tap first (iOS). */
  const [dubBlocked, setDubBlocked] = useState(false)
  const [fullMode, setFullMode] = useState<FullMode>(null)
  useEffect(() => setVolumeLocked(isVolumeLocked()), [])
  /** Controls bar: shown on activity (mouse move, tap, key), hidden after CONTROLS_IDLE ms while playing. */
  const [active, setActive] = useState(true)
  const [overControls, setOverControls] = useState(false)
  const [startedOnce, setStartedOnce] = useState(false)
  const autoplayRef = useRef(false)

  // ---- preferences (localStorage) + URL params ----
  useEffect(() => {
    const p = loadPrefs()
    // Older prefs have no langFor: they predate the UI language, so the dub follows the UI instead.
    if (p.lang !== undefined && p.langFor) setDubChoice({ lang: p.lang, ui: p.langFor })
    if (p.voice) setVoiceByLang(p.voice)
    if (p.origVolume !== undefined) setOrigVolume(p.origVolume)
    if (p.origMuted !== undefined) setOrigMuted(p.origMuted)
    if (p.dubVolume !== undefined) setDubVolume(p.dubVolume)
    if (p.musicVolume !== undefined) setMusicVolume(p.musicVolume)
    if (p.music !== undefined) setMusicId(p.music)
    if (p.showOriginalSubs !== undefined) setShowOriginalSubs(p.showOriginalSubs)
    if (p.showSidePanel !== undefined) setShowSidePanel(p.showSidePanel)
    if (p.autoNext !== undefined) setAutoNext(p.autoNext)
    setPrefsLoaded(true)
    const q = new URLSearchParams(location.search)
    // ?video=<url> plays a self-hosted file (e.g. an R2 link) instead of the configured source.
    const override = q.get('video')
    if (override) {
      setSources(usable([{ type: 'url', url: override, label: 'URL' }, ...video.sources]))
      setSourceIdx(0)
    }
    autoplayRef.current = q.get('autoplay') === '1'
  }, [langs, video.sources])
  useEffect(() => {
    if (!prefsLoaded) return
    const p: Prefs = { lang: dubChoice?.lang, langFor: dubChoice?.ui, voice: voiceByLang, origVolume, origMuted, dubVolume, musicVolume, music: musicId, showOriginalSubs, showSidePanel, autoNext }
    localStorage.setItem(PREFS_KEY, JSON.stringify(p))
  }, [prefsLoaded, dubChoice, voiceByLang, origVolume, origMuted, dubVolume, musicVolume, musicId, showOriginalSubs, showSidePanel, autoNext])

  // ---- derived data for the selected language/voice ----
  // UI in a language the video is dubbed/translated into → that dub; otherwise the original audio (see pickDubLang).
  const lang = pickDubLang(langs.map((l) => l.meta.code), uiLang, dubChoice)
  const L = lang === ORIGINAL_DUB ? undefined : langs.find((l) => l.meta.code === lang)
  const sourceLangName = useMemo(() => {
    try {
      return new Intl.DisplayNames([uiLang], { type: 'language' }).of(source.lang) ?? source.lang
    } catch {
      return source.lang
    }
  }, [uiLang, source.lang])
  const voiceId = (L && voiceByLang[L.meta.code]) || L?.meta.defaultVoice
  const voice = L?.voices.find((v) => v.id === voiceId) ?? L?.voices[0]
  const hasVoice = Boolean(voice?.clips.length)
  const translated = Boolean(L && L.segments.some((s) => s.text.trim()))
  // Subtitle chunks are sized to fit two lines of the band at its current width, so the band keeps one height.
  const subsRef = useRef<HTMLDivElement>(null)
  const subMainRef = useRef<HTMLDivElement>(null)
  const subOrigRef = useRef<HTMLDivElement>(null)
  const fit = useSubFit(subsRef, subMainRef, subOrigRef)
  const subtitleCues = useMemo(() => (L ? buildSubtitleCues(L.segments, voice?.clips, fit.main) : []), [L, voice, fit.main])
  const origMainCues = useMemo(() => (translated ? [] : splitCues(source.cues, fit.main)), [translated, source.cues, fit.main])
  const origSmallCues = useMemo(
    () => (translated && showOriginalSubs ? splitCues(source.cues, fit.orig) : []),
    [translated, showOriginalSubs, source.cues, fit.orig],
  )
  const termCards = useMemo(
    () => (L ? buildTermCards(L.terms, findMentions(L.terms, L.segments, source.cues, voice?.clips)) : []),
    [L, voice, source.cues],
  )
  const board = useMemo(() => (L ? [...L.board].sort((a, b) => a.start - b.start) : []), [L])
  const chapters = useMemo(() => L?.chapters ?? [], [L])
  const effectiveMusicId = musicId === undefined ? (video.music !== undefined ? video.music : music.default) : musicId
  const musicTrack = music.tracks.find((m) => m.id === effectiveMusicId) ?? null
  // Without a dub voice the original audio is the soundtrack.
  const origVol = hasVoice ? origVolume : 1
  const origMute = hasVoice ? origMuted : false

  // ---- resume position (localStorage, per video) ----
  // Spoken lines used to resume at the start of a sentence: dub clips if there is a voice, else the translation lines.
  const resumeLinesRef = useRef<{ start: number; end: number }[]>([])
  useEffect(() => {
    resumeLinesRef.current = voice?.clips.length
      ? voice.clips.map((c) => ({ start: c.t0, end: c.t0 + c.dur }))
      : (L?.segments ?? [])
  }, [voice, L])
  /** Off until the saved position has been applied, so a fresh source at 0:00 never overwrites it. */
  const canSaveRef = useRef(false)
  const savedAtRef = useRef<number | null>(null)
  const savePosition = useCallback(() => {
    const m = mediaRef.current
    if (!m || !canSaveRef.current) return
    const now = m.ended() ? Infinity : m.currentTime()
    if (savedAtRef.current !== null && (now === savedAtRef.current || Math.abs(now - savedAtRef.current) < 1)) return
    savedAtRef.current = now
    try {
      const store = parseStore(localStorage.getItem(RESUME_KEY))
      const next = Number.isFinite(now)
        ? withPosition(store, video.slug, now, m.duration() || video.duration, Date.now())
        : withoutVideo(store, video.slug)
      localStorage.setItem(RESUME_KEY, JSON.stringify(next))
    } catch {
      // storage full or blocked: resuming is best-effort
    }
  }, [video.slug, video.duration])
  useEffect(() => {
    const timer = window.setInterval(savePosition, RESUME_SAVE_EVERY)
    const onHide = () => document.visibilityState === 'hidden' && savePosition()
    window.addEventListener('pagehide', savePosition)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('pagehide', savePosition)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [savePosition])

  // ---- media source lifecycle ----
  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const ref = sources[sourceIdx]
    let cancelled = false
    let created: MediaSource | null = null
    let isReady = false
    setReady(false)
    canSaveRef.current = false
    // Fail over to the next source when this one errors or never becomes ready.
    const failover = (code?: number) => {
      if (cancelled || sourceIdx + 1 >= sources.length) return
      setSourceNote({ from: ref, to: sources[sourceIdx + 1], code })
      setSourceIdx(sourceIdx + 1)
    }
    const timer = window.setTimeout(() => !isReady && failover(), 20000)
    const onError = (code: number) => failover(code)
    // Runs once both the player is ready and `created` is assigned (YouTube fires onReady before its factory resolves).
    let started = false
    const start = () => {
      const m = created
      if (cancelled || started || !isReady || !m) return
      started = true
      // ?t=<seconds> wins; otherwise continue where this video was left off (also after a source failover).
      const q = Number(new URLSearchParams(location.search).get('t'))
      let at: number | null = q > 0 ? q : null
      if (at === null) {
        try {
          const store = parseStore(localStorage.getItem(RESUME_KEY))
          at = resumeTime(store, video.slug, m.duration() || video.duration, resumeLinesRef.current)
        } catch {
          at = null
        }
      }
      if (at !== null) m.seek(at)
      savedAtRef.current = at
      canSaveRef.current = true
      if (autoplayRef.current) m.play()
    }
    const onReady = () => {
      if (cancelled) return
      isReady = true
      setReady(true)
      start()
    }
    void (async () => {
      created =
        ref.type === 'youtube'
          ? await createYouTubeSource(host, ref.id, onReady, onError)
          : createHtmlVideoSource(host, ref.url.startsWith('/') ? BASE + ref.url : ref.url, ref.poster, onReady, onError)
      if (cancelled) created.destroy()
      else {
        mediaRef.current = created
        start()
      }
    })()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      if (mediaRef.current === created) savePosition()
      canSaveRef.current = false
      created?.destroy()
      mediaRef.current = null
      host.innerHTML = ''
    }
  }, [sources, sourceIdx, video.slug, video.duration, savePosition])

  // ---- dub engine ----
  useEffect(() => {
    const d = new DubEngine(BASE)
    dubRef.current = d
    return () => {
      d.destroy()
      dubRef.current = null
    }
  }, [])
  useEffect(() => {
    dubRef.current?.setClips(voice?.clips ?? [], voice?.gain ?? 1)
  }, [voice])
  useEffect(() => dubRef.current?.setVolume(dubVolume), [dubVolume, voice])

  // ---- original audio ----
  useEffect(() => {
    const m = mediaRef.current
    if (!m || !ready) return
    m.setVolume(origVol)
    m.setMuted(origMute)
  }, [ready, origVol, origMute])

  // ---- background music ----
  useEffect(() => {
    const el = new Audio()
    el.loop = true
    musicRef.current = el
    return () => {
      el.pause()
      musicRef.current = null
    }
  }, [])
  useEffect(() => {
    const el = musicRef.current
    if (!el) return
    if (!musicTrack) {
      el.pause()
      el.removeAttribute('src')
      return
    }
    const src = BASE + musicTrack.file
    if (!el.src.endsWith(src)) el.src = src
  }, [musicTrack])
  useEffect(() => {
    if (musicRef.current) musicRef.current.volume = Math.min(1, musicVolume * (musicTrack?.volume ?? 1))
  }, [musicVolume, musicTrack])

  // ---- audio unlock (iOS: sound only starts after a user gesture, per element) ----
  const unlockedRef = useRef(false)
  const unlockSound = useCallback(() => {
    dubRef.current?.unlock()
    const mu = musicRef.current
    if (mu) unlockAudio(mu, !mu.paused)
    unlockedRef.current = true
  }, [])
  useEffect(() => {
    // Any tap on the page counts, so a play started later from the YouTube iframe (which our page never sees) still
    // has its dub. Repeats only after the browser refused a clip again.
    const onGesture = () => {
      if (!unlockedRef.current || dubRef.current?.blocked) unlockSound()
    }
    const evs = ['touchend', 'click', 'keydown'] as const
    for (const ev of evs) window.addEventListener(ev, onGesture, true)
    return () => {
      for (const ev of evs) window.removeEventListener(ev, onGesture, true)
    }
  }, [unlockSound])

  // ---- playlist navigation ----
  const prevItem = playlist && playlist.index > 0 ? playlist.items[playlist.index - 1] : undefined
  const nextItem = playlist && playlist.index + 1 < playlist.items.length ? playlist.items[playlist.index + 1] : undefined
  const goTo = useCallback((slug: string, autoplay: boolean) => {
    location.href = `${BASE}/v/${slug}/${autoplay ? '?autoplay=1' : ''}`
  }, [])

  // ---- clock ----
  const endedRef = useRef(false)
  const autoNextRef = useRef({ autoNext, nextItem, goTo })
  useEffect(() => {
    autoNextRef.current = { autoNext, nextItem, goTo }
  }, [autoNext, nextItem, goTo])
  useEffect(() => {
    let raf = 0
    let last = -1
    const clock = new SmoothClock()
    const loop = () => {
      const m = mediaRef.current
      if (m) {
        const isPlaying = m.isPlaying()
        const rate = m.playbackRate()
        const now = clock.read(m.currentTime(), isPlaying, rate)
        dubRef.current?.tick(now, isPlaying, rate)
        const mu = musicRef.current
        if (mu?.src) {
          if (isPlaying && mu.paused) void mu.play().catch(() => {})
          if (!isPlaying && !mu.paused) mu.pause()
        }
        if (Math.abs(now - last) >= 0.05) {
          last = now
          setT(now)
        }
        setPlaying(isPlaying)
        setDubBlocked(isPlaying && Boolean(dubRef.current?.blocked))
        const d = m.duration()
        if (d && Math.abs(d - duration) > 1) setDuration(d)
        const ended = m.ended()
        if (ended && !endedRef.current) {
          savePosition() // watched to the end: forget the position
          const { autoNext: on, nextItem: nx, goTo: go } = autoNextRef.current
          if (on && nx) go(nx.slug, true)
        }
        endedRef.current = ended
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [duration, savePosition])

  // ---- controls ----
  const togglePlay = useCallback(() => {
    const m = mediaRef.current
    if (!m) return
    if (m.isPlaying()) m.pause()
    else {
      unlockSound()
      m.play()
    }
  }, [unlockSound])
  const seekBy = useCallback((d: number) => {
    const m = mediaRef.current
    if (m) m.seek(Math.max(0, m.currentTime() + d))
  }, [])
  const seekTo = useCallback((x: number) => mediaRef.current?.seek(x), [])
  const fullModeRef = useRef<FullMode>(null)
  useEffect(() => {
    fullModeRef.current = fullMode
  }, [fullMode])
  const toggleFullscreen = useCallback(() => {
    const el = stageRef.current
    if (!el) return
    if (fullModeRef.current === 'page') return setFullMode(null)
    if (fullscreenElement()) return exitElementFullscreen()
    // No element fullscreen (iPhone) or refused → fill the window instead; dub, subtitles and panels keep working.
    void requestElementFullscreen(el).then((ok) => !ok && setFullMode('page'))
  }, [])
  useEffect(() => {
    const sync = () => setFullMode((m) => (fullscreenElement() ? 'native' : m === 'native' ? null : m))
    for (const ev of FULLSCREEN_EVENTS) document.addEventListener(ev, sync)
    return () => {
      for (const ev of FULLSCREEN_EVENTS) document.removeEventListener(ev, sync)
    }
  }, [])
  useEffect(() => {
    if (fullMode !== 'page') return
    // page fullscreen: stop the page behind from scrolling
    const html = document.documentElement
    const prev = html.style.overflow
    html.style.overflow = 'hidden'
    return () => {
      html.style.overflow = prev
    }
  }, [fullMode])
  // ---- controls bar visibility (like a normal video player) ----
  const idleTimer = useRef(0)
  const poke = useCallback(() => {
    setActive(true)
    window.clearTimeout(idleTimer.current)
    idleTimer.current = window.setTimeout(() => setActive(false), CONTROLS_IDLE)
  }, [])
  useEffect(() => () => window.clearTimeout(idleTimer.current), [])
  useEffect(() => {
    if (playing) {
      setStartedOnce(true)
      poke() // just started: keep the bar a moment, then fade
    }
  }, [playing, poke])
  const controlsShown = !playing || popup !== null || active || overControls
  /** Pointer type of the press that leads to the next click on the tap layer (click itself doesn't say). */
  const pressTypeRef = useRef('mouse')
  const onTapLayer = useCallback(() => {
    if (pressTypeRef.current === 'mouse') {
      togglePlay()
      poke()
    } else if (controlsShown && playing) {
      // touch: a tap only shows/hides the bar, it never also toggles play
      window.clearTimeout(idleTimer.current)
      setActive(false)
    } else poke()
  }, [togglePlay, poke, controlsShown, playing])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      poke()
      if ((e.target as HTMLElement)?.closest('input,select,textarea')) return
      if (e.code === 'Space' || e.key === 'k') {
        e.preventDefault()
        togglePlay()
      } else if (e.key === 'ArrowLeft') seekBy(-5)
      else if (e.key === 'ArrowRight') seekBy(5)
      else if (e.key === 'f') toggleFullscreen()
      else if (e.key === 'm') setOrigMuted((x) => !x)
      else if (e.key === 'Escape') {
        setPopup(null)
        if (fullModeRef.current === 'page') setFullMode(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [togglePlay, seekBy, toggleFullscreen, poke])
  useEffect(() => {
    if (!popup) return
    const onDown = (e: PointerEvent) => {
      const el = e.target as HTMLElement
      if (!popupRef.current?.contains(el) && !el.closest('[data-popup-toggle]')) setPopup(null)
    }
    window.addEventListener('pointerdown', onDown)
    return () => window.removeEventListener('pointerdown', onDown)
  }, [popup])

  const sub = activeAt(subtitleCues, t)
  const mainText = translated ? sub?.text : activeAt(origMainCues, t)?.text
  const origText = translated && showOriginalSubs ? activeAt(origSmallCues, t)?.text : undefined
  const boardNow = activeAt(board, t)
  const cards = visibleCards(termCards, t, 2)
  const chapterSpans = useMemo(() => chapters.map((c) => ({ start: c.start, end: Infinity })), [chapters])
  const chapterIdx = lastStartingBefore(chapterSpans, t)
  const chapter = chapterIdx >= 0 ? chapters[chapterIdx] : undefined
  const sideHasContent = board.length > 0 || (L?.terms.length ?? 0) > 0
  // Content labels are written in the dub language; use them only when the UI is in that language too.
  const sameLang = L?.meta.code === uiLang
  const backup = tr('player.sourceBackup')

  return (
    <div className={styles.wrap}>
      <div
        ref={stageRef}
        className={`${styles.stage} ${showSidePanel && sideHasContent ? '' : styles.noSide} ${fullMode ? styles.full : ''} ${fullMode === 'page' ? styles.pageFull : ''} ${controlsShown ? '' : styles.idle}`}
        onPointerMove={(e) => e.pointerType === 'mouse' && poke()}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse' && playing) {
            window.clearTimeout(idleTimer.current)
            setActive(false)
          }
        }}
      >
        <div className={styles.video}>
          <div ref={hostRef} className={styles.host} />
          {!ready && <div className={styles.loading}>{tr('player.loading')}</div>}
          {/* Once playing, taps on the picture land here (not in the YouTube iframe, which our page can't see):
              mouse click = play/pause, touch tap = show/hide the controls. Before the first play YouTube's own
              play button stays reachable. */}
          {startedOnce && (
            <div
              className={styles.tap}
              onPointerDown={(e) => (pressTypeRef.current = e.pointerType)}
              onClick={onTapLayer}
              aria-hidden
            />
          )}
          {dubBlocked && (
            <button className={styles.unlock} onClick={unlockSound}>
              {tr('player.tapForDub')}
            </button>
          )}
        </div>

        {showSidePanel && sideHasContent && (
          <aside className={styles.side}>
            <section className={styles.boardBox}>
              <h3>{(sameLang && L?.meta.boardLabel) || tr('player.board')}</h3>
              {boardNow ? <Board lines={boardNow.lines} /> : <p className={styles.muted}>—</p>}
            </section>
            {cards.length > 0 && (
              <section className={styles.terms}>
                <h3>{(sameLang && L?.meta.termsLabel) || tr('player.terms')}</h3>
                {cards.map((c) => (
                  <div key={`${c.term.id}-${c.start}`} className={styles.card}>
                    <div className={styles.cardTitle}>
                      {c.term.label}
                      {c.term.original && c.term.original.toLowerCase() !== c.term.label.toLowerCase() && (
                        <span className={styles.orig}> · {c.term.original}</span>
                      )}
                    </div>
                    <div className={styles.cardBody}>{c.term.explain}</div>
                  </div>
                ))}
              </section>
            )}
          </aside>
        )}

        <div
          ref={subsRef}
          className={`${styles.subs} ${translated && showOriginalSubs ? styles.withOrig : ''}`}
          style={{ '--sub-lines': fit.lines } as React.CSSProperties}
        >
          <div ref={subMainRef} className={styles.subMain}>
            {mainText ?? ''}
          </div>
          {translated && showOriginalSubs && (
            <div ref={subOrigRef} className={styles.subOrig}>
              {origText ?? ''}
            </div>
          )}
        </div>

        <div
          className={styles.controls}
          onPointerEnter={(e) => e.pointerType === 'mouse' && setOverControls(true)}
          onPointerLeave={() => setOverControls(false)}
          onPointerDown={poke}
          onFocus={poke}
          onInput={poke}
        >
          {prevItem && (
            <button className={styles.icon} onClick={() => goTo(prevItem.slug, false)} title={tr('player.prevTitle', { title: localize(prevItem.title, prevItem.i18n, uiLang, 'title') ?? '' })} aria-label={tr('player.prev')}>
              <IconPrev />
            </button>
          )}
          <button className={styles.icon} onClick={togglePlay} aria-label={tr(playing ? 'player.pause' : 'player.play')}>
            {playing ? <IconPause /> : <IconPlay />}
          </button>
          {nextItem && (
            <button className={styles.icon} onClick={() => goTo(nextItem.slug, false)} title={tr('player.nextTitle', { title: localize(nextItem.title, nextItem.i18n, uiLang, 'title') ?? '' })} aria-label={tr('player.next')}>
              <IconNext />
            </button>
          )}
          <button className={`${styles.icon} ${styles.skip}`} onClick={() => seekBy(-10)} aria-label={tr('player.back10')}>
            <IconBack />
          </button>
          <button className={`${styles.icon} ${styles.skip}`} onClick={() => seekBy(10)} aria-label={tr('player.fwd10')}>
            <IconFwd />
          </button>
          <div className={styles.seekWrap}>
            <input
              className={styles.seek}
              type="range"
              min={0}
              max={duration || 1}
              step={0.5}
              value={t}
              onChange={(e) => seekTo(Number(e.target.value))}
              aria-label={tr('player.seek')}
            />
            {chapters.map((c, i) =>
              // a tick past the end (source shorter than the chapters) would widen the page on phones
              i > 0 && c.start < (duration || 1) ? <span key={i} className={styles.tick} style={{ left: `${(c.start / (duration || 1)) * 100}%` }} /> : null,
            )}
          </div>
          <span className={styles.time}>
            {fmt(t)} / {fmt(duration)}
          </span>
          {chapters.length > 0 && (
            <button
              data-popup-toggle
              className={`${styles.icon} ${popup === 'chapters' ? styles.active : ''}`}
              onClick={() => setPopup((p) => (p === 'chapters' ? null : 'chapters'))}
              aria-label={tr('player.chapters')}
              title={chapter?.title}
            >
              <IconList />
            </button>
          )}
          <button
            data-popup-toggle
            className={`${styles.icon} ${popup === 'settings' ? styles.active : ''}`}
            onClick={() => setPopup((p) => (p === 'settings' ? null : 'settings'))}
            aria-label={tr('player.settings')}
          >
            <IconGear />
          </button>
          <button
            className={`${styles.icon} ${fullMode ? styles.active : ''}`}
            onClick={toggleFullscreen}
            aria-label={tr(fullMode ? 'player.exitFullscreen' : 'player.fullscreen')}
          >
            <IconFull />
          </button>

          {popup === 'chapters' && (
            <div ref={popupRef} className={styles.popup} role="dialog" aria-label={tr('player.chapters')}>
              <div className={styles.popupTitle}>{tr('player.chapters')}</div>
              {chapters.map((c, i) => (
                <button
                  key={i}
                  className={`${styles.chapter} ${i === chapterIdx ? styles.current : ''}`}
                  onClick={() => {
                    seekTo(c.start)
                    setPopup(null)
                  }}
                >
                  <span className={styles.chapterTime}>{fmt(c.start)}</span>
                  {c.title}
                </button>
              ))}
            </div>
          )}

          {popup === 'settings' && (
            <div ref={popupRef} className={styles.popup} role="dialog" aria-label={tr('player.settings')}>
              <label className={styles.field}>
                <span>{tr('player.dubLanguage')}</span>
                <select value={lang} onChange={(e) => setDubChoice({ lang: e.target.value, ui: uiLang })}>
                  <option value={ORIGINAL_DUB}>{tr('player.originalDub', { lang: sourceLangName })}</option>
                  {langs.map((l) => (
                    <option key={l.meta.code} value={l.meta.code}>
                      {l.meta.name}
                    </option>
                  ))}
                </select>
              </label>
              {L && (
                <label className={styles.field}>
                  <span>{tr('player.voice')}</span>
                  <select
                    value={voice?.id ?? ''}
                    onChange={(e) => L && setVoiceByLang((v) => ({ ...v, [L.meta.code]: e.target.value }))}
                    disabled={!L?.voices.length}
                  >
                    {L?.voices.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                    {!L?.voices.length && <option value="">{tr('player.noVoice')}</option>}
                  </select>
                </label>
              )}
              {hasVoice && !volumeLocked && (
                <label className={styles.field}>
                  <span>{tr('player.dubVolume')}</span>
                  <input type="range" min={0} max={1} step={0.05} value={dubVolume} onChange={(e) => setDubVolume(Number(e.target.value))} />
                </label>
              )}
              <div className={styles.field}>
                <span>{tr('player.original')}</span>
                <span className={styles.row}>
                  {!volumeLocked && <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={volToSlider(origVol)}
                    disabled={!hasVoice || origMuted}
                    onChange={(e) => setOrigVolume(sliderToVol(Number(e.target.value)))}
                    aria-label={tr('player.originalVolume')}
                  />}
                  {hasVoice && (
                    <button className={styles.toggle} onClick={() => setOrigMuted((m) => !m)}>
                      {tr(origMuted ? 'player.unmute' : 'player.mute')}
                    </button>
                  )}
                </span>
                {volumeLocked && hasVoice && <span className={styles.hint}>{tr('player.volumeLockedDub')}</span>}
              </div>
              <div className={styles.field}>
                <span>{tr('player.music')}</span>
                <span className={styles.row}>
                  <select value={effectiveMusicId ?? ''} onChange={(e) => setMusicId(e.target.value || null)} aria-label={tr('player.music')}>
                    <option value="">{tr('player.musicNone')}</option>
                    {music.tracks.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                  {!volumeLocked && (
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={volToSlider(musicVolume)}
                      disabled={!musicTrack}
                      onChange={(e) => setMusicVolume(sliderToVol(Number(e.target.value)))}
                      aria-label={tr('player.musicVolume')}
                    />
                  )}
                </span>
              </div>
              <label className={styles.check}>
                <input type="checkbox" checked={showOriginalSubs} onChange={(e) => setShowOriginalSubs(e.target.checked)} />
                {tr('player.originalSubs')}
              </label>
              <label className={styles.check}>
                <input type="checkbox" checked={showSidePanel} onChange={(e) => setShowSidePanel(e.target.checked)} />
                {tr('player.sidePanel')}
              </label>
              {playlist && (
                <label className={styles.check}>
                  <input type="checkbox" checked={autoNext} onChange={(e) => setAutoNext(e.target.checked)} />
                  {tr('player.autoNext')}
                </label>
              )}
              {sources.length > 1 && (
                <label className={styles.field}>
                  <span>{tr('player.source')}</span>
                  <select
                    value={sourceIdx}
                    onChange={(e) => {
                      setSourceNote(null)
                      setSourceIdx(Number(e.target.value))
                    }}
                  >
                    {sources.map((s, i) => (
                      <option key={i} value={i}>
                        {sourceLabel(s, backup)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}
        </div>
      </div>

      {(chapter || (L && (!translated || !hasVoice)) || sourceNote) && (
        <div className={styles.meta}>
          {sourceNote && (
            <span className={styles.badge}>
              {tr('player.sourceFailed', {
                from: sourceLabel(sourceNote.from, backup),
                to: sourceLabel(sourceNote.to, backup),
                why: sourceNote.code === undefined ? tr('player.failLoad') : tr('player.failCode', { code: sourceNote.code }),
              })}
            </span>
          )}
          {chapter && <span>{chapter.title}</span>}
          {L && !translated && <span className={styles.badge}>{tr('player.notTranslated')}</span>}
          {L && translated && !hasVoice && <span className={styles.badge}>{tr('player.notVoiced')}</span>}
        </div>
      )}
    </div>
  )
}
