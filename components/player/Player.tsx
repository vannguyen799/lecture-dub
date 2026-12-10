'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { activeAt, buildSubtitleCues, buildTermCards, findMentions, lastStartingBefore, visibleCards } from '@/lib/timeline'
import type { VideoBundle, VideoSourceRef } from '@/lib/types'
import Board from './Board'
import { DubEngine, SmoothClock } from './dubEngine'
import { IconBack, IconFull, IconFwd, IconGear, IconList, IconNext, IconPause, IconPlay, IconPrev } from './icons'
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

const sourceLabel = (s: VideoSourceRef) => (s.type === 'youtube' ? 'YouTube' : s.label || 'Dự phòng')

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

  const usable = (list: VideoSourceRef[]) => list.filter((x) => x.type === 'youtube' || x.url.trim())
  const [sources, setSources] = useState<VideoSourceRef[]>(() => usable(video.sources))
  const [sourceNote, setSourceNote] = useState<string | null>(null)
  const [sourceIdx, setSourceIdx] = useState(0)
  const [ready, setReady] = useState(false)
  const [t, setT] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [duration, setDuration] = useState(video.duration)
  const [popup, setPopup] = useState<Popup>(null)

  const [lang, setLang] = useState(video.defaultLang)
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
  const autoplayRef = useRef(false)

  // ---- preferences (localStorage) + URL params ----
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
    const p: Prefs = { lang, voice: voiceByLang, origVolume, origMuted, dubVolume, musicVolume, music: musicId, showOriginalSubs, showSidePanel, autoNext }
    localStorage.setItem(PREFS_KEY, JSON.stringify(p))
  }, [prefsLoaded, lang, voiceByLang, origVolume, origMuted, dubVolume, musicVolume, musicId, showOriginalSubs, showSidePanel, autoNext])

  // ---- derived data for the selected language/voice ----
  const L = langs.find((l) => l.meta.code === lang) ?? langs[0]
  const voiceId = (L && voiceByLang[L.meta.code]) || L?.meta.defaultVoice
  const voice = L?.voices.find((v) => v.id === voiceId) ?? L?.voices[0]
  const hasVoice = Boolean(voice?.clips.length)
  const translated = Boolean(L && L.segments.some((s) => s.text.trim()))
  const subtitleCues = useMemo(() => (L ? buildSubtitleCues(L.segments, voice?.clips) : []), [L, voice])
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

  // ---- media source lifecycle ----
  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const ref = sources[sourceIdx]
    let cancelled = false
    let created: MediaSource | null = null
    let isReady = false
    setReady(false)
    // Fail over to the next source when this one errors or never becomes ready.
    const failover = (why: string) => {
      if (cancelled || sourceIdx + 1 >= sources.length) return
      setSourceNote(`${sourceLabel(ref)} lỗi (${why}) — đã chuyển sang ${sourceLabel(sources[sourceIdx + 1])}`)
      setSourceIdx(sourceIdx + 1)
    }
    const timer = window.setTimeout(() => !isReady && failover('không tải được'), 20000)
    const onError = (code: number) => failover(`mã ${code}`)
    const onReady = () => {
      if (cancelled) return
      isReady = true
      setReady(true)
      const q = Number(new URLSearchParams(location.search).get('t'))
      if (q > 0) created?.seek(q)
      if (autoplayRef.current) created?.play()
    }
    void (async () => {
      created =
        ref.type === 'youtube'
          ? await createYouTubeSource(host, ref.id, onReady, onError)
          : createHtmlVideoSource(host, ref.url.startsWith('/') ? BASE + ref.url : ref.url, ref.poster, onReady, onError)
      if (cancelled) created.destroy()
      else mediaRef.current = created
    })()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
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
        const d = m.duration()
        if (d && Math.abs(d - duration) > 1) setDuration(d)
        const ended = m.ended()
        if (ended && !endedRef.current) {
          const { autoNext: on, nextItem: nx, goTo: go } = autoNextRef.current
          if (on && nx) go(nx.slug, true)
        }
        endedRef.current = ended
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
  const seekTo = useCallback((x: number) => mediaRef.current?.seek(x), [])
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
      else if (e.key === 'Escape') setPopup(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [togglePlay, seekBy, toggleFullscreen])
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
  const origCue = activeAt(source.cues, t)
  const mainText = translated ? sub?.text : origCue?.text
  const origText = translated && showOriginalSubs ? origCue?.text : undefined
  const boardNow = activeAt(board, t)
  const cards = visibleCards(termCards, t, 2)
  const chapterSpans = useMemo(() => chapters.map((c) => ({ start: c.start, end: Infinity })), [chapters])
  const chapterIdx = lastStartingBefore(chapterSpans, t)
  const chapter = chapterIdx >= 0 ? chapters[chapterIdx] : undefined
  const sideHasContent = board.length > 0 || (L?.terms.length ?? 0) > 0

  return (
    <div className={styles.wrap}>
      <div ref={stageRef} className={`${styles.stage} ${showSidePanel && sideHasContent ? '' : styles.noSide}`}>
        <div className={styles.video}>
          <div ref={hostRef} className={styles.host} />
          {!ready && <div className={styles.loading}>Đang tải video…</div>}
        </div>

        {showSidePanel && sideHasContent && (
          <aside className={styles.side}>
            <section className={styles.boardBox}>
              <h3>{L?.meta.boardLabel ?? 'Trên bảng'}</h3>
              {boardNow ? <Board lines={boardNow.lines} /> : <p className={styles.muted}>—</p>}
            </section>
            {cards.length > 0 && (
              <section className={styles.terms}>
                <h3>{L?.meta.termsLabel ?? 'Thuật ngữ'}</h3>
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

        <div className={styles.subs}>
          <div className={styles.subMain}>{mainText ?? ''}</div>
          {translated && showOriginalSubs && <div className={styles.subOrig}>{origText ?? ''}</div>}
        </div>

        <div className={styles.controls}>
          {prevItem && (
            <button className={styles.icon} onClick={() => goTo(prevItem.slug, false)} title={`Bài trước: ${prevItem.title}`} aria-label="Bài trước">
              <IconPrev />
            </button>
          )}
          <button className={styles.icon} onClick={togglePlay} aria-label={playing ? 'Tạm dừng' : 'Phát'}>
            {playing ? <IconPause /> : <IconPlay />}
          </button>
          {nextItem && (
            <button className={styles.icon} onClick={() => goTo(nextItem.slug, false)} title={`Bài sau: ${nextItem.title}`} aria-label="Bài sau">
              <IconNext />
            </button>
          )}
          <button className={`${styles.icon} ${styles.skip}`} onClick={() => seekBy(-10)} aria-label="Lùi 10 giây">
            <IconBack />
          </button>
          <button className={`${styles.icon} ${styles.skip}`} onClick={() => seekBy(10)} aria-label="Tới 10 giây">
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
              aria-label="Thanh thời gian"
            />
            {chapters.map((c, i) =>
              i > 0 ? <span key={i} className={styles.tick} style={{ left: `${(c.start / (duration || 1)) * 100}%` }} /> : null,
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
              aria-label="Các chương"
              title={chapter?.title}
            >
              <IconList />
            </button>
          )}
          <button
            data-popup-toggle
            className={`${styles.icon} ${popup === 'settings' ? styles.active : ''}`}
            onClick={() => setPopup((p) => (p === 'settings' ? null : 'settings'))}
            aria-label="Cài đặt"
          >
            <IconGear />
          </button>
          <button className={styles.icon} onClick={toggleFullscreen} aria-label="Toàn màn hình">
            <IconFull />
          </button>

          {popup === 'chapters' && (
            <div ref={popupRef} className={styles.popup} role="dialog" aria-label="Các chương">
              <div className={styles.popupTitle}>Chương</div>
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
            <div ref={popupRef} className={styles.popup} role="dialog" aria-label="Cài đặt">
              <label className={styles.field}>
                <span>Ngôn ngữ</span>
                <select value={L?.meta.code} onChange={(e) => setLang(e.target.value)}>
                  {langs.map((l) => (
                    <option key={l.meta.code} value={l.meta.code}>
                      {l.meta.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
                <span>Giọng lồng</span>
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
                  {!L?.voices.length && <option value="">Chưa có — đang phát tiếng gốc</option>}
                </select>
              </label>
              {hasVoice && (
                <label className={styles.field}>
                  <span>Âm lượng giọng lồng</span>
                  <input type="range" min={0} max={1} step={0.05} value={dubVolume} onChange={(e) => setDubVolume(Number(e.target.value))} />
                </label>
              )}
              <div className={styles.field}>
                <span>Tiếng gốc</span>
                <span className={styles.row}>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={volToSlider(origVol)}
                    disabled={!hasVoice || origMuted}
                    onChange={(e) => setOrigVolume(sliderToVol(Number(e.target.value)))}
                    aria-label="Âm lượng tiếng gốc"
                  />
                  {hasVoice && (
                    <button className={styles.toggle} onClick={() => setOrigMuted((m) => !m)}>
                      {origMuted ? 'Bật' : 'Tắt'}
                    </button>
                  )}
                </span>
              </div>
              <div className={styles.field}>
                <span>Nhạc nền</span>
                <span className={styles.row}>
                  <select value={effectiveMusicId ?? ''} onChange={(e) => setMusicId(e.target.value || null)} aria-label="Nhạc nền">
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
                    step={0.01}
                    value={volToSlider(musicVolume)}
                    disabled={!musicTrack}
                    onChange={(e) => setMusicVolume(sliderToVol(Number(e.target.value)))}
                    aria-label="Âm lượng nhạc nền"
                  />
                </span>
              </div>
              <label className={styles.check}>
                <input type="checkbox" checked={showOriginalSubs} onChange={(e) => setShowOriginalSubs(e.target.checked)} />
                Phụ đề gốc
              </label>
              <label className={styles.check}>
                <input type="checkbox" checked={showSidePanel} onChange={(e) => setShowSidePanel(e.target.checked)} />
                Bảng &amp; thuật ngữ
              </label>
              {playlist && (
                <label className={styles.check}>
                  <input type="checkbox" checked={autoNext} onChange={(e) => setAutoNext(e.target.checked)} />
                  Tự phát bài tiếp
                </label>
              )}
              {sources.length > 1 && (
                <label className={styles.field}>
                  <span>Nguồn video</span>
                  <select
                    value={sourceIdx}
                    onChange={(e) => {
                      setSourceNote(null)
                      setSourceIdx(Number(e.target.value))
                    }}
                  >
                    {sources.map((s, i) => (
                      <option key={i} value={i}>
                        {sourceLabel(s)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}
        </div>
      </div>

      {(chapter || !translated || !hasVoice || sourceNote) && (
        <div className={styles.meta}>
          {sourceNote && <span className={styles.badge}>{sourceNote}</span>}
          {chapter && <span>{chapter.title}</span>}
          {!translated && <span className={styles.badge}>Chưa dịch — đang hiện phụ đề gốc</span>}
          {translated && !hasVoice && <span className={styles.badge}>Chưa lồng tiếng</span>}
        </div>
      )}
    </div>
  )
}
