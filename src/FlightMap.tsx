import { type PointerEvent, useEffect, useMemo, useRef, useState } from 'react'
import { LIGHT_DAY_KM, type Vector, kmPerAu, orbits, pathUntil, positionAt, probes } from './ephemeris'

const LIGHT_DAY_AU = LIGHT_DAY_KM / kmPerAu
const HEIGHT = 640
const PHONE = matchMedia('(max-width: 50rem)')
const YEARS = [1980, 1990, 2000, 2010, 2020]
const radians = (degrees: number) => (degrees * Math.PI) / 180

const OUTER_ORBIT_AU = Math.max(...orbits.flatMap((orbit) => orbit.points.map(([x, y, z]) => Math.hypot(x, y, z))))

/** Both flights to scale, seen from any side. Drawn from the Horizons paths. */
export function FlightMap({ now }: { now: number }) {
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
          const labelAbove = x > WIDTH - 140
          // Year labels stand beside the line, on the side away from the other probe.
          const [fromX, fromY] = place(positionAt(probe, Date.UTC(2000, 0, 1)))
          const length = Math.hypot(x - fromX, y - fromY) || 1
          const side = (y < originY ? 1 : -1) * (x < fromX ? -1 : 1)
          const offX = ((y - fromY) / length) * side
          const offY = (-(x - fromX) / length) * side
          const gap = phone ? 18 : 13
          return (
            <g key={probe.id} className={probe.id}>
              <path className="flight" d={line(path)} />
              {YEARS.map((year) => {
                const [tx, ty] = place(positionAt(probe, Date.UTC(year, 0, 1)))
                // Near the Sun the labels would sit on top of each other.
                const roomy = Math.hypot(tx - originX, ty - originY) > 130
                return (
                  <g key={year} className="year">
                    <circle cx={tx} cy={ty} r="2.6" />
                    {roomy && (
                      <text
                        x={tx + offX * gap}
                        y={ty + offY * gap}
                        textAnchor={offX < -0.3 ? 'end' : offX > 0.3 ? 'start' : 'middle'}
                        dominantBaseline="middle"
                      >
                        {year}
                      </text>
                    )}
                  </g>
                )
              })}
              <circle className="here" cx={x} cy={y} r="6" />
              <text className="name" x={x + (labelAbove ? 0 : 14)} y={y + (labelAbove ? -22 : 6)} textAnchor={labelAbove ? 'middle' : 'start'}>
                {probe.name}
              </text>
            </g>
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
