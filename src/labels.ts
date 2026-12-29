import { useEffect, useState } from 'react'

export type Point = readonly [number, number]
export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}
export interface Spot {
  key: string
  /** The point the label belongs to. */
  x: number
  y: number
  width: number
  height: number
  gap: number
  /** Goes further away to find room. Other labels are left out when there is none close by. */
  needed?: boolean
}

const SIDES = [[1, 0], [1, -1], [1, 1], [-1, 0], [-1, -1], [-1, 1], [0, -1], [0, 1]] as const
const PADDING = 3
const LINE_COST = 40
/** Height of a line of Jost and the depth of its baseline, as shares of the font size. */
export const LINE_HEIGHT = 1.45
export const BASELINE = 1.07
const KEEP = 5

const overlap = (a: Box, b: Box, room: number) =>
  a.left < b.right + room && b.left < a.right + room && a.top < b.bottom + room && b.top < a.bottom + room

/** Does the line between two points touch the box? */
function touches(box: Box, [x1, y1]: Point, [x2, y2]: Point) {
  let from = 0
  let to = 1
  for (const [start, delta, low, high] of [
    [x1, x2 - x1, box.left - PADDING, box.right + PADDING],
    [y1, y2 - y1, box.top - PADDING, box.bottom + PADDING],
  ]) {
    if (delta === 0) {
      if (start < low || start > high) return false
      continue
    }
    const [a, b] = [(low - start) / delta, (high - start) / delta]
    from = Math.max(from, Math.min(a, b))
    to = Math.min(to, Math.max(a, b))
    if (from > to) return false
  }
  return true
}

/**
 * Gives every label its own room: no two labels overlap, none covers another label's point or leaves the
 * frame, and they stay off the lines where they can. The needed ones choose first. `previous` holds the
 * places from the last call, so that labels don't jump back and forth.
 */
export function placeLabels(spots: Spot[], frame: Box, lines: Point[][], discs: { x: number; y: number; r: number }[] = [], previous?: Map<string, number>) {
  const placed = new Map<string, Box>()
  const dots = spots.map(({ key, x, y }) => ({ key, left: x - 4, right: x + 4, top: y - 4, bottom: y + 4 }))
  for (const spot of [...spots].sort((a, b) => Number(b.needed ?? false) - Number(a.needed ?? false))) {
    const { key, x, y, width, height, gap, needed } = spot
    let best: { cost: number; box: Box; choice: number } | undefined
    for (const [ring, reach] of (needed ? [1, 2.5, 4.5, 7, 10] : [1, 2]).entries()) {
      for (const [side, [sx, sy]] of SIDES.entries()) {
        const [cx, cy] = [x + sx * (gap * reach + width / 2), y + sy * (gap * reach * (sx ? 0.6 : 1) + height / 2)]
        const box = { left: cx - width / 2, right: cx + width / 2, top: cy - height / 2, bottom: cy + height / 2 }
        if (box.left < frame.left || box.right > frame.right || box.top < frame.top || box.bottom > frame.bottom) continue
        if ([...placed.values()].some((other) => overlap(box, other, PADDING))) continue
        if (dots.some((dot) => dot.key !== key && overlap(box, dot, 0))) continue
        const choice = ring * SIDES.length + side
        let cost = ring * 6 + side * 0.2 - (previous?.get(key) === choice ? KEEP : 0)
        for (const line of lines) if (line.some((point, i) => i > 0 && touches(box, line[i - 1], point))) cost += LINE_COST
        for (const { x: dx, y: dy, r } of discs) {
          const nearest = Math.hypot(Math.max(box.left - dx, 0, dx - box.right), Math.max(box.top - dy, 0, dy - box.bottom))
          if (nearest < r) cost += LINE_COST
        }
        if (!best || cost < best.cost) best = { cost, box, choice }
      }
    }
    if (best) {
      placed.set(key, best.box)
      previous?.set(key, best.choice)
    } else previous?.delete(key)
  }
  return placed
}

let pen: CanvasRenderingContext2D | null | undefined
export function textWidth(text: string, size: number) {
  pen ??= document.createElement('canvas').getContext('2d')
  if (!pen) return text.length * size * 0.55
  pen.font = `400 ${size}px ${getComputedStyle(document.documentElement).fontFamily}`
  return pen.measureText(text).width
}

/** Renders again once the web font is in, because it changes the widths. */
export function useFonts() {
  const [ready, setReady] = useState(document.fonts.status === 'loaded')
  useEffect(() => {
    let current = true
    void document.fonts.load('16px "Jost Variable"').then(() => current && setReady(true))
    return () => {
      current = false
    }
  }, [])
  return ready
}

export function useMedia(query: string) {
  const [matches, setMatches] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const list = matchMedia(query)
    const update = () => setMatches(list.matches)
    update()
    list.addEventListener('change', update)
    return () => list.removeEventListener('change', update)
  }, [query])
  return matches
}
