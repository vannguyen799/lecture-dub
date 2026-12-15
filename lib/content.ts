/** Server/CLI-side loaders for the JSON content tree (Node fs). Never import from client components. */
import fs from 'node:fs'
import path from 'node:path'
import type {
  BoardEntry,
  Chapter,
  Playlist,
  PlaylistContext,
  VideoStatus,
  LangBundle,
  LangMeta,
  MusicLibrary,
  Segment,
  SourceTrack,
  Term,
  VideoBundle,
  VideoMeta,
  VoiceTrack,
} from './types'

export const ROOT = process.env.LECTURE_DUB_ROOT ?? process.cwd()
export const CONTENT = path.join(ROOT, 'content')
export const PUBLIC = path.join(ROOT, 'public')

export const videoDir = (slug: string) => path.join(CONTENT, 'videos', slug)
export const langDir = (slug: string, lang: string) => path.join(videoDir(slug), 'langs', lang)
export const voicePath = (slug: string, lang: string, voice: string) => path.join(langDir(slug, lang), 'voices', `${voice}.json`)

export function readJson<T>(file: string, fallback?: T): T {
  if (!fs.existsSync(file)) {
    if (fallback !== undefined) return fallback
    throw new Error(`Missing ${path.relative(ROOT, file)}`)
  }
  return JSON.parse(fs.readFileSync(file, 'utf8')) as T
}

const isRowArray = (v: unknown): v is unknown[] => Array.isArray(v) && v.length > 0 && v.every((x) => x !== null && typeof x === 'object')
const rows = (arr: unknown[], indent: string) => `[\n${arr.map((x) => `${indent}  ${JSON.stringify(x)}`).join(',\n')}\n${indent}]`

/**
 * Stable, diff-friendly JSON: arrays of objects/tuples (top level, or a top-level property such as
 * `clips`/`cues`) are written one item per line, so a changed line shows up as a one-line diff.
 */
export function writeJson(file: string, data: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  let text: string
  if (isRowArray(data)) text = rows(data, '')
  else if (data && typeof data === 'object' && !Array.isArray(data)) {
    const body = Object.entries(data)
      .map(([k, v]) => `  ${JSON.stringify(k)}: ${isRowArray(v) ? rows(v, '  ') : JSON.stringify(v, null, 2).replace(/\n/g, '\n  ')}`)
      .join(',\n')
    text = `{\n${body}\n}`
  } else text = JSON.stringify(data, null, 2)
  fs.writeFileSync(file, `${text}\n`)
}

export function listVideos(): VideoMeta[] {
  const dir = path.join(CONTENT, 'videos')
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir)
    .filter((d) => fs.existsSync(path.join(dir, d, 'video.json')))
    .map((d) => readJson<VideoMeta>(path.join(dir, d, 'video.json')))
    .sort((a, b) => a.title.localeCompare(b.title))
}

export function listLangs(slug: string): string[] {
  const dir = path.join(videoDir(slug), 'langs')
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir).filter((d) => fs.existsSync(path.join(dir, d, 'lang.json')))
}

export function loadLang(slug: string, code: string): LangBundle {
  const dir = langDir(slug, code)
  const voicesDir = path.join(dir, 'voices')
  const voices = fs.existsSync(voicesDir)
    ? fs
        .readdirSync(voicesDir)
        .filter((f) => f.endsWith('.json'))
        .map((f) => readJson<VoiceTrack>(path.join(voicesDir, f)))
    : []
  return {
    meta: readJson<LangMeta>(path.join(dir, 'lang.json')),
    segments: readJson<Segment[]>(path.join(dir, 'segments.json')),
    board: readJson<BoardEntry[]>(path.join(dir, 'board.json'), []),
    terms: readJson<Term[]>(path.join(dir, 'terms.json'), []),
    chapters: readJson<Chapter[]>(path.join(dir, 'chapters.json'), []),
    voices,
  }
}

export function loadMusic(): MusicLibrary {
  return readJson<MusicLibrary>(path.join(CONTENT, 'music.json'), { default: null, tracks: [] })
}

export function loadVideo(slug: string): VideoBundle {
  const dir = videoDir(slug)
  return {
    video: readJson<VideoMeta>(path.join(dir, 'video.json')),
    source: readJson<SourceTrack>(path.join(dir, 'source.json')),
    langs: listLangs(slug).map((code) => loadLang(slug, code)),
    music: loadMusic(),
    playlist: playlistContext(slug),
  }
}

export const playlistPath = (slug: string) => path.join(CONTENT, 'playlists', `${slug}.json`)

export function listPlaylists(): Playlist[] {
  const dir = path.join(CONTENT, 'playlists')
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => readJson<Playlist>(path.join(dir, f)))
    .sort((a, b) => a.title.localeCompare(b.title))
}

/** Status of a video in its default language (see VideoStatus). */
export function videoStatus(slug: string): VideoStatus {
  const video = readJson<VideoMeta>(path.join(videoDir(slug), 'video.json'))
  if (!listLangs(slug).includes(video.defaultLang)) return 'ingested'
  const L = loadLang(slug, video.defaultLang)
  if (L.voices.some((v) => v.clips.length)) return 'voiced'
  const done = L.segments.length > 0 && L.segments.filter((s) => s.text.trim()).length / L.segments.length > 0.9
  return done ? 'translated' : 'ingested'
}

export const videoMeta = (slug: string) => readJson<VideoMeta>(path.join(videoDir(slug), 'video.json'))

export function playlistItems(p: Playlist) {
  return p.items
    .filter((s) => fs.existsSync(path.join(videoDir(s), 'video.json')))
    .map((s) => {
      const v = readJson<VideoMeta>(path.join(videoDir(s), 'video.json'))
      return { slug: s, title: v.title, i18n: v.i18n, status: videoStatus(s) }
    })
}

/** First playlist containing the video. */
export function playlistContext(slug: string): PlaylistContext | undefined {
  const p = listPlaylists().find((x) => x.items.includes(slug))
  if (!p) return undefined
  const items = playlistItems(p)
  return { slug: p.slug, title: p.title, i18n: p.i18n, index: items.findIndex((i) => i.slug === slug), items }
}
