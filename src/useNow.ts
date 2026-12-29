import { useEffect, useState } from 'react'

/** The current time, refreshed every `intervalMs` while the tab is visible. */
export function useNow(intervalMs: number) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    let frame = 0
    let last = 0
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const interval = calm ? Math.max(intervalMs, 1000) : intervalMs
    const tick = (time: number) => {
      if (time - last >= interval) {
        last = time
        setNow(Date.now())
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [intervalMs])
  return now
}
