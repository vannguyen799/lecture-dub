'use client'
/** Draws one board state from the board markup (lib/board.ts). Unchanged lines keep their key, new ones "write in". */
import { Fragment, useMemo } from 'react'
import { parseBoard, type BoardBlock, type Inline } from '@/lib/board'
import s from './Board.module.css'

function Txt({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((p, i) => (
        <span key={i} className={`${p.hl ? s.hl : ''} ${p.strike ? s.strike : ''}`}>
          {p.text}
        </span>
      ))}
    </>
  )
}

const ind = (n: number) => ({ marginLeft: `${n * 14}px` })

function Block({ b }: { b: BoardBlock }) {
  switch (b.kind) {
    case 'title':
      return (
        <div className={b.level === 1 ? s.title : s.subtitle}>
          <Txt parts={b.text} />
        </div>
      )
    case 'flow':
      return (
        <div className={`${s.flow} ${b.crossed ? s.crossed : ''}`} style={ind(b.indent)}>
          {b.lead && <span className={s.arrow}>→</span>}
          {b.nodes.map((n, i) => (
            <Fragment key={i}>
              {i > 0 && <span className={s.arrow}>→</span>}
              <span className={b.lead && b.nodes.length === 1 ? s.plain : s.node}>
                <Txt parts={n} />
              </span>
            </Fragment>
          ))}
          {b.crossed && <span className={s.x}>✗</span>}
        </div>
      )
    case 'equation':
      return (
        <div className={`${s.flow} ${b.crossed ? s.crossed : ''}`} style={ind(b.indent)}>
          {b.sides.map((n, i) => (
            <Fragment key={i}>
              {i > 0 && <span className={s.op}>{b.op}</span>}
              <span className={s.node}>
                <Txt parts={n} />
              </span>
            </Fragment>
          ))}
        </div>
      )
    case 'down':
      return (
        <div className={s.down} style={ind(b.indent)}>
          <span className={s.downArrow}>{b.up ? '↑' : '↓'}</span>
          {b.label.length > 0 && <Txt parts={b.label} />}
        </div>
      )
    case 'item':
      return (
        <div className={`${s.item} ${b.crossed ? s.crossed : ''}`} style={ind(b.indent)}>
          <span className={s.marker}>{/^\d/.test(b.marker) ? b.marker : b.marker === '○' ? '○' : '•'}</span>
          <span>
            <Txt parts={b.text} />
          </span>
          {b.crossed && <span className={s.x}>✗</span>}
          {b.checked && <span className={s.ok}>✓</span>}
        </div>
      )
    case 'quote':
      return (
        <div className={s.quote} style={ind(b.indent)}>
          <Txt parts={b.text} />
        </div>
      )
    case 'table':
      return (
        <table className={s.table}>
          <tbody>
            {b.rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (
                  <td key={j}>
                    <Txt parts={c} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )
    default:
      return (
        <div className={`${s.text} ${b.crossed ? s.crossed : ''}`} style={ind(b.indent)}>
          <Txt parts={b.text} />
          {b.crossed && <span className={s.x}>✗</span>}
          {b.checked && <span className={s.ok}>✓</span>}
        </div>
      )
  }
}

export default function Board({ lines }: { lines: string[] }) {
  const blocks = useMemo(() => parseBoard(lines), [lines])
  return (
    <div className={s.board}>
      {blocks.map((b, i) => (
        <div key={`${i}:${JSON.stringify(b)}`} className={s.line}>
          <Block b={b} />
        </div>
      ))}
    </div>
  )
}
