import horizons from './data/horizons.json'

export type ProbeId = 'voyager1' | 'voyager2'
export type Vector = [number, number, number]

export interface ProbeState {
  /** Distance from the centre of the Earth, and how fast it is growing. */
  earthKm: number
  earthKmPerSecond: number
  sunKm: number
  /** How fast it moves away from the Sun. */
  sunKmPerSecond: number
  /** Speed relative to the Sun. */
  speedKmPerSecond: number
}

const DAY_MS = 86_400_000
const DAY_SECONDS = 86_400

export const { source, orbits } = horizons
export const { lightKmPerSecond, kmPerAu } = horizons.constants
export const LIGHT_DAY_KM = lightKmPerSecond * DAY_SECONDS

const dailyStart = Date.parse(horizons.daily.start)
export const dataStarts = new Date(dailyStart)
export const dataEnds = new Date(Date.parse(horizons.daily.stop))
/** After the end of the data everything stays at the last known positions. */
export const knownAt = (ms: number) => Math.min(ms, dataEnds.getTime())

export const probes = (['voyager1', 'voyager2'] as const).map((id) => ({ id, ...horizons.probes[id] }))
export type Probe = (typeof probes)[number]

/**
 * Cubic Hermite interpolation between two daily rows: it uses the distance and
 * the rate Horizons gives for both days, and stays within 0.1 km of Horizons.
 */
function interpolate(a: number[], b: number[], column: number, u: number) {
  const v = 1 - u
  return (
    (1 + 2 * u) * v * v * a[column] +
    u * v * v * DAY_SECONDS * a[column + 1] +
    u * u * (3 - 2 * u) * b[column] -
    u * u * v * DAY_SECONDS * b[column + 1]
  )
}

/** Where a probe is at a moment, or null when the saved data does not cover it. */
export function stateAt(probe: Probe, ms: number): ProbeState | null {
  const day = (ms - dailyStart) / DAY_MS
  // The last row has none after it, so it closes the day before.
  const index = day === probe.daily.length - 1 ? day - 1 : Math.floor(day)
  const a = probe.daily[index]
  const b = probe.daily[index + 1]
  if (!a || !b) return null
  const u = day - index
  const linear = (column: number) => a[column] + (b[column] - a[column]) * u
  return {
    earthKm: interpolate(a, b, 0, u),
    earthKmPerSecond: linear(1),
    sunKm: interpolate(a, b, 2, u),
    sunKmPerSecond: linear(3),
    speedKmPerSecond: linear(4),
  }
}

/**
 * When a signal that leaves Earth at `sentMs` reaches the probe, and how far it goes. The probe flies on
 * while the signal is under way, almost straight away from the Sun, so the signal has to catch up with it.
 * Earth's own motion after the signal has left makes no difference.
 */
export function signalTo(probe: Probe, sentMs: number) {
  const state = stateAt(probe, sentMs)
  if (!state) return null
  const seconds = state.earthKm / (lightKmPerSecond - state.sunKmPerSecond)
  return { seconds, km: seconds * lightKmPerSecond, arrivesMs: sentMs + seconds * 1000 }
}

/**
 * When an answer that leaves the probe at `leftMs` reaches Earth. It has to come to where Earth is by then, so it
 * needs the distance at that later moment, less what the probe has flown on since the answer left.
 */
export function answerFrom(probe: Probe, leftMs: number) {
  let seconds = 0
  // Every round brings the time about ten thousand times closer.
  for (let round = 0; round < 4; round++) {
    const state = stateAt(probe, knownAt(leftMs + seconds * 1000))
    if (!state) return null
    seconds = state.earthKm / (lightKmPerSecond + state.sunKmPerSecond)
  }
  return { seconds, arrivesMs: leftMs + seconds * 1000 }
}

/** Position on the path since launch, in astronomical units from the Sun. */
export function positionAt(probe: Probe, ms: number): Vector {
  const { start, stepDays, points } = probe.path
  const step = Math.max(0, (ms - Date.parse(start)) / (stepDays * DAY_MS))
  const index = Math.min(Math.floor(step), points.length - 2)
  const u = Math.min(step - index, 1)
  return [0, 1, 2].map((axis) => points[index][axis] + (points[index + 1][axis] - points[index][axis]) * u) as Vector
}

export function pathUntil(probe: Probe, ms: number): Vector[] {
  const { start, stepDays, points } = probe.path
  const flown = Math.floor((ms - Date.parse(start)) / (stepDays * DAY_MS)) + 1
  return [...(points.slice(0, flown) as Vector[]), positionAt(probe, ms)]
}

/** First day in the data on which the probe is at least one light-day from Earth. */
export function lightDayReached(probe: Probe): Date | null {
  const index = probe.daily.findIndex(([earthKm]) => earthKm >= LIGHT_DAY_KM)
  // At index 0 the probe was already past it, so the data does not hold the date.
  return index > 0 ? new Date(dailyStart + (index - 1) * DAY_MS) : null
}
