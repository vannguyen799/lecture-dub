#!/usr/bin/env tsx
/** pnpm dub <command> … — content tooling for Claude agents and humans. See AGENTS.md. */
import { ciPlan } from './ci'
import { ingest } from './ingest'
import { ingestPlaylist } from './playlist'
import { clean, prepare } from './prepare'
import { tts } from './tts'
import { loadEnv, parseArgs } from './util'
import { validate } from './validate'
import { sample, voices } from './voices'

const HELP = `pnpm dub <command>
  ingest <youtube-url> --slug <slug> [--lang vi] [--src-lang en] [--refetch]
  ingest-playlist <playlist-url> --slug <slug> [--prefix p] [--skip ytId,ytId] [--delay 15]
  prepare <slug> [--every 10]        download a work copy + frame contact sheets (phase 1)
  clean <slug>                       delete the work copy
  tts <slug> <lang> <voiceId> [--ids 1,2,3] [--changed] [--force] [--concurrency 3]
  ci-plan [slug] [--json]            voices marked "render": "ci" with new/changed lines (what CI renders)
  validate [slug]
  voices [--search text] [--lang vi]
  sample <elevenlabs|edge|piper> <voiceRef> "text" [--model eleven_v3] [--out f.mp3]`

async function main() {
  loadEnv()
  const a = parseArgs(process.argv.slice(2))
  switch (a._[0]) {
    case 'ingest':
      return ingest(a)
    case 'ingest-playlist':
      return ingestPlaylist(a)
    case 'prepare':
      return prepare(a)
    case 'clean':
      return clean(a)
    case 'tts':
      return tts(a)
    case 'ci-plan':
      return ciPlan(a)
    case 'validate':
      if (!validate(a)) process.exitCode = 1
      return
    case 'voices':
      return voices(a)
    case 'sample':
      return sample(a)
    default:
      console.log(HELP)
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
