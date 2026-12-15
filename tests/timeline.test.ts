import { describe, expect, it } from 'vitest'
import { activeAt, buildSubtitleCues, buildTermCards, findMentions, phraseRegex, splitCues, splitText, visibleCards } from '@/lib/timeline'
import type { Segment, Term } from '@/lib/types'

const seg = (id: number, start: number, end: number, text: string): Segment => ({ id, start, end, src: '', text })

describe('activeAt', () => {
  const items = [
    { start: 0, end: 2 },
    { start: 3, end: 5 },
  ]
  it('finds the covering span and gaps', () => {
    expect(activeAt(items, 1)).toBe(items[0])
    expect(activeAt(items, 2.5)).toBeUndefined()
    expect(activeAt(items, 4.9)).toBe(items[1])
    expect(activeAt(items, -1)).toBeUndefined()
  })
})

describe('splitText', () => {
  it('keeps short text and splits long text within the limit', () => {
    expect(splitText('ngắn')).toEqual(['ngắn'])
    const parts = splitText('Một câu khá dài, có dấu phẩy ở giữa, và rồi tiếp tục thêm rất nhiều chữ nữa cho đến khi vượt giới hạn.', 40)
    expect(parts.length).toBeGreaterThan(1)
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(40)
  })
})

describe('buildSubtitleCues', () => {
  it('uses clip timing and never overlaps the next cue', () => {
    const cues = buildSubtitleCues([seg(0, 0, 4, 'Xin chào'), seg(1, 4.2, 8, 'Tạm biệt')], [
      { seg: 0, file: 'a', t0: 0.5, dur: 3.9, hash: 'x' },
      { seg: 1, file: 'b', t0: 4.5, dur: 2, hash: 'y' },
    ])
    expect(cues[0].start).toBe(0.5)
    expect(cues[0].end).toBeLessThanOrEqual(cues[1].start)
  })
})

describe('term matching', () => {
  const ww1: Term = { id: 'ww1', label: 'Chiến tranh thế giới thứ nhất', original: 'World War I', explain: '', matchTarget: ['Chiến tranh thế giới thứ nhất'], matchSource: ['World War I', 'First World War'] }
  const ww2: Term = { id: 'ww2', label: 'Chiến tranh thế giới thứ hai', original: 'World War II', explain: '', matchTarget: ['Chiến tranh thế giới thứ hai'], matchSource: ['World War II'] }

  it('matches whole phrases only', () => {
    const r = phraseRegex(['World War I'])!
    expect(r.test('after World War I ended')).toBe(true)
    expect(r.test('after World War II ended')).toBe(false)
    expect(phraseRegex(['Mao'])!.test('Maori')).toBe(false)
    expect(phraseRegex(['cách mạng pháp'])!.test('Cách mạng Pháp nổ ra')).toBe(true)
  })

  it('finds mentions in both languages and re-shows cards on every later mention', () => {
    const segments = [seg(0, 10, 15, 'Sau Chiến tranh thế giới thứ hai'), seg(1, 100, 105, 'Chiến tranh thế giới thứ nhất')]
    const cues = [{ start: 10.2, text: 'after World War II' }, { start: 300, text: 'the First World War' }]
    const mentions = findMentions([ww1, ww2], segments, cues)
    expect(mentions.map((m) => m.termId)).toEqual(['ww2', 'ww2', 'ww1', 'ww1'])
    const cards = buildTermCards([ww1, ww2], mentions, 12, 20)
    expect(cards.map((c) => [c.term.id, c.start])).toEqual([
      ['ww2', 10],
      ['ww1', 100],
      ['ww1', 300],
    ])
    expect(cards[0].end).toBeCloseTo(22.2)
  })

  it('shows at most two visible cards, newest first', () => {
    const cards = buildTermCards([ww1, ww2, { ...ww1, id: 'x' }], [
      { termId: 'ww1', t: 0 },
      { termId: 'ww2', t: 1 },
      { termId: 'x', t: 2 },
    ])
    expect(visibleCards(cards, 3).map((c) => c.term.id)).toEqual(['x', 'ww2'])
    expect(visibleCards(cards, 50)).toEqual([])
  })
})

describe('splitText balance and splitCues', () => {
  it('splits into even halves instead of a full chunk and a short tail', () => {
    const text = 'Và đó chính là lý do vì sao chính quyền theo John Locke chỉ tồn tại để bảo vệ quyền sống của mỗi người.'
    const parts = splitText(text, 80)
    expect(parts.length).toBe(2)
    expect(Math.min(...parts.map((p) => p.length))).toBeGreaterThan(30)
  })
  it('times original-subtitle chunks in proportion to their length and keeps short cues as they are', () => {
    const cues = [
      { start: 0, end: 10, text: 'short one' },
      { start: 10, end: 20, text: 'a fairly long original line, that needs to be cut into two parts for a phone' },
    ]
    const out = splitCues(cues, 50)
    expect(out[0]).toEqual(cues[0])
    expect(out.length).toBe(3)
    expect(out[1].start).toBe(10)
    expect(out[2].end).toBe(20)
    expect(out[1].end).toBe(out[2].start)
    for (const c of out) expect(c.text.length).toBeLessThanOrEqual(50)
  })
})
