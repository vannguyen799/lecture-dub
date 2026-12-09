/**
 * Content model — everything lives as JSON under content/ (no database).
 *
 * content/
 *   music.json                                   MusicLibrary
 *   videos/<slug>/video.json                     VideoMeta
 *   videos/<slug>/source.json                    SourceTrack   (original-language cues)
 *   videos/<slug>/langs/<code>/lang.json         LangMeta
 *   videos/<slug>/langs/<code>/segments.json     Segment[]     (translation, source timing)
 *   videos/<slug>/langs/<code>/board.json        BoardEntry[]  (on-screen text, translated)
 *   videos/<slug>/langs/<code>/terms.json        Term[]        (glossary)
 *   videos/<slug>/langs/<code>/voices/<id>.json  VoiceTrack    (TTS config + placed clips)
 * public/media/<slug>/<code>/<voiceId>/*.mp3     dub clips (served as static files)
 * public/music/*.mp3                             background music
 */

export type VideoSourceRef =
  | { type: 'youtube'; id: string }
  /** Self-hosted file (e.g. R2 public/presigned URL, or a path under public/). */
  | { type: 'url'; url: string; poster?: string }

export interface VideoMeta {
  slug: string
  title: string
  description?: string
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
}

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
  defaultVoice: string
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
  text: string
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
  provider: 'elevenlabs' | 'edge' | 'piper'
  /** Provider-specific voice id. */
  voiceRef: string
  model?: string
  settings?: Record<string, number | string | boolean>
  /** Gain applied in the player (1 = as generated). */
  gain?: number
  notes?: string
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
  voices: VoiceTrack[]
}

export interface VideoBundle {
  video: VideoMeta
  source: SourceTrack
  langs: LangBundle[]
  music: MusicLibrary
}
