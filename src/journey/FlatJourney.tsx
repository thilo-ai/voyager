import { type ProbeId, type Vector, kmPerAu, probes } from '../ephemeris'
import { formatAu } from '../format'
import { BASELINE, LINE_HEIGHT, type Point, type Spot, placeLabels, textWidth, useFonts, useMedia } from '../labels'
import { type PlanetName, NIGHT, planetNames, planetPath, probeAt, probePath, sunKmAt } from './paths'
import { photoUrl } from './photos'
import { FlybyText, OutsideText, nameOf } from './Texts'
import type { Stop } from './timeline'

const NEPTUNE_AU = 30.5
/** Seen from above, the paths leave towards this direction, halfway between the two probes. */
const OUTWARD = (275 * Math.PI) / 180

const year = (ms: number) => new Date(ms).getUTCFullYear()

/** The planets and both paths from above, to scale, without 3D or motion. */
function FlatMap({ stops, now }: { stops: Stop[]; now: number }) {
  useFonts()
  const phone = useMedia('(max-width: 50rem)')
  const [width, height, font] = phone ? [580, 860, 27] : [1000, 620, 16]
  const scale = (phone ? width - 24 : height - 24) / 2 / NEPTUNE_AU
  const sun: Point = phone ? [width / 2, NEPTUNE_AU * scale + 12] : [NEPTUNE_AU * scale + 12, height / 2]
  // The paths run to the right on a wide screen and down on a phone.
  const turn = (phone ? -Math.PI / 2 : 0) - OUTWARD
  const place = ([x, y]: Vector): Point => {
    const [a, b] = [x / kmPerAu, y / kmPerAu]
    return [sun[0] + (a * Math.cos(turn) - b * Math.sin(turn)) * scale, sun[1] - (a * Math.sin(turn) + b * Math.cos(turn)) * scale]
  }
  const draw = (points: Point[]) => 'M' + points.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L')
  const inside = ([x, y]: Point) => x > 10 && x < width - 10 && y > 10 && y < height - 10
  const whole = (stretches: ReturnType<typeof probePath>) =>
    stretches.flatMap(({ origin, points }) => points.map((p): Point => place([p[0] + origin[0], p[1] + origin[1], p[2] + origin[2]])))

  const flights = probes.map((probe, i) => {
    const line = whole(probePath(probe.id, now, true))
    const leaves = line.findIndex((point) => !inside(point))
    const seen = leaves < 0 ? line : line.slice(0, leaves + 1)
    // On a phone the paths end side by side, so the second label stands higher up.
    const end = phone && i === 1 ? seen.findLast(([, y]) => y < height - 170)! : seen.at(-2)!
    return { probe, seen, end }
  })

  const visits = planetNames.flatMap((planet) => {
    const here = stops.filter((stop) => stop.planet === planet)
    if (!here.length) return []
    const [first, last] = [year(here[0].ms), year(here.at(-1)!.ms)]
    return [{ planet, dots: here.map((stop) => ({ probe: stop.probe, at: place(probeAt(stop.probe, stop.ms)) })), text: `${planet} ${first}${last > first ? `–${String(last).slice(2)}` : ''}` }]
  })

  const texts = new Map<string, { lines: string[]; className?: ProbeId }>()
  const spots: Spot[] = []
  const add = (key: string, [x, y]: Point, lines: string[], className?: ProbeId) => {
    texts.set(key, { lines, className })
    const wide = Math.max(...lines.map((text) => textWidth(text, font)))
    spots.push({ key, x, y, width: wide + 2, height: font * (LINE_HEIGHT + (lines.length - 1) * 1.25), gap: font * 0.7, needed: true })
  }
  for (const { probe, end } of flights) {
    const distance = formatAu(sunKmAt(probe, now))
    add(probe.id, end, phone ? [probe.name, distance, 'from the Sun'] : [probe.name, `${distance} from the Sun`], probe.id)
  }
  for (const { planet, dots, text } of visits) add(planet, dots.at(-1)!.at, [text])
  add('Sun', sun, ['Sun'])
  const labels = placeLabels(spots, { left: 4, top: 4, right: width - 4, bottom: height - 4 }, flights.map(({ seen }) => seen))

  return (
    <figure className="map">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="The solar system from above. Both paths curve at Jupiter and Saturn. Voyager 2 goes on to Uranus and Neptune."
      >
        {planetNames.map((name: PlanetName) => (
          <path key={name} className="orbit" d={draw(whole(planetPath(name, true)))} />
        ))}
        {flights.map(({ probe, seen }) => (
          <path key={probe.id} className={`flight ${probe.id}`} d={draw(seen)} />
        ))}
        {visits.flatMap(({ planet, dots }) =>
          dots.map(({ probe, at }) => <circle key={planet + probe} className={`here ${probe}`} cx={at[0]} cy={at[1]} r={font / 4} />),
        )}
        <circle className="sun" cx={sun[0]} cy={sun[1]} r={font / 4} />
        {[...labels].map(([key, box]) => {
          const { lines, className } = texts.get(key)!
          return (
            <text key={key} className={`flat-label ${className ?? ''}`} style={{ fontSize: font }}>
              {lines.map((text, i) => (
                <tspan key={text} x={box.left + 1} y={box.top + font * (BASELINE + i * 1.25)}>
                  {text}
                </tspan>
              ))}
            </text>
          )
        })}
      </svg>
      <figcaption>
        <span>
          To scale, seen from above. The rings are the orbits of the planets. The dots mark the flybys. Both paths go on far beyond the
          edge.
        </span>
      </figcaption>
    </figure>
  )
}

/** The photo over an almost black globe, so that the whole planet is there where the photo is cut off. */
function Planet({ stop: { photo, planet, probe }, light }: { stop: Stop; light: boolean }) {
  const { radius, squash } = photo
  const [cx, cy] = photo.centre
  const pole = ((photo.pole ?? 0) * Math.PI) / 180
  // Half the width and height of the turned globe.
  const wide = radius * Math.hypot(Math.sin(pole), squash * Math.cos(pole)) + 2
  const high = radius * Math.hypot(Math.cos(pole), squash * Math.sin(pole)) + 2
  const [left, top] = [Math.min(0, cx - wide), Math.min(0, cy - high)]
  const [width, height] = [Math.max(photo.width, cx + wide) - left, Math.max(photo.height, cy + high) - top]
  const percent = (part: number, whole: number) => `${(100 * part) / whole}%`
  return (
    <div className="planet" style={{ aspectRatio: `${width} / ${height}`, width: `min(100%, ${(24 * width) / height}rem)` }}>
      <svg viewBox={`${left} ${top} ${width} ${height}`} aria-hidden="true">
        <ellipse rx={radius * squash} ry={radius} transform={`translate(${cx} ${cy}) rotate(${-(photo.pole ?? 0)})`} fill={`url(#night-${photo.id})`} />
        <radialGradient id={`night-${photo.id}`}>
          <stop stopColor={NIGHT.middle} />
          <stop offset="1" stopColor={NIGHT.edge} />
        </radialGradient>
      </svg>
      <img
        src={photoUrl(photo.file, light)}
        style={{ left: percent(-left, width), top: percent(-top, height), width: percent(photo.width, width), height: percent(photo.height, height) }}
        loading="lazy"
        alt={`${planet}, photographed by ${nameOf(probe)}`}
      />
    </div>
  )
}

export function FlatJourney({ stops, now, light }: { stops: Stop[]; now: number; light: boolean }) {
  return (
    <section className="flat-journey">
      <h2>How they got there</h2>
      <p className="lead">
        Voyager 2 left Earth on August 20, 1977, and Voyager 1 on September 5. Between them they flew past four planets in twelve
        years.
      </p>
      <FlatMap stops={stops} now={now} />
      <ol className="flybys">
        {stops.map((stop) => (
          <li key={stop.photo.id}>
            <Planet stop={stop} light={light} />
            <div>
              <FlybyText stop={stop} />
            </div>
          </li>
        ))}
      </ol>
      <OutsideText />
    </section>
  )
}

