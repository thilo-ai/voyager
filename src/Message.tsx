import { type FormEvent, useEffect, useRef, useState } from 'react'
import { dataEnds, kmPerAu, lightKmPerSecond, probes, signalTo } from './ephemeris'
import { formatDay, formatDuration, formatExactLocal, formatExactUt, formatWhole } from './format'
import { useNow } from './useNow'

interface Sent {
  text: string
  sentAt: number
}

const KEY = 'voyager-message'
const LONGEST = 140
const [voyager1] = probes

/** Average distances, as the time light needs for them. */
const PASSES = [
  { name: 'Moon', seconds: 384_400 / lightKmPerSecond },
  { name: 'Sun', seconds: kmPerAu / lightKmPerSecond },
  { name: 'Jupiter', seconds: (5.2 * kmPerAu) / lightKmPerSecond },
  { name: 'Neptune', seconds: (30.07 * kmPerAu) / lightKmPerSecond },
]

function load(): Sent | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Sent> | null
    if (typeof saved?.text !== 'string' || typeof saved.sentAt !== 'number' || !signalTo(voyager1, saved.sentAt)) return null
    return { text: saved.text, sentAt: saved.sentAt }
  } catch {
    return null
  }
}

/** Without storage the message lasts until the page is closed. */
function save(sent: Sent | null) {
  try {
    if (sent) localStorage.setItem(KEY, JSON.stringify(sent))
    else localStorage.removeItem(KEY)
    return true
  } catch {
    return false
  }
}

export function Message({ ended }: { ended: boolean }) {
  const [sent, setSent] = useState(load)
  const [kept, setKept] = useState(true)
  // The part with the focus goes away on both buttons, so the next part takes it over.
  const [used, setUsed] = useState(false)
  const change = (next: Sent | null) => {
    setKept(save(next))
    setSent(next)
    setUsed(true)
  }
  return (
    <section className="message">
      <h2>Say something to Voyager 1</h2>
      <p className="lead">Write a short message and follow it out of the solar system at the speed of light.</p>
      <p className="honest">
        <strong>Nothing is really transmitted.</strong> This is a simulation with the real distance. Your message stays in this
        browser and is not sent to anyone, not even to this site.
      </p>
      {sent && signalTo(voyager1, sent.sentAt) ? (
        <Signal sent={sent} kept={kept} focus={used} onAgain={() => change(null)} />
      ) : ended ? (
        <p className="notice">
          New messages have to wait. The saved positions end on {formatDay(dataEnds)}, so the page can’t work out when a signal
          would arrive until they are downloaded again.
        </p>
      ) : (
        <Form focus={used} onSend={(text) => change({ text, sentAt: Date.now() })} />
      )}
    </section>
  )
}

function Form({ focus, onSend }: { focus: boolean; onSend: (text: string) => void }) {
  const [text, setText] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (text.trim()) onSend(text.trim())
  }
  return (
    <form onSubmit={submit}>
      <label htmlFor="message-text">Your message</label>
      <textarea
        id="message-text"
        rows={3}
        maxLength={LONGEST}
        required
        autoFocus={focus}
        aria-describedby="message-left"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <div className="message-send">
        <button type="submit">Start the signal</button>
        <span id="message-left">{LONGEST - text.length} characters left</span>
      </div>
    </form>
  )
}

function Signal({ sent, kept, focus, onAgain }: { sent: Sent; kept: boolean; focus: boolean; onAgain: () => void }) {
  const now = useNow(50)
  const text = useRef<HTMLQuoteElement>(null)
  useEffect(() => {
    if (focus) text.current?.focus({ preventScroll: true })
  }, [focus])

  const signal = signalTo(voyager1, sent.sentAt)
  if (!signal) return null
  const seconds = Math.min(signal.seconds, Math.max(0, (now - sent.sentAt) / 1000))
  const arrived = seconds >= signal.seconds
  // The fourth root makes room for the first seconds and still leaves the planets apart.
  const at = (time: number) => `${(time / signal.seconds) ** 0.25 * 100}%`

  return (
    <div className="signal voyager1">
      <blockquote ref={text} tabIndex={-1}>
        {sent.text}
      </blockquote>
      <p className="signal-km">
        <span>{formatWhole(Math.floor(seconds * lightKmPerSecond))}</span> km from Earth
      </p>
      <div className="track" aria-hidden="true">
        <div className="track-done" style={{ width: at(seconds) }} />
        <span className="track-end">Earth</span>
        <span className="track-end">Voyager 1</span>
        {PASSES.map((pass) => (
          <i key={pass.name} className={seconds >= pass.seconds ? 'passed' : undefined} style={{ left: at(pass.seconds) }}>
            <span>{pass.name}</span>
          </i>
        ))}
        <b className="pulse" style={{ left: at(seconds) }} />
      </div>
      <p className="signal-scale">
        The signal never slows down. The line is stretched near Earth so that you can see it start: the last third is most of the
        way. The Moon, the Sun and the planets only mark how far away they are; the signal does not fly past them.
      </p>
      <div className="arrival">
        <p role="status">
          {arrived ? 'A real signal would have reached Voyager 1 on' : 'A real signal would reach Voyager 1 on'}{' '}
          <strong>{formatExactLocal(signal.arrivesMs)}</strong>
        </p>
        <p>
          That is {formatExactUt(signal.arrivesMs)}, {formatDuration(signal.seconds)} after it left.{' '}
          {!arrived && <>Still to go: {formatDuration(signal.seconds - seconds)}.</>}
        </p>
        <p>
          {!kept
            ? 'This browser does not let the page save anything, so the message is gone when you close it.'
            : arrived
              ? 'The message is still only in this browser.'
              : 'You can close the page and look again tomorrow. The message is saved in this browser only.'}
        </p>
      </div>
      <button type="button" onClick={onAgain}>
        Write another message
      </button>
    </div>
  )
}
