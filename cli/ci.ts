/**
 * ci-plan [slug] [--json] — voices marked `"render": "ci"` (free providers only) that have new/changed lines.
 * `--json` prints a GitHub Actions matrix: [{slug, lang, voice, pending}], one entry (= one job) per voice track.
 * Used by .github/workflows/dub-render.yml; locally it shows what CI would render.
 */
import fs from 'node:fs'
import path from 'node:path'
import { langDir, listVideos, loadLang, listLangs, readJson, voicePath } from '@/lib/content'
import type { LexiconEntry } from '@/lib/types'
import { CI_PROVIDERS, pendingIds } from './tts'
import type { Args } from './util'

export interface RenderJob {
  slug: string
  lang: string
  voice: string
  pending: number
}

export function ciPlan(a: Args): void {
  const slugs = a._[1] ? [a._[1]] : listVideos().map((v) => v.slug)
  const jobs: RenderJob[] = []
  for (const slug of slugs) {
    for (const lang of listLangs(slug)) {
      const L = loadLang(slug, lang)
      const lexicon = readJson<LexiconEntry[]>(path.join(langDir(slug, lang), 'lexicon.json'), [])
      for (const v of L.voices) {
        if (v.render !== 'ci') continue
        if (!CI_PROVIDERS.has(v.provider)) {
          console.error(`skip ${slug}/${lang}/${v.id}: provider "${v.provider}" is not free — CI never runs it`)
          continue
        }
        if (!fs.existsSync(voicePath(slug, lang, v.id))) {
          console.error(`skip ${slug}/${lang}/${v.id}: file name ≠ voice id`)
          continue
        }
        const pending = pendingIds(L.segments, v, lang, lexicon).length
        if (pending) jobs.push({ slug, lang, voice: v.id, pending })
      }
    }
  }
  if (a.json) console.log(JSON.stringify(jobs))
  else {
    for (const j of jobs) console.log(`${j.slug} ${j.lang} ${j.voice}: ${j.pending} lines to render`)
    console.log(`${jobs.length} voice tracks to render`)
  }
}
