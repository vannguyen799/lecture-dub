/**
 * Board markup → render blocks. Each board line is one block; a tiny, readable syntax lets agents "draw" the board:
 *
 *   # Title                     title (underlined)          ## Subtitle
 *   A → B → C                   flow: boxed nodes joined by arrows
 *   → consequence               arrow item (starts with →)
 *   A = B   /  A ≠ B            equation: boxed sides
 *   A vs B                      versus
 *   ↓   or   ↓ label            vertical connector between rows (↑ points up)
 *   - item / • item / ● item    bullet (○ = hollow)          1) item / 1. item   numbered
 *   > quote                     quotation
 *   a | b | c                   table row (consecutive rows form a table)
 *   … ✗  /  ~~text~~            crossed out                  … ✓  checked
 *   **text**                    highlighted                  (indent with 2–3 spaces = nested / continuation)
 */

export type Inline = { text: string; hl?: boolean; strike?: boolean }

export type BoardBlock =
  | { kind: 'title'; level: 1 | 2; text: Inline[] }
  | { kind: 'flow'; nodes: Inline[][]; lead: boolean; indent: number; crossed: boolean }
  | { kind: 'equation'; op: '=' | '≠' | 'vs'; sides: Inline[][]; indent: number; crossed: boolean }
  | { kind: 'down'; up: boolean; label: Inline[]; indent: number }
  | { kind: 'item'; marker: string; text: Inline[]; indent: number; crossed: boolean; checked: boolean }
  | { kind: 'quote'; text: Inline[]; indent: number }
  | { kind: 'table'; rows: Inline[][][] }
  | { kind: 'text'; text: Inline[]; indent: number; crossed: boolean; checked: boolean }

/** **hl** and ~~strike~~ spans. */
export function parseInline(s: string): Inline[] {
  const out: Inline[] = []
  const re = /\*\*(.+?)\*\*|~~(.+?)~~/g
  let last = 0
  for (let m = re.exec(s); m; m = re.exec(s)) {
    if (m.index > last) out.push({ text: s.slice(last, m.index) })
    out.push(m[1] !== undefined ? { text: m[1], hl: true } : { text: m[2], strike: true })
    last = m.index + m[0].length
  }
  if (last < s.length) out.push({ text: s.slice(last) })
  return out.filter((x) => x.text.length)
}

const splitTop = (s: string, sep: RegExp) => s.split(sep).map((x) => x.trim()).filter(Boolean)

export function parseLine(raw: string): BoardBlock {
  const indentChars = raw.length - raw.trimStart().length
  const indent = Math.min(3, Math.round(indentChars / 2.5))
  let s = raw.trim()
  let crossed = false
  let checked = false
  if (/\s?✗$/.test(s)) {
    crossed = true
    s = s.replace(/\s?✗$/, '')
  } else if (/\s?✓$/.test(s)) {
    checked = true
    s = s.replace(/\s?✓$/, '')
  }
  let m: RegExpMatchArray | null
  if ((m = s.match(/^(#{1,2})\s+(.*)$/))) return { kind: 'title', level: m[1].length as 1 | 2, text: parseInline(m[2]) }
  if ((m = s.match(/^([↓↑])\s*(.*)$/))) return { kind: 'down', up: m[1] === '↑', label: parseInline(m[2]), indent }
  if ((m = s.match(/^>\s*(.*)$/))) return { kind: 'quote', text: parseInline(m[1]), indent }
  if (s.includes('|')) return { kind: 'table', rows: [splitTop(s, /\|/).map(parseInline)] }
  if ((m = s.match(/^(?:[-•●○]|\d+[.)])\s+/))) {
    const marker = m[0].trim()
    return { kind: 'item', marker, text: parseInline(s.slice(m[0].length)), indent, crossed, checked }
  }
  const lead = s.startsWith('→')
  const body = lead ? s.slice(1).trim() : s
  if (/\s→\s/.test(body) || (lead && body)) {
    const nodes = splitTop(body, /\s→\s/)
    if (nodes.length > 1 || lead) return { kind: 'flow', nodes: nodes.map(parseInline), lead, indent, crossed }
  }
  if ((m = body.match(/^(.+?)\s(=|≠|vs\.?)\s(.+)$/))) {
    const op = m[2].startsWith('vs') ? 'vs' : (m[2] as '=' | '≠')
    return { kind: 'equation', op, sides: splitTop(body, /\s(?:=|≠|vs\.?)\s/).map(parseInline), indent, crossed }
  }
  return { kind: 'text', text: parseInline(s), indent, crossed, checked }
}

/** Parse all lines; consecutive table rows merge into one table. */
export function parseBoard(lines: readonly string[]): BoardBlock[] {
  const out: BoardBlock[] = []
  for (const l of lines) {
    if (!l.trim()) continue
    const b = parseLine(l)
    const prev = out[out.length - 1]
    if (b.kind === 'table' && prev?.kind === 'table') prev.rows.push(...b.rows)
    else out.push(b)
  }
  return out
}
