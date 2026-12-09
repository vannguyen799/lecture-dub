'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { activeAt, buildSubtitleCues, buildTermCards, findMentions, visibleCards } from '@/lib/timeline'
import type { VideoBundle, VideoSourceRef } from '@/lib/types'
import { DubEngine } from './dubEngine'
import { createHtmlVideoSource, createYouTubeSource, type MediaSource } from './sources'
import styles from './Player.module.css'

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? ''
const PREFS_KEY = 'lecture-dub:prefs'

interface Prefs {
  lang: string
  voice: Record<string, string>
  origVolume: number
  origMuted: boolean
  dubVolume: number
  musicVolume: number
  music: string | null | undefined
  showOriginalSubs: boolean
  showSidePanel: boolean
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

export default function Player({ bundle }: { bundle: VideoBundle }) {
  const { video, source, langs, music } = bundle
  const stageRef = useRef<HTMLDivElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const mediaRef = useRef<MediaSource | null>(null)
  const dubRef = useRef<DubEngine | null>(null)
  const musicRef = useRef<HTMLAudioElement | null>(null)

  const [sources, setSources] = useState<VideoSourceRef[]>(video.sources)
  const [sourceIdx, setSourceIdx] = useState(0)
  const [ready, setReady] = useState(false)
  const [t, setT] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [duration, setDuration] = useState(video.duration)

  const [lang, setLang] = useState(video.defaultLang)
  const [voiceByLang, setVoiceByLang] = useState<Record<string, string>>({})
  const [origVolume, setOrigVolume] = useState(0.15)
  const [origMuted, setOrigMuted] = useState(true)
  const [dubVolume, setDubVolume] = useState(1)
  const [musicVolume, setMusicVolume] = useState(0.25)
  const [musicId, setMusicId] = useState<string | null | undefined>(undefined)
  const [showOriginalSubs, setShowOriginalSubs] = useState(true)
  const [showSidePanel, setShowSidePanel] = useState(true)
  const [prefsLoaded, setPrefsLoaded] = useState(false)

  // ---- preferences (localStorage) ----
  useEffect(() => {
    const p = loadPrefs()
    if (p.lang && langs.some((l) => l.meta.code === p.lang)) setLang(p.lang)
    if (p.voice) setVoiceByLang(p.voice)
    if (p.origVolume !== undefined) setOrigVolume(p.origVolume)
    if (p.origMuted !== undefined) setOrigMuted(p.origMuted)
    if (p.dubVolume !== undefined) setDubVolume(p.dubVolume)
    if (p.musicVolume !== undefined) setMusicVolume(p.musicVolume)
    if (p.music !== undefined) setMusicId(p.music)
    if (p.showOriginalSubs !== undefined) setShowOriginalSubs(p.showOriginalSubs)
    if (p.showSidePanel !== undefined) setShowSidePanel(p.showSidePanel)
    setPrefsLoaded(true)
    // ?video=<url> plays a self-hosted file (e.g. an R2 link) instead of the configured source.
    const override = new URLSearchParams(location.search).get('video')
    if (override) {
      setSources([{ type: 'url', url: override }, ...video.sources])
      setSourceIdx(0)
    }
  }, [langs, video.sources])
  useEffect(() => {
    if (!prefsLoaded) return
    const p: Prefs = { lang, voice: voiceByLang, origVolume, origMuted, dubVolume, musicVolume, music: musicId, showOriginalSubs, showSidePanel }
    localStorage.setItem(PREFS_KEY, JSON.stringify(p))
  }, [prefsLoaded, lang, voiceByLang, origVolume, origMuted, dubVolume, musicVolume, musicId, showOriginalSubs, showSidePanel])

  // ---- derived data for the selected language/voice ----
  const L = langs.find((l) => l.meta.code === lang) ?? langs[0]
  const voiceId = (L && voiceByLang[L.meta.code]) || L?.meta.defaultVoice
  const voice = L?.voices.find((v) => v.id === voiceId) ?? L?.voices[0]
  const subtitleCues = useMemo(() => (L ? buildSubtitleCues(L.segments, voice?.clips) : []), [L, voice])
  const termCards = useMemo(
    () => (L ? buildTermCards(L.terms, findMentions(L.terms, L.segments, source.cues, voice?.clips)) : []),
    [L, voice, source.cues],
  )
  const board = useMemo(() => (L ? [...L.board].sort((a, b) => a.start - b.start) : []), [L])
  const effectiveMusicId = musicId === undefined ? (video.music !== undefined ? video.music : music.default) : musicId
  const musicTrack = music.tracks.find((m) => m.id === effectiveMusicId) ?? null

  // ---- media source lifecycle ----
  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const ref = sources[sourceIdx]
    let cancelled = false
    let created: MediaSource | null = null
    setReady(false)
    const onReady = () => !cancelled && setReady(true)
    void (async () => {
      created =
        ref.type === 'youtube'
          ? await createYouTubeSource(host, ref.id, onReady)
          : createHtmlVideoSource(host, ref.url.startsWith('/') ? BASE + ref.url : ref.url, ref.poster, onReady)
      if (cancelled) created.destroy()
      else mediaRef.current = created
    })()
    return () => {
      cancelled = true
      created?.destroy()
      mediaRef.current = null
      host.innerHTML = ''
    }
  }, [sources, sourceIdx])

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
    m.setVolume(origVolume)
    m.setMuted(origMuted)
  }, [ready, origVolume, origMuted])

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

  // ---- clock ----
  useEffect(() => {
    let raf = 0
    let last = -1
    const loop = () => {
      const m = mediaRef.current
      if (m) {
        const now = m.currentTime()
        const isPlaying = m.isPlaying()
        dubRef.current?.tick(now, isPlaying, m.playbackRate())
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
        const d = m.duration()
        if (d && Math.abs(d - duration) > 1) setDuration(d)
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [duration])

  // ---- controls ----
  const togglePlay = useCallback(() => {
    const m = mediaRef.current
    if (!m) return
    if (m.isPlaying()) m.pause()
    else m.play()
  }, [])
  const seekBy = useCallback((d: number) => {
    const m = mediaRef.current
    if (m) m.seek(Math.max(0, m.currentTime() + d))
  }, [])
  const toggleFullscreen = useCallback(() => {
    const el = stageRef.current
    if (!el) return
    if (document.fullscreenElement) void document.exitFullscreen()
    else void el.requestFullscreen()
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input,select,textarea')) return
      if (e.code === 'Space' || e.key === 'k') {
        e.preventDefault()
        togglePlay()
      } else if (e.key === 'ArrowLeft') seekBy(-5)
      else if (e.key === 'ArrowRight') seekBy(5)
      else if (e.key === 'f') toggleFullscreen()
      else if (e.key === 'm') setOrigMuted((x) => !x)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [togglePlay, seekBy, toggleFullscreen])

  const sub = activeAt(subtitleCues, t)
  const orig = showOriginalSubs ? activeAt(source.cues, t) : undefined
  const boardNow = activeAt(board, t)
  const cards = visibleCards(termCards, t, 2)

  return (
    <div className={styles.wrap}>
      <div ref={stageRef} className={`${styles.stage} ${showSidePanel ? '' : styles.noSide}`}>
        <div className={styles.video}>
          <div ref={hostRef} className={styles.host} />
          {!ready && <div className={styles.loading}>Đang tải video…</div>}
        </div>

        {showSidePanel && (
          <aside className={styles.side}>
            <section className={styles.board}>
              <h3>{L?.meta.boardLabel ?? 'CHỮ TRÊN BẢNG'}</h3>
              {boardNow ? (
                <div key={boardNow.start} className={styles.fade}>
                  {boardNow.lines.map((line, i) => (
                    <p key={i}>{line}</p>
                  ))}
                </div>
              ) : (
                <p className={styles.muted}>—</p>
              )}
            </section>
            <section className={styles.terms}>
              <h3>{L?.meta.termsLabel ?? 'THUẬT NGỮ'}</h3>
              {cards.map((c) => (
                <div key={`${c.term.id}-${c.start}`} className={`${styles.card} ${styles.fade}`}>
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
          </aside>
        )}

        <div className={styles.subs}>
          <div className={styles.subMain}>{sub?.text ?? ''}</div>
          {showOriginalSubs && <div className={styles.subOrig}>{orig?.text ?? ''}</div>}
        </div>

        <div className={styles.controls}>
          <button className={styles.play} onClick={togglePlay} aria-label={playing ? 'Tạm dừng' : 'Phát'}>
            {playing ? '❚❚' : '▶'}
          </button>
          <button className={styles.skip} onClick={() => seekBy(-10)} aria-label="Lùi 10 giây">
            −10
          </button>
          <button className={styles.skip} onClick={() => seekBy(10)} aria-label="Tới 10 giây">
            +10
          </button>
          <input
            className={styles.seek}
            type="range"
            min={0}
            max={duration || 1}
            step={0.5}
            value={t}
            onChange={(e) => mediaRef.current?.seek(Number(e.target.value))}
            aria-label="Thanh thời gian"
          />
          <span className={styles.time}>
            {fmt(t)} / {fmt(duration)}
          </span>
          <button onClick={toggleFullscreen} aria-label="Toàn màn hình">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <path d="M1 5V1h4M9 1h4v4M13 9v4H9M5 13H1V9" />
            </svg>
          </button>
        </div>
      </div>

      <div className={styles.settings}>
        <label>
          Ngôn ngữ
          <select value={L?.meta.code} onChange={(e) => setLang(e.target.value)}>
            {langs.map((l) => (
              <option key={l.meta.code} value={l.meta.code}>
                {l.meta.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Giọng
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
            {!L?.voices.length && <option value="">(chưa có giọng)</option>}
          </select>
        </label>
        <label>
          Giọng lồng
          <input type="range" min={0} max={1} step={0.05} value={dubVolume} onChange={(e) => setDubVolume(Number(e.target.value))} />
        </label>
        <label>
          Tiếng gốc
          <span className={styles.row}>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={origVolume}
              disabled={origMuted}
              onChange={(e) => setOrigVolume(Number(e.target.value))}
            />
            <button className={origMuted ? styles.on : ''} onClick={() => setOrigMuted((m) => !m)}>
              {origMuted ? 'Đang tắt' : 'Tắt'}
            </button>
          </span>
        </label>
        <label>
          Nhạc nền
          <span className={styles.row}>
            <select value={effectiveMusicId ?? ''} onChange={(e) => setMusicId(e.target.value || null)}>
              <option value="">Không</option>
              {music.tracks.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={musicVolume}
              disabled={!musicTrack}
              onChange={(e) => setMusicVolume(Number(e.target.value))}
            />
          </span>
        </label>
        <label className={styles.check}>
          <input type="checkbox" checked={showOriginalSubs} onChange={(e) => setShowOriginalSubs(e.target.checked)} />
          Phụ đề gốc
        </label>
        <label className={styles.check}>
          <input type="checkbox" checked={showSidePanel} onChange={(e) => setShowSidePanel(e.target.checked)} />
          Bảng &amp; thuật ngữ
        </label>
        {sources.length > 1 && (
          <label>
            Nguồn video
            <select value={sourceIdx} onChange={(e) => setSourceIdx(Number(e.target.value))}>
              {sources.map((s, i) => (
                <option key={i} value={i}>
                  {s.type === 'youtube' ? 'YouTube' : 'Tự host'}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </div>
  )
}
