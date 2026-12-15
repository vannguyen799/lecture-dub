'use client'
import { useEffect, useState, type RefObject } from 'react'

// Typical text, used to get an average character width for each subtitle font.
const SAMPLE_MAIN = 'Và đó chính là lý do vì sao chính quyền theo John Locke chỉ tồn tại để bảo vệ quyền sống'
const SAMPLE_ORIG = 'And that is why the government, according to John Locke, only exists to protect our rights'

export interface SubFit {
  /** Lines kept for each subtitle: 1 on wide screens (a line already holds a whole sentence), 2 on phones. */
  lines: number
  /** Most characters of a main / original subtitle chunk that fit in `lines` lines. */
  main: number
  orig: number
}
export const DEFAULT_FIT: SubFit = { lines: 2, main: 86, orig: 110 }
/** A main-subtitle line this long or longer is wide enough to show one line at a time. */
const ONE_LINE_CHARS = 72

let canvas: HTMLCanvasElement | null = null
function avgCharWidth(el: Element, sample: string): number {
  canvas ??= document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return 0
  const cs = getComputedStyle(el)
  // the `font` shorthand can read back empty in Safari, so build it
  ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
  return ctx.measureText(sample).width / sample.length
}

/** Characters that fit in `lines` lines of `width` px, with a margin for wide words, in steps of 4 so small resizes don't re-split. */
function chars(width: number, avg: number, lines: number): number {
  if (!(width > 0 && avg > 0)) return 0
  const n = Math.floor(((lines * width) / avg) * 0.88)
  return Math.max(24, Math.min(220, n - (n % 4)))
}

/** Re-measures how much subtitle text fits whenever the subtitle band resizes or the web font loads. */
export function useSubFit(
  box: RefObject<HTMLElement | null>,
  main: RefObject<HTMLElement | null>,
  orig: RefObject<HTMLElement | null>,
): SubFit {
  const [fit, setFit] = useState<SubFit>(DEFAULT_FIT)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => {
      const cs = getComputedStyle(el)
      const width = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
      const avgMain = main.current ? avgCharWidth(main.current, SAMPLE_MAIN) : 0
      const lines = chars(width, avgMain, 1) >= ONE_LINE_CHARS ? 1 : 2
      const m = chars(width, avgMain, lines)
      const o = orig.current ? chars(width, avgCharWidth(orig.current, SAMPLE_ORIG), lines) : 0
      setFit((f) => {
        const next = { lines: m ? lines : f.lines, main: m || f.main, orig: o || f.orig }
        return next.lines === f.lines && next.main === f.main && next.orig === f.orig ? f : next
      })
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    let alive = true
    document.fonts?.ready.then(() => alive && measure())
    return () => {
      alive = false
      ro.disconnect()
    }
  }, [box, main, orig])
  return fit
}
