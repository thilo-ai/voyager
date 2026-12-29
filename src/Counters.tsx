import { type Probe, kmPerAu, lightKmPerSecond, probes, stateAt } from './ephemeris'
import { formatDuration, formatOne, formatTwo, formatWhole } from './format'
import { useNow } from './useNow'

const CONSTELLATIONS: Record<string, string> = { Oph: 'Ophiuchus', Pav: 'Pavo' }

/** The number in binary, drawn like on the record's cover: | is 1 and – is 0. */
function EngravedNumber({ value }: { value: number }) {
  const bits = Math.floor(value).toString(2)
  return (
    <svg className="engraved" viewBox={`0 0 ${bits.length * 10} 12`} aria-hidden="true">
      <path
        d={[...bits].map((bit, i) => (bit === '1' ? `M${i * 10 + 5} 1v10` : `M${i * 10 + 1.5} 6h7`)).join('')}
      />
    </svg>
  )
}

function Counter({ probe }: { probe: Probe }) {
  const state = stateAt(probe, useNow(60))
  if (!state) return null
  return (
    <article className={`counter ${probe.id}`}>
      <h2>{probe.name}</h2>
      <p className="distance">
        <span className="digits">{formatWhole(Math.floor(state.earthKm))}</span> <span className="unit">km from Earth</span>
      </p>
      <EngravedNumber value={state.earthKm} />
    </article>
  )
}

export function Counters() {
  return (
    <div className="counters">
      {probes.map((probe) => (
        <Counter key={probe.id} probe={probe} />
      ))}
    </div>
  )
}

export function Comparison({ openedAt }: { openedAt: number }) {
  const now = useNow(100)
  const states = probes.map((probe) => stateAt(probe, now))
  if (states.some((state) => !state)) return null
  const row = (label: string, value: (state: NonNullable<(typeof states)[number]>) => string) => (
    <tr>
      <th scope="row">{label}</th>
      {states.map((state, i) => (
        <td key={probes[i].id}>{value(state!)}</td>
      ))}
    </tr>
  )
  return (
    <table className="comparison">
      <thead>
        <tr>
          <td />
          {probes.map((probe) => (
            <th key={probe.id} scope="col" className={probe.id}>
              {probe.name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {row('A radio signal takes', (s) => formatDuration(s.earthKm / lightKmPerSecond))}
        {row('Distance from the Sun', (s) => `${formatTwo(s.sunKm / kmPerAu)} au`)}
        {row('Speed, relative to the Sun', (s) => `${formatTwo(s.speedKmPerSecond)} km/s`)}
        {row('Flown since you opened this page', (s) => `${formatWhole((s.speedKmPerSecond * (now - openedAt)) / 1000)} km`)}
        {row('Distance from Earth changes by', (s) =>
          `${s.earthKmPerSecond < 0 ? '−' : '+'}${formatOne(Math.abs(s.earthKmPerSecond))} km/s`,
        )}
        <tr>
          <th scope="row">Seen from Earth, in the constellation</th>
          {probes.map((probe) => (
            <td key={probe.id}>{CONSTELLATIONS[probe.constellation] ?? probe.constellation}</td>
          ))}
        </tr>
      </tbody>
    </table>
  )
}
