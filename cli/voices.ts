/**
 * voices [--search text] [--lang vi]      list ElevenLabs voices (your library + shared library search)
 * sample <provider> <voiceRef> "text" [--model eleven_v3] [--lang vi] [--out file.mp3]
 *                                          render one test line to compare voices before committing to one
 */
import path from 'node:path'
import type { VoiceTrack } from '@/lib/types'
import { providers } from './providers'
import { str, type Args } from './util'

export async function voices(a: Args): Promise<void> {
  const key = process.env.ELEVEN_API_KEY
  if (!key) throw new Error('ELEVEN_API_KEY missing (.env)')
  const h = { 'xi-api-key': key }
  const own = (await (await fetch('https://api.elevenlabs.io/v2/voices?page_size=100', { headers: h })).json()) as {
    voices?: { voice_id: string; name: string; labels?: Record<string, string> }[]
  }
  console.log('# your voices')
  for (const v of own.voices ?? []) console.log(`${v.voice_id}  ${v.name}  ${Object.values(v.labels ?? {}).join(', ')}`)
  const q = new URLSearchParams({ page_size: '30', language: str(a.lang) ?? 'vi' })
  if (str(a.search)) q.set('search', str(a.search)!)
  const shared = (await (await fetch(`https://api.elevenlabs.io/v1/shared-voices?${q}`, { headers: h })).json()) as {
    voices?: { voice_id: string; name: string; gender?: string; age?: string; descriptive?: string; use_case?: string; cloned_by_count?: number }[]
  }
  console.log('\n# shared library')
  for (const v of shared.voices ?? [])
    console.log(`${v.voice_id}  ${v.name}  [${[v.gender, v.age, v.descriptive, v.use_case].filter(Boolean).join(', ')}] ×${v.cloned_by_count ?? 0}`)
}

export async function sample(a: Args): Promise<void> {
  const [, provider, voiceRef, text] = a._
  if (!provider || !voiceRef || !text) throw new Error('usage: sample <elevenlabs|edge|piper> <voiceRef> "text" [--model m] [--out f.mp3]')
  const voice: VoiceTrack = { id: 'sample', name: 'sample', provider: provider as VoiceTrack['provider'], voiceRef, model: str(a.model), clips: [] }
  const out = path.resolve(str(a.out) ?? `sample-${provider}-${voiceRef.replace(/\W+/g, '_').slice(0, 30)}.mp3`)
  await providers[voice.provider](text, voice, str(a.lang) ?? 'vi', out)
  console.log(out)
}
