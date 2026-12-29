import { type FormEvent, useEffect, useRef, useState } from 'react'
import { answerFrom, dataEnds, probes, signalTo } from './ephemeris'
import { formatDay, formatDuration, formatLocal } from './format'
import { useNow } from './useNow'

interface Sent {
  command: string
  sentAt: number
}

const ID = 'remote-session'
const LONGEST = 60
/** There and back, for a server that is far away but on Earth. */
const SERVER_SECONDS = 1.5
const [voyager1] = probes

/** When a command reaches Voyager 1, and when the answer is back on Earth. */
function roundTrip(sentAt: number) {
  const there = signalTo(voyager1, sentAt)
  const back = there && answerFrom(voyager1, there.arrivesMs)
  return back && { there, back, seconds: there.seconds + back.seconds }
}

/** The journey above loads late and is very tall, so a link to this section keeps to it until the visitor does something. */
function useLanding() {
  const section = useRef<HTMLElement>(null)
  useEffect(() => {
    if (location.hash !== `#${ID}`) return
    const land = new ResizeObserver(() => section.current?.scrollIntoView())
    const events = ['wheel', 'touchstart', 'pointerdown', 'keydown', 'hashchange']
    const stop = () => {
      land.disconnect()
      for (const event of events) removeEventListener(event, stop)
    }
    land.observe(document.body)
    for (const event of events) addEventListener(event, stop, { passive: true })
    return stop
  }, [])
  return section
}

export function RemoteSession({ ended }: { ended: boolean }) {
  return (
    <section className="remote" id={ID} ref={useLanding()}>
      <h2>The slowest remote session</h2>
      <p className="lead">
        If you have worked on a server on the other side of the planet, you know the lag: a second, maybe two. The people who
        repair Voyager 1 work the same way, only their answer comes back after about two days.
      </p>
      {ended ? <LastKnown /> : <Session />}
      <div className="stories">
        <article>
          <h3>2023 to 2024: a broken chip</h3>
          <p>
            In November 2023, the data from Voyager 1 became unreadable. One memory chip had failed in the flight data subsystem,
            the computer that packs the data, and nobody can go there to replace it, so the team moved the code it held to other
            places in the memory, piece by piece. The first piece went out on April 18, 2024, the signal needed about 22.5 hours
            each way, and on April 20 the team saw that it had worked.
          </p>
          <p className="credit">
            Source: NASA/JPL,{' '}
            <a href="https://www.jpl.nasa.gov/news/nasas-voyager-1-resumes-sending-engineering-updates-to-earth">April 22, 2024</a>
          </p>
        </article>
        <article>
          <h3>2026: wrong settings</h3>
          <p>
            On November 14, 2026, the data stopped. Settings in the same computer had become wrong, and in December NASA was still
            looking into why. The team set them right with help from records of 1981, and on December 8 data about the state of the
            spacecraft came back. The command for science data went out on December 17, and the first of it arrived on December 19.
          </p>
          <p className="credit">
            Sources: NASA,{' '}
            <a href="https://science.nasa.gov/blogs/voyager/2026/12/10/nasas-voyager-1-sending-data-to-earth-again/">December 10</a>{' '}
            and{' '}
            <a href="https://science.nasa.gov/blogs/voyager/2026/12/22/nasas-voyager-1-returns-science-data-to-earth-again/">
              December 22, 2026
            </a>
          </p>
        </article>
      </div>
    </section>
  )
}

function LastKnown() {
  const trip = roundTrip(dataEnds.getTime())
  return (
    trip && (
      <p className="notice">
        On {formatDay(dataEnds)}, the last day of the saved data, an answer from Voyager 1 needed {formatDuration(trip.seconds)},
        there and back.
      </p>
    )
  )
}

function Session() {
  const [text, setText] = useState('uptime')
  const [sent, setSent] = useState<Sent | null>(null)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (text.trim()) setSent({ command: text.trim(), sentAt: Date.now() })
  }
  return (
    <>
      <div className="remote-try">
        <form onSubmit={submit}>
          <label htmlFor="remote-command">Your command</label>
          <input
            id="remote-command"
            type="text"
            maxLength={LONGEST}
            required
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="send"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <div className="message-send">
            <button type="submit">Send to both</button>
          </div>
        </form>
        <p className="honest">
          <strong>Nothing is really transmitted.</strong> Both answers are acted out in this browser, with the real distance to
          Voyager 1.
        </p>
      </div>
      {sent && (
        <p className="remote-sent">
          You sent: <span>{sent.command}</span>
        </p>
      )}
      <Server sent={sent} />
      <Voyager sent={sent} />
    </>
  )
}

function Ends({ name }: { name: string }) {
  return (
    <p className="remote-ends">
      <span aria-hidden="true">You</span>
      <span>{name}</span>
    </p>
  )
}

function Server({ sent }: { sent: Sent | null }) {
  const [answered, setAnswered] = useState<Sent | null>(null)
  useEffect(() => {
    if (!sent) return
    const timer = setTimeout(() => setAnswered(sent), SERVER_SECONDS * 1000)
    return () => clearTimeout(timer)
  }, [sent])
  const done = sent !== null && answered === sent
  const animationDuration = `${SERVER_SECONDS}s`
  return (
    <div className="remote-row">
      <Ends name="A server on the other side of the planet" />
      <div className="track" aria-hidden="true">
        {done && <div className="track-done" style={{ width: '100%' }} />}
        {sent && !done && (
          <div key={sent.sentAt}>
            <div className="track-done going" style={{ animationDuration }} />
            <b className="pulse going" style={{ animationDuration }} />
          </div>
        )}
      </div>
      {/* Only the answer is announced, so the texts before it are outside the status. */}
      {!done && <p>{sent ? 'Waiting for the answer.' : 'Waiting for your command.'}</p>}
      <p role="status">{done && `Answered after ${SERVER_SECONDS} seconds.`}</p>
    </div>
  )
}

function Voyager({ sent }: { sent: Sent | null }) {
  const trip = sent && roundTrip(sent.sentAt)
  return (
    <div className="remote-row voyager1">
      <Ends name="Voyager 1" />
      {trip ? <Progress sentAt={sent.sentAt} there={trip.there.seconds} back={trip.back.seconds} /> : <div className="track" aria-hidden="true" />}
      {!trip && <p>Waiting for your command.</p>}
      <p role="status">
        {trip && (
          // A new element for every command, so that it is announced again even within the same minute.
          <span key={sent.sentAt}>
            The command would arrive on <strong>{formatLocal(trip.there.arrivesMs)}</strong>. The answer would be back on{' '}
            <strong>{formatLocal(trip.back.arrivesMs)}</strong>, your time.
          </span>
        )}
      </p>
      {trip && <Countdown until={trip.back.arrivesMs} />}
    </div>
  )
}

/** To scale: the pulse needs as long for this line as a real signal for the distance. */
function Progress({ sentAt, there, back }: { sentAt: number; there: number; back: number }) {
  const seconds = Math.max(0, (useNow(50) - sentAt) / 1000)
  const reached = Math.min(1, seconds / there)
  const returned = Math.min(1, Math.max(0, (seconds - there) / back))
  return (
    <div className="track" aria-hidden="true">
      <div className="track-done" style={{ width: `${reached * 100}%` }} />
      <b className="pulse" style={{ left: `${(reached - returned) * 100}%` }} />
    </div>
  )
}

function Countdown({ until }: { until: number }) {
  const left = Math.max(0, (until - useNow(50)) / 1000)
  return <p>Still to wait: {formatDuration(left)}</p>
}
