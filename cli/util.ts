import { spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from '@/lib/content'

export function loadEnv(): void {
  const f = path.join(ROOT, '.env')
  if (fs.existsSync(f)) process.loadEnvFile(f)
}

export function run(cmd: string, args: string[], opts: { input?: Buffer } = {}): Buffer {
  const r = spawnSync(cmd, args, { input: opts.input, maxBuffer: 1 << 30 })
  if (r.error) throw r.error
  if (r.status !== 0) throw new Error(`${cmd} exited ${r.status}: ${r.stderr.toString().slice(-800)}`)
  return r.stdout
}

export function probeDuration(file: string): number {
  return Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString().trim())
}

/** Re-encode a raw clip to the served format (mono 64k mp3), applying atempo and gain. */
export function encodeClip(raw: string, out: string, tempo: number): void {
  fs.mkdirSync(path.dirname(out), { recursive: true })
  const filters = tempo !== 1 ? ['-filter:a', `atempo=${tempo}`] : []
  run('ffmpeg', ['-y', '-v', 'error', '-i', raw, ...filters, '-ac', '1', '-ar', '44100', '-b:a', '64k', out])
}

export const sha = (s: string, n = 10) => crypto.createHash('sha1').update(s).digest('hex').slice(0, n)

export interface Args {
  _: string[]
  [flag: string]: string | boolean | string[]
}
export function parseArgs(argv: string[]): Args {
  const a: Args = { _: [] }
  for (let i = 0; i < argv.length; i++) {
    const x = argv[i]
    if (x.startsWith('--')) {
      const [k, v] = x.slice(2).split('=', 2)
      if (v !== undefined) a[k] = v
      else if (argv[i + 1] && !argv[i + 1].startsWith('--')) a[k] = argv[++i]
      else a[k] = true
    } else a._.push(x)
  }
  return a
}

export const str = (v: Args[string] | undefined): string | undefined => (typeof v === 'string' ? v : undefined)

export function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let i = 0
  const worker = async () => {
    while (i < items.length) {
      const k = i++
      out[k] = await fn(items[k])
    }
  }
  return Promise.all(Array.from({ length: Math.min(n, items.length) }, worker)).then(() => out)
}
