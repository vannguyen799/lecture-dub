import { describe, expect, it } from 'vitest'
import { MAX_TEMPO, placeClips } from '@/lib/fit'
import { applyFixes, parseJson3, wordsToCues, wordsToSegments } from '@/lib/transcript'

describe('placeClips', () => {
  const segs = [
    { id: 0, start: 0, end: 4 },
    { id: 1, start: 5, end: 9 },
    { id: 2, start: 10, end: 12 },
  ]
  it('keeps clips that fit and speeds up long ones up to MAX_TEMPO', () => {
    const p = placeClips(segs, new Map([[0, 3], [1, 5.5], [2, 1]]), 20)
    expect(p[0]).toMatchObject({ t0: 0, tempo: 1, dur: 3 })
    expect(p[1].tempo).toBeGreaterThan(1)
    expect(p[1].t0 + p[1].dur).toBeLessThanOrEqual(10)
  })
  it('pushes the next clip when even MAX_TEMPO is not enough', () => {
    const p = placeClips(segs, new Map([[0, 20], [1, 1]]), 30)
    expect(p[0].tempo).toBe(MAX_TEMPO)
    expect(p[1].t0).toBeGreaterThan(p[0].t0 + p[0].dur)
  })
  it('skips segments without audio', () => {
    expect(placeClips(segs, new Map([[2, 1]]), 20).map((x) => x.seg)).toEqual([2])
  })
})

describe('transcript', () => {
  it('parses json3 word offsets', () => {
    const w = parseJson3({ events: [{ tStartMs: 1000, segs: [{ utf8: 'Hello' }, { utf8: ' world', tOffsetMs: 400 }] }, { tStartMs: 2000, segs: [{ utf8: '\n' }] }] })
    expect(w).toEqual([
      [1000, 'Hello'],
      [1400, 'world'],
    ])
  })
  it('applies ASR fixes and drops fillers', () => {
    expect(applyFixes('uh [snorts] the Bviks and Mark said', [['\\bBviks\\b', 'Bolsheviks'], ["\\bMark('s)?\\b", 'Marx$1']])).toBe('the Bolsheviks and Marx said')
  })
  it('builds cues and segments that cover all words', () => {
    const words = Array.from({ length: 60 }, (_, i): [number, string] => [i * 400 + (i >= 30 ? 3000 : 0), i % 10 === 9 ? 'end.' : 'word'])
    const cues = wordsToCues(words)
    const segs = wordsToSegments(words)
    expect(cues.length).toBeGreaterThan(1)
    expect(segs.some((s) => s.start >= 15)).toBe(true) // split at the 3 s pause
    for (const s of segs) expect(s.end).toBeGreaterThan(s.start)
  })
})
