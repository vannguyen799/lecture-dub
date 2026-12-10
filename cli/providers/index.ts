import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { VoiceTrack } from '@/lib/types'
import { ROOT } from '@/lib/content'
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

/**
 * VieNeu-TTS v3 Turbo (offline, CPU, Apache-2.0). voiceRef = preset voice name (e.g. "Hải Đăng").
 * One long-lived python worker loads the model once (~30 s) and serves requests one at a time.
 * Python with `pip install vieneu`: VIENEU_PYTHON (default ~/dubwork/tts/vieneu-venv/bin/python).
 */
let worker: { proc: ChildProcessWithoutNullStreams; queue: Promise<unknown>; next: () => Promise<Record<string, unknown>> } | undefined

function startWorker() {
  const py = process.env.VIENEU_PYTHON ?? path.join(os.homedir(), 'dubwork/tts/vieneu-venv/bin/python')
  const proc = spawn(py, [path.join(ROOT, 'cli/providers/vieneu_worker.py')], { stdio: ['pipe', 'pipe', 'pipe'] })
  proc.stderr.on('data', () => {}) // model logs; keep the pipe drained
  let buf = ''
  const waiting: ((v: Record<string, unknown>) => void)[] = []
  const lines: Record<string, unknown>[] = []
  proc.stdout.on('data', (d: Buffer) => {
    buf += d.toString()
    let i
    while ((i = buf.indexOf('\n')) >= 0) {
      const l = buf.slice(0, i).trim()
      buf = buf.slice(i + 1)
      if (!l.startsWith('{')) continue
      const msg = JSON.parse(l) as Record<string, unknown>
      const w = waiting.shift()
      if (w) w(msg)
      else lines.push(msg)
    }
  })
  proc.on('exit', (code) => {
    for (const w of waiting.splice(0)) w({ ok: false, error: `vieneu worker exited (${code})` })
    worker = undefined
  })
  const next = () => (lines.length ? Promise.resolve(lines.shift()!) : new Promise<Record<string, unknown>>((r) => waiting.push(r)))
  const w = { proc, next, queue: next() as Promise<unknown> } // first line = {ready}
  return w
}

const vieneu: Synth = async (text, voice, _lang, out) => {
  worker ??= startWorker()
  const w = worker
  const wav = `${out}.wav`
  const job = w.queue.then(async () => {
    w.proc.stdin.write(`${JSON.stringify({ text, voice: voice.voiceRef, out: wav, ...(voice.settings ?? {}) })}\n`)
    return w.next()
  })
  w.queue = job.catch(() => undefined)
  const res = await job
  if (!res.ok) throw new Error(`vieneu: ${String(res.error)}`)
  run('ffmpeg', ['-y', '-v', 'error', '-i', wav, '-b:a', '128k', '-f', 'mp3', out])
  fs.rmSync(wav, { force: true })
}

/** Stop long-lived provider workers so the CLI can exit. */
export function closeProviders(): void {
  worker?.proc.stdin.end()
  worker = undefined
}

export const providers: Record<VoiceTrack['provider'], Synth> = { elevenlabs, edge, piper, vieneu }
