import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { VoiceTrack } from '@/lib/types'
import { run } from '../util'

/** Synthesize one line → raw audio file (mp3/wav) at `out`. */
export type Synth = (text: string, voice: VoiceTrack, lang: string, out: string) => Promise<void>

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const elevenlabs: Synth = async (text, voice, lang, out) => {
  const key = process.env.ELEVEN_API_KEY
  if (!key) throw new Error('ELEVEN_API_KEY missing (.env)')
  const { stability = 0.5, similarity_boost = 0.75, style, speed, use_speaker_boost } = voice.settings ?? {}
  const body = JSON.stringify({
    text,
    model_id: voice.model ?? 'eleven_v3',
    language_code: lang,
    voice_settings: { stability, similarity_boost, style, speed, use_speaker_boost },
  })
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice.voiceRef}?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
      body,
    })
    if (r.ok) {
      fs.writeFileSync(out, Buffer.from(await r.arrayBuffer()))
      return
    }
    const msg = (await r.text()).slice(0, 300)
    if ([429, 500, 502, 503].includes(r.status) && attempt < 4) {
      await sleep(5000 * (attempt + 1))
      continue
    }
    throw new Error(`ElevenLabs HTTP ${r.status}: ${msg}`)
  }
}

/** Microsoft Edge neural voices via the `edge-tts` CLI (pip install edge-tts). Free, flaky from some IPs → retries. */
const edge: Synth = async (text, voice, _lang, out) => {
  const bin = process.env.EDGE_TTS_BIN ?? 'edge-tts'
  const extra = Object.entries(voice.settings ?? {}).flatMap(([k, v]) => [`--${k}=${v}`]) // rate/pitch/volume, e.g. rate: "+8%"
  for (let attempt = 0; ; attempt++) {
    try {
      run(bin, ['--voice', voice.voiceRef, '--text', text, ...extra, '--write-media', out])
      return
    } catch (e) {
      if (attempt >= 4) throw e
      await sleep(2000 * (attempt + 1))
    }
  }
}

/** Piper (offline). voiceRef = path to the .onnx model. */
const piper: Synth = async (text, voice, _lang, out) => {
  const bin = process.env.PIPER_BIN ?? 'piper'
  const wav = path.join(os.tmpdir(), `piper-${process.pid}-${Date.now()}.wav`)
  run(bin, ['--model', voice.voiceRef, '--output_file', wav], { input: Buffer.from(text) })
  run('ffmpeg', ['-y', '-v', 'error', '-i', wav, '-b:a', '128k', out])
  fs.rmSync(wav, { force: true })
}

export const providers: Record<VoiceTrack['provider'], Synth> = { elevenlabs, edge, piper }
