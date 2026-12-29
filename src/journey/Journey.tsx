import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { dataEnds, probes } from '../ephemeris'
import { formatAu, formatClock, formatDay } from '../format'
import { type Spot, placeLabels, useMedia } from '../labels'
import { FlatJourney } from './FlatJourney'
import { planetNames, sunKmAt } from './paths'
import { FlybyText, OutsideText } from './Texts'
import { type Timeline, buildTimeline } from './timeline'

const PHONE = '(max-width: 52rem), (max-height: 34rem)'
/** The text stands under the picture; everywhere else it stands beside it. Also in index.css. */
const STACKED = '(max-width: 52rem) and (orientation: portrait)'
const LABELS = [...probes.map(({ id, name }) => ({ id, name, className: id })), ...['Sun', ...planetNames].map((name) => ({ id: name, name, className: '' }))]
/** With less room than this beside the text, the flat map shows more. */
const SMALLEST = 150
/** How far before and after its stretch a text shows, in hundredths of the screen height. */
const MARGIN = 6

/** Pins the text for as long as it shows, in step with the picture. */
function legStyle(from: number, to: number, length: number) {
  const start = Math.max(0, from - MARGIN - 2)
  return { top: `${start}svh`, height: `${Math.min(to + MARGIN + 2, length) - start + 100}svh` }
}

function canDraw3D() {
  const context = document.createElement('canvas').getContext('webgl2')
  context?.getExtension('WEBGL_lose_context')?.loseContext()
  return context !== null
}

export default function Journey({ now, ended }: { now: number; ended: boolean }) {
  const light = useMedia(PHONE)
  const calm = useMedia('(prefers-reduced-motion: reduce)')
  const [flat, setFlat] = useState(() => !canDraw3D())
  const timeline = useMemo(() => buildTimeline(now, light), [now, light])
  return (
    <>
      {calm || flat ? (
        <FlatJourney stops={timeline.stops} now={now} light={light} />
      ) : (
        <Flight timeline={timeline} now={now} ended={ended} onFail={() => setFlat(true)} />
      )}
      <div id="now" />
    </>
  )
}

function Flight({ timeline, now, ended, onFail }: { timeline: Timeline; now: number; ended: boolean; onFail: () => void }) {
  const section = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const view = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const clock = useRef<HTMLDivElement>(null)
  const date = useRef<HTMLParagraphElement>(null)
  const fail = useRef(onFail)
  fail.current = onFail

  const texts = useMemo(() => {
    const [launch] = timeline.segments
    const today = timeline.segments.at(-1)!
    const list: { key: string; from: number; to: number; body: ReactNode }[] = [
      {
        key: 'launch',
        from: 0,
        to: launch.length * 0.55,
        body: (
          <>
            <h2>How they got there</h2>
            <p>
              Voyager 2 left Earth on August 20, 1977, and Voyager 1 on September 5. Scroll to move time forward to{' '}
              {ended ? formatDay(dataEnds) : 'today'}. At each
              planet the camera stands still, and the photo and the path are to scale. The spacecraft are drawn far larger than they are.
            </p>
            <p>
              <a href="#now">Skip the journey</a>
            </p>
          </>
        ),
      },
      ...timeline.stops.map((stop, i) => {
        const segment = timeline.segments[1 + 2 * i]
        return { key: stop.photo.id, from: segment.start, to: segment.start + segment.length, body: <FlybyText stop={stop} /> }
      }),
      { key: 'outside', from: today.start + today.length * 0.36, to: today.start + today.length * 0.66, body: <OutsideText /> },
      {
        key: 'today',
        from: today.start + today.length * 0.84,
        to: timeline.length,
        body: (
          <>
            <h3>{ended ? 'The last known positions' : 'Today'}</h3>
            <p>Saturn sent Voyager 1 up, out of the plane of the planets. Neptune sent Voyager 2 down.</p>
            {ended && <p>The saved positions end on {formatDay(dataEnds)}. Both have flown on since then.</p>}
          </>
        ),
      },
    ]
    return list
  }, [timeline, ended])

  useEffect(() => {
    const host = stage.current!
    const box = view.current!
    const labels = [...box.querySelectorAll<HTMLElement>('[data-label]')].map((element) => ({ id: element.dataset.label!, element, width: 0, height: 0 }))
    const articles = [...section.current!.querySelectorAll<HTMLElement>('article')]
    const distances = [...host.querySelectorAll<HTMLElement>('[data-distance]')]
    const places = new Map<string, number>()
    const stacked = matchMedia(STACKED)
    let scene: ReturnType<typeof import('./scene').createScene> | undefined
    let gone = false
    let request = 0
    let position: number | null = null
    let last = 0
    let size = { width: 0, height: 0 }
    let patience = 0
    const wake = () => {
      request ||= requestAnimationFrame(draw)
    }

    /** The picture gets the room that the clock and the longest text leave free, so no path runs behind them. */
    function layout() {
      const { clientWidth: width, clientHeight: height } = host
      const top = stacked.matches ? clock.current!.offsetTop + clock.current!.offsetHeight + 8 : 0
      const bottom = stacked.matches ? height - Math.max(...articles.map((article) => article.offsetHeight)) - 32 : height
      const left = stacked.matches ? 0 : clock.current!.offsetLeft + clock.current!.offsetWidth + 20
      size = { width: width - left, height: bottom - top }
      if (Math.min(size.width, size.height) < SMALLEST) return fail.current()
      Object.assign(box.style, { left: `${left}px`, top: `${top}px`, width: `${size.width}px`, height: `${size.height}px` })
      for (const label of labels) {
        label.width = label.element.offsetWidth
        label.height = label.element.offsetHeight
      }
      places.clear()
      scene?.resize(size.width, size.height)
      wake()
    }

    function draw(time: number) {
      request = 0
      const unit = host.clientHeight / 100
      const target = Math.min(timeline.length, Math.max(0, -section.current!.getBoundingClientRect().top / unit))
      const gap = target - (position ?? target)
      // Short scrolls glide, long jumps don't run through the years in between.
      const settled = Math.abs(gap) < 0.02 || Math.abs(gap) > 200
      position = settled ? target : target - gap * Math.exp(-Math.min(time - last, 50) / 90)
      last = time

      const { ms, overview } = timeline.momentAt(position)
      const moment = new Date(ms)
      date.current!.textContent = overview < 0.15 ? `${formatDay(moment)}, ${formatClock(moment)}` : formatDay(moment)
      probes.forEach((probe, i) => (distances[i].textContent = formatAu(sunKmAt(probe, ms))))
      const at = position
      articles.forEach((article, i) => article.classList.toggle('shown', at >= texts[i].from - MARGIN && at <= texts[i].to + MARGIN))

      if (scene) {
        const shown = scene.render(position)
        const spots: Spot[] = []
        for (const { id, x, y, visible, reach = 0 } of shown.labels) {
          if (!visible || x < 0 || y < 0 || x > size.width || y > size.height) continue
          const { width, height } = labels.find((label) => label.id === id)!
          spots.push({ key: id, x, y, width, height, gap: 10 + reach, needed: id.startsWith('voyager') })
        }
        const frame = { left: 6, top: 6, right: size.width - 6, bottom: size.height - 6 }
        const rooms = placeLabels(spots, frame, shown.lines, shown.discs, places)
        for (const { id, element } of labels) {
          const room = rooms.get(id)
          const part = shown.labels.find((label) => label.id === id)?.shown ?? 1
          element.classList.toggle('shown', room !== undefined)
          // Near a planet the place in the journey fades the name, not the time. It still moves along meanwhile.
          element.style.opacity = room && part < 1 ? String(part) : ''
          element.style.transition = part < 1 ? 'none' : ''
          if (room) element.style.transform = `translate(${room.left.toFixed(1)}px, ${room.top.toFixed(1)}px)`
        }
      }
      if (!settled) wake()
    }

    const onLost = () => {
      patience = window.setTimeout(() => fail.current(), 3000)
    }
    const onRestored = () => {
      clearTimeout(patience)
      wake()
    }
    const surface = canvas.current!
    surface.addEventListener('webglcontextlost', onLost)
    surface.addEventListener('webglcontextrestored', onRestored)

    import('./scene')
      .then(({ createScene }) => {
        if (gone) return
        scene = createScene(surface, timeline, now, wake)
        layout()
      })
      .catch((error: unknown) => {
        console.error(error)
        if (!gone) fail.current()
      })

    const resize = new ResizeObserver(layout)
    for (const element of [host, clock.current!, ...articles]) resize.observe(element)
    addEventListener('scroll', wake, { passive: true })
    return () => {
      gone = true
      clearTimeout(patience)
      cancelAnimationFrame(request)
      removeEventListener('scroll', wake)
      surface.removeEventListener('webglcontextlost', onLost)
      surface.removeEventListener('webglcontextrestored', onRestored)
      resize.disconnect()
      scene?.dispose()
    }
  }, [timeline, texts, now])

  return (
    <section className="journey" ref={section} style={{ height: `${timeline.length + 100}svh` }} aria-label={`The journey, 1977 to ${ended ? formatDay(dataEnds) : 'today'}`}>
      <div className="stage" ref={stage}>
        <div className="view" ref={view} aria-hidden="true">
          {/* A canvas keeps the settings it was first used with, so another scene gets a new one. */}
          <canvas key={String(timeline.close)} ref={canvas} />
          {LABELS.map(({ id, name, className }) => (
            <span key={id} data-label={id} className={className}>
              {name}
            </span>
          ))}
        </div>
        <div className="clock" ref={clock}>
          <p className="date" ref={date} />
          <dl>
            {probes.map((probe) => (
              <div key={probe.id} className={probe.id}>
                <dt>{probe.name}</dt>
                <dd data-distance />
              </div>
            ))}
          </dl>
          <p className="unit-note">from the Sun</p>
        </div>
      </div>
      {texts.map(({ key, from, to, body }) => (
        <div key={key} className="leg" style={legStyle(from, to, timeline.length)}>
          <div className="slot">
            <article>{body}</article>
          </div>
        </div>
      ))}
    </section>
  )
}
