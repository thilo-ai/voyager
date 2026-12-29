import { type PointerEvent, useEffect, useMemo, useRef, useState } from 'react'
import { BASELINE, LINE_HEIGHT, type Point, type Spot, placeLabels, textWidth, useFonts } from './labels'
import { LIGHT_DAY_KM, type Vector, kmPerAu, orbits, pathUntil, positionAt, probes } from './ephemeris'

const LIGHT_DAY_AU = LIGHT_DAY_KM / kmPerAu
const HEIGHT = 640
const PHONE = matchMedia('(max-width: 50rem)')
const YEARS = [1980, 1990, 2000, 2010, 2020]
const radians = (degrees: number) => (degrees * Math.PI) / 180

const OUTER_ORBIT_AU = Math.max(...orbits.flatMap((orbit) => orbit.points.map(([x, y, z]) => Math.hypot(x, y, z))))

/** Both flights to scale, seen from any side. Drawn from the Horizons paths. */
export function FlightMap({ now }: { now: number }) {
  useFonts()
  const [turn, setTurn] = useState(103)
  const [tilt, setTilt] = useState(14)
  const [phone, setPhone] = useState(PHONE.matches)
  const WIDTH = phone ? 580 : 1000
  const drag = useRef<{ x: number; y: number; turn: number; tilt: number } | null>(null)

  useEffect(() => {
    const update = () => setPhone(PHONE.matches)
    PHONE.addEventListener('change', update)
    return () => PHONE.removeEventListener('change', update)
  }, [])

  const flights = useMemo(
    () => probes.map((probe) => ({ probe, path: pathUntil(probe, now), here: positionAt(probe, now) })),
    [now],
  )

  const sinTurn = Math.sin(radians(turn))
  const cosTurn = Math.cos(radians(turn))
  const sinTilt = Math.sin(radians(tilt))
  const cosTilt = Math.cos(radians(tilt))
  const flat = ([x, y, z]: Vector) => [x * cosTurn - y * sinTurn, -(z * cosTilt + (x * sinTurn + y * cosTurn) * sinTilt)]

  // Fit Neptune's orbit and both probes, whichever way the map is turned.
  const ends = flights.map((flight) => flat(flight.here))
  const xs = [-OUTER_ORBIT_AU, OUTER_ORBIT_AU, ...ends.map((p) => p[0])]
  const ys = [-OUTER_ORBIT_AU * sinTilt, OUTER_ORBIT_AU * sinTilt, ...ends.map((p) => p[1])]
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const scale = Math.min((WIDTH - (phone ? 200 : 260)) / (right - left), (HEIGHT - 120) / (bottom - top), 5)
  const originX = WIDTH / 2 - ((left + right) / 2) * scale
  const originY = HEIGHT / 2 - ((top + bottom) / 2) * scale
  const place = (point: Vector) => {
    const [x, y] = flat(point)
    return [originX + x * scale, originY + y * scale]
  }
  const line = (points: Vector[]) => 'M' + points.map((p) => place(p).map((n) => n.toFixed(1)).join(' ')).join('L')

  const texts = new Map<string, { text: string; size: number; className: string }>()
  const spots: Spot[] = []
  const add = (key: string, [x, y]: number[], text: string, size: number, className: string, needed: boolean) => {
    texts.set(key, { text, size, className })
    spots.push({ key, x, y, width: textWidth(text, size) + 2, height: size * LINE_HEIGHT, gap: needed ? 12 : 9, needed })
  }
  for (const { probe, here } of flights) {
    add(probe.id, place(here), probe.name, phone ? 30 : 22, `name ${probe.id}`, true)
    for (const year of YEARS) {
      const at = place(positionAt(probe, Date.UTC(year, 0, 1)))
      // Near the Sun the years would sit on top of each other.
      if (Math.hypot(at[0] - originX, at[1] - originY) > 130) add(`${probe.id} ${year}`, at, String(year), phone ? 26 : 16, 'year-label', false)
    }
  }
  const lines = flights.map(({ path }) => path.map((point) => place(point) as unknown as Point))
  const labels = placeLabels(spots, { left: 2, top: 2, right: WIDTH - 2, bottom: HEIGHT - 2 }, lines)

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { x: event.clientX, y: event.clientY, turn, tilt }
  }
  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const from = drag.current
    if (!from) return
    setTurn((((from.turn + (event.clientX - from.x) * 0.4) % 360) + 360) % 360)
    setTilt(Math.min(90, Math.max(0, from.tilt + (event.clientY - from.y) * 0.3)))
  }
  const stop = () => {
    drag.current = null
  }

  return (
    <figure className="map">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label="Paths of both Voyagers since launch. Voyager 1 climbs above the plane of the planets, Voyager 2 dives below it."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={stop}
        onPointerCancel={stop}
      >
        <circle className="light-day" cx={originX} cy={originY} r={LIGHT_DAY_AU * scale} />
        {orbits.map((orbit) => (
          <path key={orbit.name} className="orbit" d={line(orbit.points as Vector[]) + 'Z'} />
        ))}
        {flights.map(({ probe, path, here }) => {
          const [x, y] = place(here)
          return (
            <g key={probe.id} className={probe.id}>
              <path className="flight" d={line(path)} />
              {YEARS.map((year) => {
                const [tx, ty] = place(positionAt(probe, Date.UTC(year, 0, 1)))
                return <circle key={year} className="year" cx={tx} cy={ty} r="2.6" />
              })}
              <circle className="here" cx={x} cy={y} r="6" />
            </g>
          )
        })}
        {[...labels].map(([key, box]) => {
          const { text, size, className } = texts.get(key)!
          return (
            <text key={key} className={className} style={{ fontSize: size }} x={box.left} y={box.top + size * BASELINE}>
              {text}
            </text>
          )
        })}
        <circle className="sun" cx={originX} cy={originY} r="3.5" />
      </svg>
      <figcaption>
        <span>
          To scale. The rings around the Sun are the orbits of Jupiter, Saturn, Uranus and Neptune. The dashed circle is one
          light-day from the Sun.
        </span>
        <label>
          Turn the map
          <input type="range" min="0" max="360" value={turn} onChange={(event) => setTurn(Number(event.target.value))} />
        </label>
      </figcaption>
    </figure>
  )
}
