/** validate [slug] — schema sanity, stale clips, overlaps, term coverage, board ordering. Exit 1 on errors. */
import fs from 'node:fs'
import path from 'node:path'
import { langDir, listPlaylists, listVideos, loadVideo, PUBLIC, readJson } from '@/lib/content'
import type { Delivery, LexiconEntry } from '@/lib/types'
import { findMentions, phraseRegex } from '@/lib/timeline'
import { CI_PROVIDERS, clipHash } from './tts'
import type { Args } from './util'

const DELIVERY = new Set<Delivery>(['curious', 'questioning', 'emphatic', 'excited', 'serious', 'calm', 'ironic', 'amused', 'laughing', 'dramatic', 'sad', 'angry', 'whisper'])

export function validate(a: Args): boolean {
  const slugs = a._[1] ? [a._[1]] : listVideos().map((v) => v.slug)
  let errors = 0
  let warns = 0
  const err = (m: string) => (errors++, console.log(`  ✗ ${m}`))
  const warn = (m: string) => (warns++, console.log(`  ! ${m}`))
  for (const slug of slugs) {
    console.log(slug)
    const b = loadVideo(slug)
    if (b.video.slug !== slug) err(`video.json slug "${b.video.slug}" ≠ folder`)
    if (!b.video.sources.length) err('no video sources')
    if (!b.langs.some((l) => l.meta.code === b.video.defaultLang)) err(`defaultLang ${b.video.defaultLang} has no langs/ folder`)
    if (b.video.music && !b.music.tracks.some((m) => m.id === b.video.music)) err(`music "${b.video.music}" not in content/music.json`)
    for (const L of b.langs) {
      const code = L.meta.code
      const anyText = L.segments.some((s) => s.text.trim())
      if (!anyText) console.log(`  · ${code}: not translated yet (phase 1 pending)`)
      const ids = new Set<number>()
      let prev = -1
      for (const s of L.segments) {
        if (ids.has(s.id)) err(`${code}: duplicate segment id ${s.id}`)
        ids.add(s.id)
        if (s.start < prev) err(`${code}: segment ${s.id} out of order`)
        if (s.end <= s.start) err(`${code}: segment ${s.id} end ≤ start`)
        // empty text is fine for fillers ("Okay?", "[laughs]") — no clip is generated
        if (anyText && !s.text.trim() && !/^(?:\[[^\]]*\]|ok(?:ay)?|uh|um|so)[.?!,]*$/i.test(s.src.trim())) warn(`${code}: segment ${s.id} untranslated`)
        prev = s.start
        for (const d of s.delivery ?? []) if (!DELIVERY.has(d)) err(`${code}: segment ${s.id} unknown delivery "${d}"`)
        if (/\[[^\]]*\]/.test(s.text)) warn(`${code}: segment ${s.id} has [tags] in text — use delivery instead`)
      }
      const lexicon = readJson<LexiconEntry[]>(path.join(langDir(slug, code), 'lexicon.json'), [])
      if (L.voices.length && !L.voices.some((v) => v.id === L.meta.defaultVoice)) err(`${code}: defaultVoice "${L.meta.defaultVoice}" missing`)
      for (const v of L.voices) {
        if (v.render !== undefined && v.render !== 'ci') err(`${code}/${v.id}: render must be "ci" or absent`)
        if (v.render === 'ci' && !CI_PROVIDERS.has(v.provider)) err(`${code}/${v.id}: render "ci" needs a free provider (${[...CI_PROVIDERS].join(', ')}), not ${v.provider}`)
        const bySeg = new Map(v.clips.map((c) => [c.seg, c]))
        let stale = 0
        let missing = 0
        let lateSum = 0
        for (const s of L.segments) {
          if (!s.text.trim()) continue
          const c = bySeg.get(s.id)
          if (!c) {
            missing++
            continue
          }
          if (c.hash !== clipHash(s, v, code, lexicon)) stale++
          if (!fs.existsSync(path.join(PUBLIC, c.file))) err(`${code}/${v.id}: file missing ${c.file}`)
          lateSum = Math.max(lateSum, c.t0 - s.start)
        }
        if (missing) warn(`${code}/${v.id}: ${missing} segments without clip → run tts`)
        if (stale) warn(`${code}/${v.id}: ${stale} clips stale (text/voice changed) → run tts`)
        if (lateSum > 2) warn(`${code}/${v.id}: a clip starts ${lateSum.toFixed(1)} s after its segment (overrun) — shorten lines`)
      }
      for (let i = 1; i < L.chapters.length; i++) if (L.chapters[i].start <= L.chapters[i - 1].start) err(`${code}: chapters not sorted at ${i}`)
      for (let i = 1; i < L.board.length; i++) if (L.board[i].start < L.board[i - 1].start) err(`${code}: board not sorted at ${i}`)
      const mentions = findMentions(L.terms, L.segments, b.source.cues, L.voices[0]?.clips)
      const termIds = new Set<string>()
      for (const t of L.terms) {
        if (termIds.has(t.id)) err(`${code}: duplicate term id ${t.id}`)
        termIds.add(t.id)
        if (!t.matchTarget.length && !t.matchSource.length) err(`${code}: term ${t.id} has no match phrases`)
        if (!mentions.some((m) => m.termId === t.id)) warn(`${code}: term ${t.id} never mentioned`)
        if (t.matchTarget.length && !L.segments.some((s) => phraseRegex(t.matchTarget)?.test(s.text))) warn(`${code}: term ${t.id} not found in the translation`)
      }
    }
  }
  const known = new Set(listVideos().map((v) => v.slug))
  for (const p of listPlaylists()) for (const s of p.items) if (!known.has(s)) warn(`playlist ${p.slug}: video ${s} not ingested yet`)
  console.log(`${errors} errors, ${warns} warnings`)
  return errors === 0
}
