import { useRef, useState } from 'react'
import photo from '../golden-record.webp'
import { type DrawingId, drawings, reading } from './drawings'

/** Thinner and thinner outlines on top of each other: the light fades out at its edge. */
const EDGE = [72, 60, 48, 36, 24, 12]

export function Cover() {
  const [chosen, setChosen] = useState<DrawingId | null>(null)
  const [near, setNear] = useState<DrawingId | null>(null)
  const list = useRef<HTMLUListElement>(null)

  const choose = (id: DrawingId) => setChosen(chosen === id ? null : id)

  function pick(id: DrawingId) {
    choose(id)
    // On a phone the list scrolls under the cover.
    requestAnimationFrame(() => list.current?.querySelector('.chosen')?.scrollIntoView({ block: 'nearest' }))
  }

  return (
    <section className="cover">
      <header className="cover-intro">
        <p>
          <a href="/spacecraft/">The spacecraft, up close</a>
        </p>
        <h1>The Golden Record</h1>
        <p>
          Both Voyagers carry the same gold-plated record. Its cover tells whoever finds it how to play it and where it came from.
          Click a drawing to see what it means.
        </p>
      </header>

      <div className={`cover-photo ${chosen ? 'dimmed' : ''}`}>
        <img src={photo} width="1400" height="1400" alt="The cover of the Golden Record, a round gold-plated plate engraved with eight drawings" />
        {/* The list has the same drawings as buttons, for the keyboard and screen readers. */}
        <svg viewBox="0 0 1400 1400" aria-hidden="true" onClick={() => setChosen(null)}>
          <defs>
            <mask id="light" maskUnits="userSpaceOnUse" x="0" y="0" width="1400" height="1400">
              <rect width="1400" height="1400" fill="#fff" />
              {drawings.map(({ id, outline }) => (
                <g key={id} className={chosen === id ? 'lit' : near === id ? 'near' : ''}>
                  {EDGE.map((width) => (
                    <path key={width} d={outline} strokeWidth={width} />
                  ))}
                  <path d={outline} />
                </g>
              ))}
            </mask>
          </defs>
          <circle className="shade" cx="700" cy="703" r="680" mask="url(#light)" />
          {drawings.map(({ id, outline }) => (
            <path
              key={id}
              d={outline}
              className="drawing"
              onClick={(event) => {
                // A click beside the drawings reaches the svg and closes the open one.
                event.stopPropagation()
                pick(id)
              }}
              onPointerEnter={(event) => event.pointerType === 'mouse' && setNear(id)}
              onPointerLeave={() => setNear(null)}
            />
          ))}
        </svg>
      </div>

      <div className="cover-list">
        <ul className="craft-list" ref={list}>
          {reading.map(({ id, name, text }) => (
            <li key={id} className={chosen === id ? 'chosen' : ''}>
              <h2>
                <button
                  type="button"
                  aria-expanded={chosen === id}
                  onClick={() => choose(id)}
                  onPointerEnter={(event) => event.pointerType === 'mouse' && setNear(id)}
                  onPointerLeave={() => setNear(null)}
                >
                  {name}
                </button>
              </h2>
              {chosen === id && (
                <div>
                  {text.map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
