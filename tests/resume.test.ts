import { describe, expect, it } from 'vitest'
import { MAX_ENTRIES, isTrivial, parseStore, resumeTime, withPosition, withoutVideo } from '@/lib/resume'

describe('parseStore', () => {
  it('tolerates missing, broken and malformed data', () => {
    expect(parseStore(null)).toEqual({})
    expect(parseStore('not json')).toEqual({})
    expect(parseStore('[1,2]')).toEqual({})
    expect(parseStore('{"a":{"t":"x","at":1},"b":{"t":50,"at":2}}')).toEqual({ b: { t: 50, d: 0, at: 2 } })
  })
})

describe('isTrivial', () => {
  it('drops the very start and the end of a video', () => {
    expect(isTrivial(5, 3000)).toBe(true)
    expect(isTrivial(600, 3000)).toBe(false)
    expect(isTrivial(2980, 3000)).toBe(true) // last 30 s
    expect(isTrivial(2920, 3000)).toBe(true) // past 97 %
    expect(isTrivial(600, 0)).toBe(false) // unknown duration
    expect(isTrivial(Number.NaN, 3000)).toBe(true)
  })
})

describe('withPosition', () => {
  it('saves, overwrites and removes per video', () => {
    let s = withPosition({}, 'a', 612.345, 3000, 1)
    expect(s).toEqual({ a: { t: 612.3, d: 3000, at: 1 } })
    s = withPosition(s, 'b', 100, 2000, 2)
    s = withPosition(s, 'a', 700, 3000, 3)
    expect(s.a.t).toBe(700)
    expect(s.b.t).toBe(100)
    s = withPosition(s, 'a', 2990, 3000, 4) // watched to the end
    expect(s.a).toBeUndefined()
    s = withPosition(s, 'b', 3, 2000, 5) // rewound to the start
    expect(s).toEqual({})
  })
  it('evicts the oldest entries', () => {
    let s = {}
    for (let i = 0; i < MAX_ENTRIES + 5; i++) s = withPosition(s, `v${i}`, 100, 1000, i)
    expect(Object.keys(s)).toHaveLength(MAX_ENTRIES)
    expect(s).not.toHaveProperty('v0')
    expect(s).toHaveProperty(`v${MAX_ENTRIES + 4}`)
  })
  it('withoutVideo removes one entry', () => {
    const s = withPosition({}, 'a', 100, 1000, 1)
    expect(withoutVideo(s, 'a')).toEqual({})
    expect(withoutVideo(s, 'x')).toBe(s)
  })
})

describe('resumeTime', () => {
  const store = { a: { t: 105, d: 3000, at: 1 } }
  it('returns null without a useful entry', () => {
    expect(resumeTime({}, 'a', 3000)).toBeNull()
    expect(resumeTime({ a: { t: 4, d: 3000, at: 1 } }, 'a', 3000)).toBeNull()
    expect(resumeTime({ a: { t: 2990, d: 3000, at: 1 } }, 'a', 0)).toBeNull() // falls back to the saved duration
  })
  it('backs up to the start of the line being spoken', () => {
    const lines = [
      { start: 90, end: 99 },
      { start: 100, end: 108 },
    ]
    expect(resumeTime(store, 'a', 3000, lines)).toBe(100)
  })
  it('steps back a little between lines or in a very long line', () => {
    expect(resumeTime(store, 'a', 3000, [])).toBe(103)
    expect(resumeTime(store, 'a', 3000, [{ start: 80, end: 120 }])).toBe(103)
  })
})
