import { describe, expect, it } from 'vitest'
import { parseBoard, parseInline, parseLine } from '@/lib/board'

describe('board markup', () => {
  it('parses titles, flows, equations and connectors', () => {
    expect(parseLine('# Tuyên ngôn Cộng sản')).toMatchObject({ kind: 'title', level: 1 })
    expect(parseLine('phong kiến → công nghiệp → tư bản')).toMatchObject({ kind: 'flow', lead: false })
    expect((parseLine('phong kiến → công nghiệp') as { nodes: unknown[] }).nodes).toHaveLength(2)
    expect(parseLine('→ chế độ quân chủ')).toMatchObject({ kind: 'flow', lead: true })
    expect(parseLine('Chủ nghĩa tư bản = Chủ nghĩa cộng sản')).toMatchObject({ kind: 'equation', op: '=' })
    expect(parseLine('↓')).toMatchObject({ kind: 'down', up: false, label: [] })
    expect(parseLine('   ↑ Đảng')).toMatchObject({ kind: 'down', up: true, indent: 1 })
  })
  it('handles crossed items, bullets, indentation and highlights', () => {
    expect(parseLine('→ thần quyền ✗')).toMatchObject({ kind: 'flow', lead: true, crossed: true })
    expect(parseLine('dân chủ ✗')).toMatchObject({ kind: 'text', crossed: true })
    expect(parseLine('   ● trung tâm cách mạng')).toMatchObject({ kind: 'item', marker: '●', indent: 1 })
    expect(parseLine('1) Anh')).toMatchObject({ kind: 'item', marker: '1)' })
    expect(parseInline('a **b** ~~c~~')).toEqual([{ text: 'a ' }, { text: 'b', hl: true }, { text: ' ' }, { text: 'c', strike: true }])
  })
  it('merges table rows', () => {
    const b = parseBoard(['Đảng | Phiếu', 'XH-CM | 37,6%', 'Bolshevik | 23,3%'])
    expect(b).toHaveLength(1)
    expect(b[0]).toMatchObject({ kind: 'table' })
  })
})
