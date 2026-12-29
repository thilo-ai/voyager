import { Suspense, lazy } from 'react'
import { Cover } from './Cover'

const Contents = lazy(() => import('./Contents'))
const NASA = 'https://science.nasa.gov/mission/voyager'

export function Record() {
  return (
    <>
      <main className="record-page">
        <Cover />
        <section className="contents">
          <h2>Everything on the record</h2>
          <p className="lead">
            Pictures, greetings, sounds and music, chosen in 1977 by a small group around the astronomer Carl Sagan. The music and
            most of the pictures are under copyright, so here you can read about them, but not hear or see them.
          </p>
          <Suspense fallback={<p className="contents-note">Loading the list…</p>}>
            <Contents />
          </Suspense>
        </section>
      </main>
      <footer>
        <h2>Where this comes from</h2>
        <p>
          The meaning of the drawings is from NASA’s page about <a href={`${NASA}/golden-record-cover/`}>the cover</a>. The list
          follows NASA’s pages about <a href={`${NASA}/golden-record-contents/greetings/`}>the greetings</a>,{' '}
          <a href={`${NASA}/golden-record-contents/sounds/`}>the sounds and the music</a> and{' '}
          <a href={`${NASA}/golden-record-contents/images/`}>the pictures</a>. The order, the greetings in their own languages and
          some of the names are from{' '}
          <a href="https://en.wikipedia.org/wiki/Contents_of_the_Voyager_Golden_Record">Wikipedia</a> (
          <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>).
        </p>
        <p>NASA counts 115 pictures. The list has 116, because it includes the circle that is drawn on the cover.</p>
        <p>Photo of the cover: NASA/JPL.</p>
      </footer>
    </>
  )
}
