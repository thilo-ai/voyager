import { dataEnds, knownAt, lightKmPerSecond, probes, signalTo, stateAt } from './ephemeris'
import { formatDay, formatDuration, formatLocal } from './format'
import { useNow } from './useNow'

const HOUR_KM = lightKmPerSecond * 3600

/** Earth to both probes on one straight scale, measured in light-hours. */
export function LightRuler({ ended }: { ended: boolean }) {
  const now = knownAt(useNow(1000))
  const marks = probes.flatMap((probe) => {
    const state = stateAt(probe, now)
    return state ? [{ probe, hours: state.earthKm / HOUR_KM }] : []
  })
  if (marks.length === 0) return null
  const end = Math.ceil(Math.max(24, ...marks.map((mark) => mark.hours)) + 0.4)
  const at = (hours: number) => `${(hours / end) * 100}%`

  return (
    <>
      <div
        className="ruler"
        role="img"
        aria-label={marks.map((m) => `${m.probe.name}: ${formatDuration(m.hours * 3600)} from Earth at the speed of light`).join('. ')}
      >
        <div className="ruler-line" />
        {Array.from({ length: end + 1 }, (_, hour) => (
          <i key={hour} className={hour === 24 ? 'tick day' : hour % 6 === 0 ? 'tick major' : 'tick'} style={{ left: at(hour) }}>
            {hour === 0 ? <span>Earth</span> : hour === 24 ? <span>one light-day</span> : hour % 6 === 0 && <span>{hour} h</span>}
          </i>
        ))}
        {marks.map(({ probe, hours }) => (
          <b key={probe.id} className={`mark ${probe.id}`} style={{ left: at(hours) }}>
            <span>{probe.name}</span>
          </b>
        ))}
      </div>
      <div className="signals">
        {marks.map(({ probe, hours }) => ended ? (
          <p key={probe.id}>
            On {formatDay(dataEnds)}, a signal needed <strong>{formatDuration(hours * 3600)}</strong> to reach{' '}
            <strong className={probe.id}>{probe.name}</strong>.
          </p>
        ) : (
          <p key={probe.id}>
            Say hello to <strong className={probe.id}>{probe.name}</strong> now and it hears you on{' '}
            <strong>{formatLocal(signalTo(probe, now)?.arrivesMs ?? now + hours * 3_600_000)}</strong>. The answer is back on{' '}
            <strong>{formatLocal(now + 2 * hours * 3_600_000)}</strong>, your time.
          </p>
        ))}
      </div>
    </>
  )
}
