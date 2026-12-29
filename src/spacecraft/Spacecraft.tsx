import { useEffect, useRef, useState } from 'react'
import { useFonts } from '../labels'
import { type PartId, parts } from './parts'
import picture from './voyager-probe.webp'

const credit = <a href="https://science.nasa.gov/3d-resources/voyager-probe-b/">Voyager Probe (B)</a>

export function Spacecraft() {
  const host = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const viewer = useRef<ReturnType<typeof import('./viewer').createViewer>>(undefined)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [chosen, setChosen] = useState<PartId | null>(null)
  const fonts = useFonts()

  const choose = (id: PartId | null) => {
    setChosen(id)
    viewer.current?.show(id)
  }
  // On the model, a second click on a part with a page of its own opens the page.
  const pickOnModel = (id: PartId) => {
    const more = parts.find((part) => part.id === id)?.more
    if (more && chosen === id) location.assign(more.href)
    else choose(id)
  }
  const pick = useRef(pickOnModel)
  pick.current = pickOnModel

  useEffect(() => {
    let gone = false
    const box = host.current!
    const labels = parts.map(({ id }) => ({
      id,
      button: box.querySelector<HTMLElement>(`button[data-part=${id}]`)!,
      line: box.querySelector<SVGLineElement>(`line[data-part=${id}]`)!,
      dot: box.querySelector<SVGCircleElement>(`circle[data-part=${id}]`)!,
    }))
    Promise.all([import('./viewer'), import('../voyager-model')])
      .then(async ([{ createViewer }, { loadVoyager }]) => {
        const pieces = await loadVoyager()
        if (gone) return
        viewer.current = createViewer(pieces, box, canvas.current!, labels, (id) => pick.current(id))
        setState('ready')
      })
      .catch((error: unknown) => {
        console.error(error)
        if (!gone) setState('failed')
      })
    return () => {
      gone = true
      viewer.current?.dispose()
      viewer.current = undefined
    }
  }, [])

  // The web font changes the size of the labels.
  useEffect(() => {
    if (fonts) viewer.current?.refresh()
  }, [fonts])

  // On a phone the list scrolls under the model. Show all of it where it fits, and at least the chosen part.
  useEffect(() => {
    if (!chosen) return
    list.current?.scrollIntoView({ block: 'nearest' })
    list.current?.querySelector('.chosen')?.scrollIntoView({ block: 'nearest' })
  }, [chosen])

  const failed = state === 'failed'
  return (
    <main className={`craft ${state}`}>
      <div className="craft-text">
        <p>
          <a href="/">Where the Voyagers are right now</a>
        </p>
        <h1>The spacecraft, up close</h1>
        {failed ? (
          <div className="craft-parts">
            <p>The 3D model can’t be shown in this browser. Here is a picture of it, and what the main parts do.</p>
            {parts.map(({ id, name, text, more }) => (
              <article key={id}>
                <h2>{name}</h2>
                {text.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
                {more && <a href={more.href}>{more.name}</a>}
              </article>
            ))}
          </div>
        ) : (
          <>
            <p>Both Voyagers have the same design. Drag the model to turn it, scroll or pinch to zoom.</p>
            <ul className="craft-list" ref={list} aria-live="polite">
              {parts.map(({ id, name, text, more }) => (
                <li key={id} className={chosen === id ? 'chosen' : ''}>
                  <h2>
                    <button type="button" aria-expanded={chosen === id} onClick={() => choose(id)}>
                      {name}
                    </button>
                  </h2>
                  {chosen === id && (
                    <div>
                      {text.map((paragraph) => (
                        <p key={paragraph}>{paragraph}</p>
                      ))}
                      {more && <a href={more.href}>{more.name}</a>}
                      <button type="button" className="whole" onClick={() => choose(null)}>
                        Show the whole spacecraft
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="credit">
          3D model: {credit}, NASA/Michael D. Carbajal.
        </p>
      </div>

      <div className="craft-view" ref={host}>
        {failed ? (
          <img src={picture} width="1600" height="900" alt="A Voyager: a white dish on a dark ten-sided body, with a long thin boom, a row of generators and an arm with cameras" />
        ) : (
          <>
            <canvas
              ref={canvas}
              tabIndex={0}
              role="img"
              aria-label="3D model of a Voyager. The arrow keys turn it, plus and minus zoom."
            />
            <svg aria-hidden="true">
              {parts.map(({ id }) => (
                <g key={id} className={chosen === id ? 'chosen' : ''}>
                  <line data-part={id} />
                  <circle data-part={id} r="3.5" />
                </g>
              ))}
            </svg>
            {parts.map(({ id, name, more }) => (
              <button key={id} type="button" data-part={id} aria-pressed={chosen === id} className={more && chosen === id ? 'opens' : ''}>
                <span>{more && chosen === id ? more.name : name}</span>
              </button>
            ))}
            {state === 'loading' && <p className="craft-loading">Loading the model…</p>}
          </>
        )}
      </div>
    </main>
  )
}
