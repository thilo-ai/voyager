import { Suspense, lazy, useEffect, useState } from 'react'
import { Comparison, Counters } from './Counters'
import { FlightMap } from './FlightMap'
import { LightRuler } from './LightRuler'
import { Message } from './Message'
import { PaleBlueDot } from './PaleBlueDot'
import { RemoteSession } from './RemoteSession'
import { dataEnds, dataStarts, knownAt, lightDayReached, probes, source, stateAt } from './ephemeris'
import { formatDay, formatMonth } from './format'
import record from './golden-record.webp'
import { useDataEnded } from './useNow'

const Journey = lazy(() => import('./journey/Journey'))
const REPO = 'https://github.com/thilo-ai/voyager'
const [voyager1] = probes
const reached = lightDayReached(voyager1)

export function App() {
  const [openedAt] = useState(Date.now)
  const ended = useDataEnded()
  const now = knownAt(openedAt)
  const covered = probes.every((probe) => stateAt(probe, now))
  const title = ended ? `Where the Voyagers were on ${formatDay(dataEnds)}` : 'Where the Voyagers are right now'
  useEffect(() => {
    document.title = title
  }, [title])

  return (
    <>
      <header className="hero">
        <img className="record" src={record} width="1400" height="1400" alt="The gold-plated cover of the Voyager Golden Record, engraved with instructions for playing it" />
        <div className="hero-text">
          <h1>{title}</h1>
          <p className="intro">
            Two spacecraft left Earth in {voyager1.launchYear}, each carrying a golden record. Both are still flying outward.{' '}
            <a href="/spacecraft/">See the spacecraft up close</a>
          </p>
          {covered ? (
            <>
              {ended && (
                <p className="notice ended" role="alert">
                  The saved data ends on {formatDay(dataEnds)}. These are the last known positions, not where the Voyagers are now.
                  To follow them again, the data has to be <a href={`${REPO}#data`}>downloaded again</a> from NASA/JPL Horizons.
                </p>
              )}
              <Counters />
              <p className="key">
                The marks are the same distance in binary, written the way the record’s cover does it: an upright mark is one, a dash is zero.
              </p>
            </>
          ) : (
            <p className="notice" role="alert">
              The saved positions start on {formatDay(dataStarts)}, but this device says it is earlier. Check its date.
            </p>
          )}
        </div>
      </header>

      <main>
        <Suspense fallback={<div className="journey-space" />}>
          <Journey now={now} ended={ended} />
        </Suspense>

        {covered && (
          <>
            <section>
              <Comparison openedAt={openedAt} ended={ended} />
            </section>

            <section>
              <h2>One day away, at the speed of light</h2>
              {reached && (
                <p className="lead">
                  In {formatMonth(reached)}, Voyager 1 became the first human-made object to reach one light-day from Earth. A
                  radio signal now needs more than a day to get there, and as long again to come back.
                </p>
              )}
              <LightRuler ended={ended} />
            </section>

            <section>
              <h2>One went up, the other went down</h2>
              <p className="lead">
                The planets circle the Sun in nearly the same plane. Saturn bent Voyager 1’s path above it, and Neptune bent
                Voyager 2’s below it. Drag the map to look from another side.
              </p>
              <FlightMap now={now} />
            </section>

            <Message ended={ended} />

            <RemoteSession ended={ended} />
          </>
        )}
        <PaleBlueDot />
      </main>

      <footer>
        <h2>Where the numbers come from</h2>
        <p>
          Every position is from <a href={source.site}>{source.name}</a>, retrieved on {formatDay(new Date(source.retrieved))} and{' '}
          <a href={`${REPO}/tree/main/src/data`}>saved with the exact requests</a>. The page calculates the moments in between in
          your browser.
        </p>
        <p>
          These are predictions, not live tracking. JPL fitted the paths to tracking data that ends in {voyager1.trackedUntil}, so
          the last digits show the motion, not the precision. The early paths are rougher: before 1981 for Voyager 1 and before
          the end of August 1989 for Voyager 2, Horizons has the mission’s design path, matched to the main events of the flight.
        </p>
        <p>
          Golden Record photo: NASA/JPL. The planet photos are by the Voyagers, credited where they appear. The black sky is
          cut out of the planets, and the Pale Blue Dot is as NASA published it, only smaller. The 3D model of the spacecraft is{' '}
          <a href="https://science.nasa.gov/3d-resources/voyager-probe-b/">Voyager Probe (B)</a>, NASA/Michael D. Carbajal. JPL lets anyone use the photos under its <a href="https://www.jpl.nasa.gov/jpl-image-use-policy">image use policy</a>. <a href={REPO}>Source code</a> under the MIT license.
        </p>
        <p>
          Idea and direction: <span className="author">Igor Jeremić</span> (<a href="https://github.com/ijdigital">@ijdigital</a> on GitHub). Built with{' '}
          <a href="https://thilo-ai.com">Thilo-AI</a>.
        </p>
        <p>This is an independent site. It is not affiliated with NASA.</p>
      </footer>
    </>
  )
}
