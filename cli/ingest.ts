/**
 * ingest <youtube-url|id> --slug <slug> [--lang vi] [--title ...] [--src-lang en]
 * Downloads metadata + word-level captions (json3) with yt-dlp, writes video.json, words.json,
 * source.json (display cues, ASR fixes from fixes.json applied) and seeds langs/<lang>/segments.json.
 * Re-running keeps existing translations: it only rewrites source.json (handy after editing fixes.json).
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { langDir, readJson, videoDir, writeJson } from '@/lib/content'
import { parseJson3, wordsToCues, wordsToSegments, type Fix, type Word } from '@/lib/transcript'
import type { LangMeta, SourceTrack, VideoMeta } from '@/lib/types'
import { run, str, type Args } from './util'

const LANG_NAMES: Record<string, string> = { vi: 'Tiếng Việt', en: 'English', ja: '日本語', ko: '한국어', zh: '中文', fr: 'Français', es: 'Español' }

export function ytId(s: string): string {
  const m = s.match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/) ?? s.match(/^([\w-]{11})$/)
  if (!m) throw new Error(`Not a YouTube URL/id: ${s}`)
  return m[1]
}

export async function ingest(a: Args): Promise<void> {
  const input = a._[1]
  const slug = str(a.slug)
  if (!input || !slug) throw new Error('usage: ingest <youtube-url> --slug <slug> [--lang vi] [--src-lang en]')
  const id = ytId(input)
  const lang = str(a.lang) ?? 'vi'
  const srcLang = str(a['src-lang']) ?? 'en'
  const dir = videoDir(slug)
  fs.mkdirSync(dir, { recursive: true })

  const wordsFile = path.join(dir, 'words.json')
  if (!fs.existsSync(wordsFile) || a.refetch) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ingest-'))
    const bin = process.env.YTDLP_BIN ?? 'yt-dlp'
    const cookies = process.env.YTDLP_COOKIES ? ['--cookies', process.env.YTDLP_COOKIES] : []
    run(bin, [
      ...cookies,
      '--skip-download',
      '--write-info-json',
      '--write-auto-subs',
      '--sub-langs', `${srcLang}-orig,${srcLang}`,
      '--sub-format', 'json3',
      '-o', path.join(tmp, 'v'),
      `https://www.youtube.com/watch?v=${id}`,
    ])
    const info = JSON.parse(fs.readFileSync(path.join(tmp, 'v.info.json'), 'utf8')) as { title: string; duration: number; description?: string }
    const cap = [`v.${srcLang}-orig.json3`, `v.${srcLang}.json3`].map((f) => path.join(tmp, f)).find((f) => fs.existsSync(f))
    if (!cap) throw new Error('No captions found for the source language')
    const words = parseJson3(JSON.parse(fs.readFileSync(cap, 'utf8')))
    writeJson(wordsFile, words)
    const vf = path.join(dir, 'video.json')
    if (!fs.existsSync(vf)) {
      const meta: VideoMeta = {
        slug,
        title: str(a.title) ?? info.title,
        description: info.description?.split('\n')[0],
        sources: [{ type: 'youtube', id }, { type: 'url', url: '', label: 'Backup' }],
        duration: info.duration,
        sourceLang: srcLang,
        defaultLang: lang,
      }
      writeJson(vf, meta)
    }
    fs.rmSync(tmp, { recursive: true, force: true })
  }

  const words = readJson<Word[]>(wordsFile)
  const fixes = readJson<Fix[]>(path.join(dir, 'fixes.json'), [])
  const source: SourceTrack = { lang: srcLang, cues: wordsToCues(words, fixes) }
  writeJson(path.join(dir, 'source.json'), source)

  const ld = langDir(slug, lang)
  if (!fs.existsSync(path.join(ld, 'segments.json'))) {
    writeJson(path.join(ld, 'segments.json'), wordsToSegments(words, fixes))
    const meta: LangMeta = { code: lang, name: LANG_NAMES[lang] ?? lang, defaultVoice: '' }
    writeJson(path.join(ld, 'lang.json'), meta)
    writeJson(path.join(ld, 'board.json'), [])
    writeJson(path.join(ld, 'terms.json'), [])
  }
  console.log(`${slug}: ${words.length} words → ${source.cues.length} cues; segments in ${path.relative(process.cwd(), ld)}`)
}
