/**
 * ingest-playlist <youtube-playlist-url> --slug <playlist-slug> [--prefix game-theory] [--skip id1,id2] [--lang vi]
 * Writes content/playlists/<slug>.json and ingests every video (captions only; translation comes later).
 * Video slugs: <prefix>-<NN>-<title-after-colon>, NN = position (01, 02…). Existing videos are reused by YouTube id.
 */
import fs from 'node:fs'
import path from 'node:path'

const fs_exists = (f: string) => fs.existsSync(f)
import { listVideos, playlistPath, readJson, videoDir, writeJson } from '@/lib/content'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
import type { Playlist } from '@/lib/types'
import { ingest } from './ingest'
import { run, str, type Args } from './util'

export const kebab = (s: string) =>
  s
    .replace(/['’]/g, '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

export async function ingestPlaylist(a: Args): Promise<void> {
  const url = a._[1]
  const slug = str(a.slug)
  if (!url || !slug) throw new Error('usage: ingest-playlist <url> --slug <slug> [--prefix p] [--skip id1,id2]')
  const prefix = str(a.prefix) ?? slug
  const skip = new Set(str(a.skip)?.split(',') ?? [])
  const bin = process.env.YTDLP_BIN ?? 'yt-dlp'
  const cookies = process.env.YTDLP_COOKIES ? ['--cookies', process.env.YTDLP_COOKIES] : []
  const pl = JSON.parse(run(bin, [...cookies, '--flat-playlist', '-J', url]).toString()) as {
    id: string
    title: string
    description?: string
    entries: { id: string; title: string }[]
  }
  const byYt = new Map(listVideos().flatMap((v) => v.sources.filter((s) => s.type === 'youtube').map((s) => [s.id, v.slug] as const)))
  const prev = fs_exists(playlistPath(slug)) ? readJson<Playlist>(playlistPath(slug)) : undefined
  const items: string[] = []
  let n = 0
  const failed: string[] = []
  for (const e of pl.entries) {
    if (skip.has(e.id)) continue
    n++
    const existing = byYt.get(e.id)
    const name = (e.title.split(':').slice(1).join(':') || e.title).replace(/\(re-?upload\)/i, '')
    const vs = existing ?? `${prefix}-${String(n).padStart(2, '0')}-${kebab(name)}`.slice(0, 80)
    items.push(vs)
    if (existing) {
      console.log(`= ${vs}`)
      continue
    }
    if (fs.existsSync(path.join(videoDir(vs), 'source.json'))) {
      console.log(`= ${vs}`)
      continue
    }
    console.log(`+ ${vs}`)
    for (let attempt = 0; ; attempt++) {
      try {
        await ingest({ _: ['ingest', e.id], slug: vs, lang: str(a.lang) ?? 'vi' })
        break
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        if (attempt < 2 && /429|Too Many/.test(msg)) {
          console.log(`  rate-limited, waiting ${60 * (attempt + 1)} s`)
          await sleep(60_000 * (attempt + 1))
          continue
        }
        failed.push(`${vs}: ${msg.split('\n').filter((l) => l.includes('ERROR')).join(' ') || msg.slice(-200)}`)
        break
      }
    }
    await sleep(Number(str(a.delay) ?? 15) * 1000) // be gentle with YouTube
  }
  const out: Playlist = { slug, title: prev?.title ?? pl.title, description: prev?.description ?? pl.description, youtubeList: pl.id, items }
  writeJson(playlistPath(slug), out)
  console.log(`${slug}: ${items.length} videos → ${path.relative(process.cwd(), playlistPath(slug))}`)
  if (failed.length) {
    console.log(`failed (re-run the same command later to retry):\n  ${failed.join('\n  ')}`)
    process.exitCode = 1
  }
}
