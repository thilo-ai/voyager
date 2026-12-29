import photoData from '../data/photos.json'
import { flybys, launches, planetAt, probeAt } from './paths'

/** All lengths are in hundredths of the screen height, the unit of `svh`. */
const LAUNCH = 200
const STILL = 140
const TRANSIT = 200
const TODAY = 330
/** The rest of the last stretch stays on today. */
const ARRIVED = 0.93

const HOUR = 3_600_000
/** Share of a transit spent leaving one planet, and again arriving at the next. */
const RAMP = 0.4

/**
 * How the camera stands at each flyby. It starts from the side the photo was taken from, then turns
 * and lifts by some degrees so that the path and the planet's own motion are easier to see.
 * The camera is still from `before` to `after`, in hours around the closest approach.
 */
const WIDE = [
  { turn: -10, lift: 5, before: 7, after: 1 },
  { turn: -40, lift: 15, before: 1, after: 8 },
  { turn: 10, lift: -12, before: 4, after: 4 },
  { turn: -30, lift: 14, before: 3, after: 4 },
  { turn: 20, lift: 5, before: 3, after: 1.5 },
  { turn: 22, lift: 10, before: 2, after: 2.5 },
]

/** On a phone: shorter stretches of time from other sides, so that the planet can fill the screen. */
const CLOSE = [
  { turn: 36, lift: 6, before: 3, after: 1 },
  { turn: -42, lift: 6, before: 0.5, after: 2.5 },
  { turn: 42, lift: 12, before: 3, after: 1 },
  { turn: -12, lift: 18, before: 0.5, after: 1.5 },
  { turn: 42, lift: 6, before: 3, after: 0.5 },
  { turn: 24, lift: 12, before: 0.5, after: 1.5 },
]

export const { policy } = photoData
type Photo = Omit<(typeof photoData.photos)[number], 'centre'> & {
  centre: number[]
  pole?: number
  sun?: number
  ringTilt?: number
  millionKm?: number
  /** The part of the globe outside the photo is filled in from its colours. */
  filled?: boolean
}

export const buildStops = (close: boolean) => flybys.map((flyby, i) => {
  const photo: Photo = photoData.photos[i]
  if (photo.probe !== flyby.probe || photo.planet !== flyby.planet) throw new Error(`Photo ${photo.id} belongs to another flyby`)
  const taken = Date.parse(`${photo.taken}T12:00Z`)
  const from = probeAt(flyby.probe, taken)
  const planet = planetAt(flyby.planet, taken)
  const [x, y, z] = [from[0] - planet[0], from[1] - planet[1], from[2] - planet[2]]
  const view = (close ? CLOSE : WIDE)[i]
  return {
    ...flyby,
    photo,
    taken,
    /** As NASA's caption gives it; from the path, to the nearest million, where the caption has none. */
    photoMillionKm: photo.millionKm ?? Math.round(Math.hypot(x, y, z) / 1e6),
    from: flyby.ms - view.before * HOUR,
    to: flyby.ms + view.after * HOUR,
    azimuth: Math.atan2(y, x) + (view.turn * Math.PI) / 180,
    elevation: Math.atan2(z, Math.hypot(x, y)) + (view.lift * Math.PI) / 180,
  }
})
export type Stop = ReturnType<typeof buildStops>[number]

export interface Moment {
  ms: number
  /** 0 with the camera still at a planet, 1 with the whole journey in view. */
  overview: number
  /** The flyby the camera is at, leaving or arriving at. */
  stop: number
  /** Position among the overviews: whole numbers at the transits, 0 for the launch. */
  transit: number
}

interface Segment {
  start: number
  length: number
  /** `s` runs from 0 to 1 through the segment. */
  at: (s: number) => Moment
}

export const smooth = (value: number) => {
  const v = Math.min(1, Math.max(0, value))
  return v * v * (3 - 2 * v)
}

/**
 * Time slows from years to minutes per screen as the camera closes in. The speed follows the zoom and
 * joins the speed of the flybys on both sides; the top speed is solved so that the dates fit.
 */
function transitTime(from: number, to: number, length: number, slow: { before?: number; after?: number }) {
  const STEPS = 600
  const overview = (s: number) =>
    Math.min(slow.before ? smooth(s / RAMP) : 1, slow.after ? smooth((1 - s) / RAMP) : 1)
  const run = (top: number) => {
    const sums = [0]
    for (let i = 0; i < STEPS; i++) {
      const s = (i + 0.5) / STEPS
      const edge = Math.log((s < 0.5 ? slow.before : slow.after) ?? slow.before ?? slow.after ?? 1)
      sums.push(sums[i] + (Math.exp(edge + (top - edge) * overview(s)) * length) / STEPS)
    }
    return sums
  }
  let low = 0
  let high = 40
  for (let i = 0; i < 60; i++) {
    const middle = (low + high) / 2
    if (run(middle)[STEPS] < to - from) low = middle
    else high = middle
  }
  const sums = run(high)
  const total = sums[STEPS]
  const ms = (s: number) => {
    const step = Math.min(Math.max(s, 0), 1) * STEPS
    const i = Math.min(Math.floor(step), STEPS - 1)
    return from + ((sums[i] + (sums[i + 1] - sums[i]) * (step - i)) / total) * (to - from)
  }
  return { ms, overview }
}

export function buildTimeline(now: number, close: boolean) {
  const stops = buildStops(close)
  const segments: Segment[] = []
  const add = (length: number, at: Segment['at']) => {
    const previous = segments.at(-1)
    segments.push({ start: previous ? previous.start + previous.length : 0, length, at })
  }
  const pace = (stop: Stop) => (stop.to - stop.from) / STILL

  const launch = transitTime(launches.voyager2, stops[0].from, LAUNCH, { after: pace(stops[0]) })
  add(LAUNCH, (s) => ({ ms: launch.ms(s), overview: launch.overview(s), stop: 0, transit: 0 }))
  stops.forEach((stop, i) => {
    add(STILL, (s) => ({ ms: stop.from + (stop.to - stop.from) * s, overview: 0, stop: i, transit: i + s }))
    const next = stops[i + 1]
    const length = next ? TRANSIT : TODAY
    const share = next ? 1 : ARRIVED
    const time = transitTime(stop.to, next?.from ?? now, length * share, { before: pace(stop), after: next && pace(next) })
    add(length, (s) => ({ ms: time.ms(s / share), overview: time.overview(s / share), stop: next && s > 0.5 ? i + 1 : i, transit: i + 1 }))
  })

  const last = segments.at(-1)!
  const length = last.start + last.length
  const momentAt = (position: number): Moment => {
    const p = Math.min(length, Math.max(0, position))
    const segment = segments.findLast((candidate) => candidate.start <= p)!
    return segment.at((p - segment.start) / segment.length)
  }
  return { stops, close, segments, length, momentAt }
}
export type Timeline = ReturnType<typeof buildTimeline>
