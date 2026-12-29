import { type ProbeId, probes } from '../ephemeris'
import { formatDay, formatWhole } from '../format'
import { type Stop, policy } from './timeline'

const DAY_MS = 86_400_000
export const nameOf = (id: ProbeId) => probes.find((probe) => probe.id === id)!.name

function distanceInTime({ ms, taken }: Stop) {
  const days = Math.round((taken - ms) / DAY_MS)
  if (days === 0) return 'on the day of the flyby'
  return `${Math.abs(days)} ${Math.abs(days) === 1 ? 'day' : 'days'} ${days > 0 ? 'after' : 'before'} the flyby`
}

export function FlybyText({ stop }: { stop: Stop }) {
  const { photo } = stop
  return (
    <>
      <h3>
        <span className={stop.probe}>{nameOf(stop.probe)}</span> at {stop.planet}
      </h3>
      <p>
        Closest on {formatDay(new Date(stop.ms))}, about {formatWhole(Math.round(stop.distanceKm / 1000) * 1000)} km from the planet’s
        center.
      </p>
      <p className="credit">
        Photo taken {distanceInTime(stop)}, on {formatDay(new Date(stop.taken))}, about {stop.photoMillionKm} million km away.{' '}
        {photo.filled && 'The sharp part is the photo; the rest of the globe is filled in from its colors. '}
        {photo.credit}, <a href={photo.page}>{photo.id}</a>. License: <a href={policy}>JPL image use policy</a>, free to use with
        credit.
      </p>
    </>
  )
}

export function OutsideText() {
  return (
    <>
      <h3>No more planets ahead</h3>
      <p>
        After Neptune, both keep going. Voyager 1 left the bubble of the solar wind in August 2012, and Voyager 2 in November 2018.
      </p>
    </>
  )
}
