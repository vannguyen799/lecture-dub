/**
 * Content model — everything lives as JSON under content/ (no database).
 *
 * content/
 *   music.json                                   MusicLibrary
 *   playlists/<slug>.json                        Playlist      (ordered video slugs)
 *   videos/<slug>/video.json                     VideoMeta
 *   videos/<slug>/source.json                    SourceTrack   (original-language cues)
 *   videos/<slug>/langs/<code>/lang.json         LangMeta
 *   videos/<slug>/langs/<code>/segments.json     Segment[]     (translation, source timing)
 *   videos/<slug>/langs/<code>/board.json        BoardEntry[]  (on-screen text, translated)
 *   videos/<slug>/langs/<code>/terms.json        Term[]        (glossary)
 *   videos/<slug>/langs/<code>/chapters.json     Chapter[]     (optional)
 *   videos/<slug>/langs/<code>/lexicon.json      LexiconEntry[] (pronunciation for TTS, optional)
 *   videos/<slug>/langs/<code>/voices/<id>.json  VoiceTrack    (TTS config + placed clips)
 * public/media/<slug>/<code>/<voiceId>/*.mp3     dub clips (served as static files)
 * public/music/*.mp3                             background music
 */

export type VideoSourceRef =
  | { type: 'youtube'; id: string }
  /**
   * Self-hosted / backup file (R2, Drive direct link, path under public/…). An empty `url` is a placeholder to fill in
   * later and is ignored by the player. The player falls back to the next source when one fails to load.
   */
  | { type: 'url'; url: string; poster?: string; label?: string }

/** Title/description of a video or playlist in one more language. */
export interface LocalizedText {
  title?: string
  description?: string
}

/**
 * Per-UI-language titles and descriptions, keyed by language code (e.g. { en: {...} }). `title`/`description`
 * themselves are in the video's `defaultLang`; the site picks `i18n[uiLang]` when it exists.
 */
export type TextVariants = Record<string, LocalizedText>

export interface VideoMeta {
  slug: string
  title: string
  description?: string
  i18n?: TextVariants
  /** Primary source + optional alternatives (the player can switch). */
  sources: VideoSourceRef[]
  /** Seconds. */
  duration: number
  sourceLang: string
  /** Language shown by default. */
  defaultLang: string
  /** Music track id from content/music.json, overrides the library default. null = none. */
  music?: string | null
  tags?: string[]
  /** Original speaker — language-neutral input for choosing/designing any dub voice later. */
  speaker?: SpeakerProfile
}

export interface SpeakerProfile {
  name: string
  gender: 'male' | 'female'
  /** Apparent age range, e.g. "45-55". */
  age: string
  /** Accent / origin of the original speech, e.g. "Chinese-Canadian English". */
  accent?: string
  energy: 'low' | 'medium' | 'high'
  /** Original speaking rate, words per minute (from words.json). */
  wpm: number
  /** Free description of delivery: humour, pauses, emphasis habits… */
  style: string
}

export interface Chapter {
  start: number
  title: string
}

/** Spoken-form rule applied before TTS (whole-word, case-sensitive). */
export interface LexiconEntry {
  match: string
  say: string
  note?: string
}

export interface Playlist {
  slug: string
  title: string
  description?: string
  i18n?: TextVariants
  /** YouTube playlist id, when imported from one. */
  youtubeList?: string
  /** Video slugs in order. */
  items: string[]
}

/** Voice-neutral delivery cues. Providers map them (ElevenLabs v3 → audio tags) or ignore them. */
export type Delivery =
  | 'curious'
  | 'questioning'
  | 'emphatic'
  | 'excited'
  | 'serious'
  | 'calm'
  | 'ironic'
  | 'amused'
  | 'laughing'
  | 'dramatic'
  | 'sad'
  | 'angry'
  | 'whisper'

export interface Cue {
  id: number
  /** Seconds. */
  start: number
  end: number
  text: string
}

export interface SourceTrack {
  lang: string
  /** Display cues of the original speech (short, sentence-ish). */
  cues: Cue[]
}

export interface LangMeta {
  code: string
  /** Native name, e.g. "Tiếng Việt". */
  name: string
  /** Empty until a voice has been generated (phase 2). */
  defaultVoice: string
  /**
   * Target-language voice brief: what a fitting dub voice sounds like (gender, age, timbre, energy, pace, what to avoid).
   * Used as the prompt when choosing, designing or cloning a voice later.
   */
  voiceBrief?: string
  /** Label shown above the board panel, e.g. "CHỮ TRÊN BẢNG". */
  boardLabel?: string
  termsLabel?: string
}

/** One translated line. start/end = the original speech span it covers. */
export interface Segment {
  id: number
  start: number
  end: number
  /** Original text (for reference/editing; display uses source.json cues). */
  src: string
  /** Display text (subtitle). Also spoken, unless `say` is given. */
  text: string
  /** Spoken form when it must differ from the display text (numbers, abbreviations, foreign names). */
  say?: string
  /** How the line is delivered in the original (0–2 cues). */
  delivery?: Delivery[]
}

export interface BoardEntry {
  start: number
  end: number
  lines: string[]
}

export interface Term {
  id: string
  /** Shown as the card title — the form used in the translation. */
  label: string
  /** Original-language form, shown small when it differs from label. */
  original?: string
  explain: string
  /** Case-insensitive phrases detected in the translated text. */
  matchTarget: string[]
  /** Case-insensitive phrases detected in the original cues. */
  matchSource: string[]
}

export interface VoiceClip {
  seg: number
  /** Path under public/, e.g. /media/<slug>/vi/<voice>/0001-ab12.mp3 */
  file: string
  /** Placement on the video timeline (seconds). */
  t0: number
  /** Clip duration after time-fitting (seconds). */
  dur: number
  /** Hash of text + voice config that produced the clip (cache key). */
  hash: string
}

export interface VoiceTrack {
  id: string
  name: string
  provider: 'elevenlabs' | 'edge' | 'piper' | 'vieneu'
  /** Provider-specific voice id. */
  voiceRef: string
  model?: string
  settings?: Record<string, number | string | boolean>
  /** Gain applied in the player (1 = as generated). */
  gain?: number
  notes?: string
  /**
   * `"ci"` = GitHub Actions (`.github/workflows/dub-render.yml`) renders this voice's new/changed lines on push and
   * commits the clips back. Only free providers (`CI_PROVIDERS`, i.e. VieNeu) may be marked.
   */
  render?: 'ci'
  clips: VoiceClip[]
}

export interface MusicTrack {
  id: string
  title: string
  /** Path under public/, e.g. /music/calm-piano.mp3 */
  file: string
  /** Default relative volume 0..1. */
  volume?: number
}

export interface MusicLibrary {
  default: string | null
  tracks: MusicTrack[]
}

/** Everything the player needs for one language. */
export interface LangBundle {
  meta: LangMeta
  segments: Segment[]
  board: BoardEntry[]
  terms: Term[]
  chapters: Chapter[]
  voices: VoiceTrack[]
}

/** ingested = original subtitles only · translated = target text ready (phase 1) · voiced = has a dub voice (phase 2). */
export type VideoStatus = 'ingested' | 'translated' | 'voiced'

export interface PlaylistItemRef {
  slug: string
  title: string
  i18n?: TextVariants
  status: VideoStatus
}

export interface PlaylistContext {
  slug: string
  title: string
  i18n?: TextVariants
  index: number
  items: PlaylistItemRef[]
}

export interface VideoBundle {
  video: VideoMeta
  source: SourceTrack
  langs: LangBundle[]
  music: MusicLibrary
  playlist?: PlaylistContext
}
