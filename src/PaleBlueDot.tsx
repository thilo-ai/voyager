import photo from './pale-blue-dot.webp'

/** The end of the page: Earth from 6 billion km, and why the photo exists. */
export function PaleBlueDot() {
  return (
    <section className="dot">
      <div className="dot-window">
        <div className="dot-photo">
          <img
            src={photo}
            width="1800"
            height="1781"
            loading="lazy"
            alt="The Pale Blue Dot: Earth as a tiny bright speck in a faint band of sunlight, with nothing else around it"
          />
          <span aria-hidden="true">Earth</span>
        </div>
      </div>
      <div className="dot-story">
        <h2>One last look back</h2>
        <p>
          Carl Sagan led the small group that chose what the Golden Record would say about us. In 1981, when Voyager 1 had no more
          planets ahead, he had another idea: turn a camera around and photograph home.
        </p>
        <p>
          It would not show much. Earth would be smaller than a single pixel, and close enough to the Sun for the glare to harm the
          camera. It took nine years. On February 14, 1990, about 6 billion km away, Voyager 1 looked back and took 60 pictures. The
          cameras were switched off 34 minutes after the ones of Earth, and it has not taken a photo since.
        </p>
        <p>
          The bright band is only sunlight scattered inside the camera, and by chance it crosses the one place where all of us live.
          For Sagan, that speck was a reason to be kinder to each other and to look after our home. He named a book after it in
          1994, and died two years later. Voyager 1 is still flying.
        </p>
        <p className="credit">
          Pale Blue Dot, processed again in 2020. NASA/JPL-Caltech,{' '}
          <a href="https://science.nasa.gov/photojournal/pale-blue-dot-revisited/">PIA23645</a>.
        </p>
      </div>
    </section>
  )
}
