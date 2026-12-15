/**
 * tts <slug> <lang> <voiceId> [--ids 3,7,12] [--changed] [--force] [--concurrency 3]
 * Generates one clip per non-empty segment. Raw provider output is cached in .cache/tts/<hash>.mp3 keyed by
 * (provider, voice, model, settings, lang, text) — only changed lines cost API credits. Then all clips are
 * re-placed on the timeline (lib/fit.ts), encoded to public/media/<slug>/<lang>/<voice>/ and the voice json updated.
 * `--changed` limits synthesis to lines whose committed clip is missing or stale (hash differs) — it needs no raw cache,
 * so CI (no .cache/tts from earlier runs) only renders what changed.
 */
import fs from 'node:fs'
import path from 'node:path'
import { langDir, loadLang, PUBLIC, readJson, ROOT, videoDir, voicePath, writeJson } from '@/lib/content'
import { placeClips } from '@/lib/fit'
import type { LexiconEntry, Segment, VideoMeta, VoiceClip, VoiceTrack } from '@/lib/types'
import { closeProviders, providers } from './providers'
import { ENCODE_VERSION, encodeClip, pool, probeDuration, sha, str, type Args } from './util'

const CACHE = path.join(ROOT, '.cache', 'tts')

const TAG_MODELS = /v3|v4/

/** Spoken text for one segment: `say` ?? `text`, lexicon applied, delivery cues as audio tags where supported. */
export function speakable(seg: Pick<Segment, 'text' | 'say' | 'delivery'>, voice: VoiceTrack, lexicon: readonly LexiconEntry[] = []): string {
  let t = (seg.say ?? seg.text).replace(/\s+/g, ' ').trim()
  for (const e of lexicon) t = t.replace(new RegExp(`(?<![\\p{L}\\p{N}])${e.match.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'gu'), e.say)
  if (voice.provider === 'vieneu') {
    // VieNeu knows only a few non-verbal cues: laugh / sigh.
    const d = seg.delivery ?? []
    const cue = d.includes('laughing') ? '[cười] ' : d.includes('sad') ? '[thở dài] ' : ''
    return cue + t.replace(/\[[^\]]*\]\s*/g, '')
  }
  const tags = voice.provider === 'elevenlabs' && TAG_MODELS.test(voice.model ?? 'eleven_v3')
  if (!tags) return t.replace(/\[[^\]]*\]\s*/g, '')
  const cues = (seg.delivery ?? []).slice(0, 2).map((d) => `[${d}]`).join(' ')
  return cues ? `${cues} ${t}` : t
}

export const clipHash = (seg: Pick<Segment, 'text' | 'say' | 'delivery'>, voice: VoiceTrack, lang: string, lexicon: readonly LexiconEntry[] = []) =>
  sha(JSON.stringify([voice.provider, voice.voiceRef, voice.model ?? '', voice.settings ?? {}, lang, speakable(seg, voice, lexicon)]))

/** Providers that are free to run unattended in CI (no API key, no cost). */
export const CI_PROVIDERS: ReadonlySet<VoiceTrack['provider']> = new Set(['vieneu'])

/** Segment ids (with text) whose clip is missing or no longer matches the line/voice → need (re)generation. */
export function pendingIds(segments: readonly Segment[], voice: VoiceTrack, lang: string, lexicon: readonly LexiconEntry[] = []): number[] {
  const bySeg = new Map(voice.clips.map((c) => [c.seg, c.hash]))
  return segments.filter((s) => s.text.trim() && bySeg.get(s.id) !== clipHash(s, voice, lang, lexicon)).map((s) => s.id)
}

export async function tts(a: Args): Promise<void> {
  const [, slug, lang, voiceId] = a._
  if (!slug || !lang || !voiceId) throw new Error('usage: tts <slug> <lang> <voiceId> [--ids 1,2] [--force]')
  const vp = voicePath(slug, lang, voiceId)
  const voice = readJson<VoiceTrack>(vp)
  const video = readJson<VideoMeta>(path.join(videoDir(slug), 'video.json'))
  const { segments } = loadLang(slug, lang)
  const lexicon = readJson<LexiconEntry[]>(path.join(langDir(slug, lang), 'lexicon.json'), [])
  let only = str(a.ids)?.split(',').map(Number)
  if (a.changed) {
    const pending = pendingIds(segments, voice, lang, lexicon)
    only = only ? only.filter((id) => pending.includes(id)) : pending
    console.log(`${voiceId}: ${only.length} new/changed lines`)
  }
  const force = Boolean(a.force)
  const allowed = (id: number) => !only || only.includes(id)
  const synth = providers[voice.provider]
  fs.mkdirSync(CACHE, { recursive: true })

  const todo = segments.filter((s) => s.text.trim())
  const raw = new Map<number, { hash: string; file: string }>()
  let made = 0
  await pool(todo, Number(str(a.concurrency) ?? 3), async (s) => {
    const hash = clipHash(s, voice, lang, lexicon)
    const file = path.join(CACHE, `${hash}.mp3`)
    if (force && allowed(s.id)) fs.rmSync(file, { force: true })
    if (!fs.existsSync(file)) {
      if (!allowed(s.id)) return // not requested this run → keep its previous clip (if any)
      await synth(speakable(s, voice, lexicon), voice, lang, `${file}.tmp`)
      fs.renameSync(`${file}.tmp`, file)
      made++
      console.log(`  #${s.id} ${s.text.slice(0, 60)}`)
    }
    raw.set(s.id, { hash, file })
  }).finally(closeProviders)

  // Keep old clips for segments we didn't (re)generate this run.
  const durations = new Map<number, number>()
  for (const s of todo) {
    const r = raw.get(s.id)
    if (r) durations.set(s.id, probeDuration(r.file))
  }
  const legacy = new Map(voice.clips.filter((c) => !raw.has(c.seg)).map((c) => [c.seg, c]))
  for (const c of legacy.values()) durations.set(c.seg, c.dur)

  const outDir = path.join(PUBLIC, 'media', slug, lang, voiceId)
  const placements = placeClips(segments, durations, video.duration)
  const clips: VoiceClip[] = []
  const keep = new Set<string>()
  for (const p of placements) {
    const r = raw.get(p.seg)
    const old = legacy.get(p.seg)
    if (!r && old) {
      clips.push({ ...old, t0: p.t0 })
      keep.add(path.join(PUBLIC, old.file))
      continue
    }
    if (!r) continue
    const name = `${String(p.seg).padStart(4, '0')}-${r.hash}${p.tempo !== 1 ? `-t${Math.round(p.tempo * 100)}` : ''}-e${ENCODE_VERSION}.mp3`
    const out = path.join(outDir, name)
    if (!fs.existsSync(out)) encodeClip(r.file, out, p.tempo)
    keep.add(out)
    clips.push({ seg: p.seg, file: `/media/${slug}/${lang}/${voiceId}/${name}`, t0: p.t0, dur: p.dur, hash: r.hash })
  }
  // Remove orphaned served files.
  if (fs.existsSync(outDir)) for (const f of fs.readdirSync(outDir)) if (!keep.has(path.join(outDir, f))) fs.rmSync(path.join(outDir, f))

  writeJson(vp, { ...voice, clips })
  const fast = placements.filter((p) => p.tempo > 1).length
  console.log(`${voiceId}: ${made} generated, ${clips.length} clips, ${fast} sped up (max ${Math.max(1, ...placements.map((p) => p.tempo))}x)`)
}
