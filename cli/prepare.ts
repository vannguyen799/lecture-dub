/**
 * prepare <slug>   — phase-1 helper for agents: downloads a 480p copy of the video to $DUB_WORK/<slug>/ (outside the
 * repo), builds timestamped contact sheets (3×3 frames, one frame per --every seconds, default 10) and prints
 * speaking-rate stats + pause list used for segmenting and the speaker profile.
 * clean <slug>     — deletes that work folder (do it when the video's phase 1 is committed).
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { readJson, videoDir } from '@/lib/content'
import type { Word } from '@/lib/transcript'
import type { VideoMeta } from '@/lib/types'
import { run, str, type Args } from './util'

export const workDir = (slug: string) => path.join(process.env.DUB_WORK ?? path.join(os.homedir(), 'dubwork'), slug)
const FONT = process.env.DUB_FONT ?? path.join(os.homedir(), '.fonts', 'BeVietnamPro-SemiBold.ttf')

export function prepare(a: Args): void {
  const slug = a._[1]
  if (!slug) throw new Error('usage: prepare <slug> [--every 10]')
  const video = readJson<VideoMeta>(path.join(videoDir(slug), 'video.json'))
  const yt = video.sources.find((s) => s.type === 'youtube')
  const dir = workDir(slug)
  const sheets = path.join(dir, 'sheets')
  fs.mkdirSync(sheets, { recursive: true })
  const mp4 = path.join(dir, 'video.mp4')
  if (!fs.existsSync(mp4)) {
    if (!yt) throw new Error('no youtube source to download')
    const bin = process.env.YTDLP_BIN ?? 'yt-dlp'
    const cookies = process.env.YTDLP_COOKIES ? ['--cookies', process.env.YTDLP_COOKIES] : []
    run(bin, [...cookies, '-f', 'bv*[height<=480][ext=mp4]+ba[ext=m4a]/b[height<=480]/b', '--merge-output-format', 'mp4', '-o', mp4, `https://www.youtube.com/watch?v=${yt.id}`])
  }
  const every = Number(str(a.every) ?? 10)
  if (!fs.readdirSync(sheets).length) {
    const draw = fs.existsSync(FONT) ? `,drawtext=fontfile=${FONT}:text='%{pts\\:hms}':x=8:y=8:fontsize=22:fontcolor=white:box=1:boxcolor=black@0.6` : ''
    run('ffmpeg', ['-v', 'error', '-i', mp4, '-vf', `fps=1/${every},scale=640:-2${draw},tile=3x3:padding=4`, '-q:v', '4', path.join(sheets, 'sheet_%03d.jpg')])
  }
  const words = readJson<Word[]>(path.join(videoDir(slug), 'words.json'))
  const speechSec = words.length ? (words[words.length - 1][0] - words[0][0]) / 1000 : 0
  const pauses = words.slice(1).filter((w, i) => w[0] - words[i][0] > 1500).length
  const n = fs.readdirSync(sheets).length
  console.log(`video: ${mp4}`)
  console.log(`sheets: ${sheets}/sheet_001.jpg … sheet_${String(n).padStart(3, '0')}.jpg (9 frames each, every ${every}s → sheet k covers ${every * 9}s from ${every * 9}·(k−1))`)
  console.log(`words: ${words.length}, wpm ≈ ${Math.round(words.length / (speechSec / 60))}, pauses > 1.5 s: ${pauses}`)
}

export function clean(a: Args): void {
  const slug = a._[1]
  if (!slug) throw new Error('usage: clean <slug>')
  fs.rmSync(workDir(slug), { recursive: true, force: true })
  console.log(`removed ${workDir(slug)}`)
}
