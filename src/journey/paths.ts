import journey from '../data/journey.json'
import { type Probe, type ProbeId, type Vector, stateAt } from '../ephemeris'

interface Track {
  from: number
  stepMs: number
  rows: number[][]
}

export type PlanetName = keyof typeof journey.planets

const DAY_MS = 86_400_000
const load = (tracks: { start: string; stepSeconds: number; rows: number[][] }[]): Track[] =>
  tracks.map(({ start, stepSeconds, rows }) => ({ from: Date.parse(start), stepMs: stepSeconds * 1000, rows }))

const probeTracks: Record<ProbeId, Track[]> = {
  voyager1: load(journey.probes.voyager1),
  voyager2: load(journey.probes.voyager2),
}

export const launches: Record<ProbeId, number> = {
  voyager1: Math.min(...probeTracks.voyager1.map((track) => track.from)),
  voyager2: Math.min(...probeTracks.voyager2.map((track) => track.from)),
}

/** Days for one turn around the Sun, equatorial radius in km, and the north pole (IAU; right ascension, declination). */
export const planets: Record<PlanetName, { days: number; radius: number; pole?: [number, number] }> = {
  Mercury: { days: 87.969, radius: 2440 },
  Venus: { days: 224.701, radius: 6052 },
  Earth: { days: 365.256, radius: 6378 },
  Mars: { days: 686.98, radius: 3396 },
  Jupiter: { days: 4332.6, radius: 71492, pole: [268.057, 64.495] },
  Saturn: { days: 10759, radius: 60268, pole: [40.589, 83.537] },
  Uranus: { days: 30687, radius: 25559, pole: [257.311, -15.175] },
  Neptune: { days: 60190, radius: 24764, pole: [299.36, 43.46] },
}
/** The dark side of a globe: only just lighter than the sky (#05030a), and a little darker towards the edge. */
export const NIGHT = { middle: '#0e0c13', edge: '#08060d' }
export const planetNames = Object.keys(planets) as PlanetName[]

const planetTracks = Object.fromEntries(planetNames.map((name) => [name, load(journey.planets[name])])) as Record<PlanetName, Track[]>
const firstDay = planetTracks.Earth[0].from

/** Cubic Hermite interpolation between two rows, with the position and velocity Horizons gives for both. */
function interpolate({ from, stepMs, rows }: Track, ms: number): Vector {
  const step = (ms - from) / stepMs
  const index = Math.min(Math.floor(step), rows.length - 2)
  const u = step - index
  const v = 1 - u
  const seconds = stepMs / 1000
  const a = rows[index]
  const b = rows[index + 1]
  const on = (axis: number) =>
    (1 + 2 * u) * v * v * a[axis] +
    u * v * v * seconds * a[axis + 3] +
    u * u * (3 - 2 * u) * b[axis] -
    u * u * v * seconds * b[axis + 3]
  return [on(0), on(1), on(2)]
}

const covers = ({ from, stepMs, rows }: Track, ms: number) => ms >= from && ms <= from + stepMs * (rows.length - 1)

/** Kilometres from the Sun. The finest track that covers the moment comes last. */
export function probeAt(id: ProbeId, ms: number): Vector {
  const track = probeTracks[id].findLast((candidate) => covers(candidate, ms))
  if (track) return interpolate(track, ms)
  if (ms < launches[id]) return probeAt(id, launches[id])
  throw new RangeError(`No position for ${id} at ${new Date(ms).toISOString()}`)
}

/** From the same daily table as the rest of the page where that covers the moment, so that the numbers agree. */
export const sunKmAt = (probe: Probe, ms: number) => stateAt(probe, ms)?.sunKm ?? Math.hypot(...probeAt(probe.id, ms))

/** Mercury to Mars are saved for one orbit, which then repeats. */
export function planetAt(name: PlanetName, ms: number): Vector {
  const track = planetTracks[name].findLast((candidate) => covers(candidate, ms))
  if (track) return interpolate(track, ms)
  const year = planets[name].days * DAY_MS
  return interpolate(planetTracks[name][0], firstDay + ((((ms - firstDay) % year) + year) % year))
}

export const flybys = journey.flybys.map((flyby) => ({
  probe: flyby.probe as ProbeId,
  planet: flyby.planet as PlanetName,
  ms: Date.parse(flyby.time),
  distanceKm: flyby.distanceKm,
}))

const NEAR_MS = 20 * DAY_MS

export interface Stretch {
  /** Points are relative to this, so that they stay exact when the camera is close. */
  origin: Vector
  times: number[]
  points: Vector[]
}

/** Cuts a path into stretches. Around a flyby the points get as close as five minutes apart, or ten for a light scene. */
function stretches(at: (ms: number) => Vector, from: number, to: number, stepMs: number, near: { ms: number; origin: Vector }[], light: boolean) {
  const result: Stretch[] = []
  let home: Vector | undefined
  let last: { ms: number; point: Vector } | undefined
  const add = (ms: number) => {
    const point = at(ms)
    const origin = near.find((flyby) => Math.abs(ms - flyby.ms) < NEAR_MS)?.origin ?? SUN
    if (origin !== home) {
      home = origin
      result.push({ origin, times: last ? [last.ms] : [], points: last ? [minus(last.point, origin)] : [] })
    }
    const current = result.at(-1)!
    current.times.push(ms)
    current.points.push(minus(point, origin))
    last = { ms, point }
  }
  for (let ms = from; ms < to; ) {
    add(ms)
    const gap = Math.min(...near.map((flyby) => Math.abs(ms - flyby.ms)))
    ms += Math.min(stepMs, Math.max(light ? 600_000 : 300_000, gap / (light ? 14 : 30)))
  }
  add(to)
  return result.filter((stretch) => stretch.points.length > 1)
}

const SUN: Vector = [0, 0, 0]
const minus = (a: Vector, b: Vector): Vector => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const nearBy = (test: (flyby: (typeof flybys)[number]) => boolean) =>
  flybys.filter(test).map(({ planet, ms }) => ({ ms, origin: planetAt(planet, ms) }))

export const probePath = (id: ProbeId, until: number, light: boolean) =>
  stretches((ms) => probeAt(id, ms), launches[id], until, (light ? 20 : 5) * DAY_MS, nearBy((flyby) => flyby.probe === id), light)

export const planetPath = (name: PlanetName, light: boolean) => {
  const year = planets[name].days * DAY_MS
  return stretches((ms) => planetAt(name, ms), firstDay, firstDay + year, year / (light ? 120 : 360), nearBy((flyby) => flyby.planet === name), light)
}
