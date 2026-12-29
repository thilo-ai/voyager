# voyager

A site that shows where Voyager 1 and Voyager 2 are right now, with live counters, a page (`/spacecraft/`) with a 3D model of the spacecraft to turn, zoom and read about, and a page (`/golden-record/`) about the Golden Record: its engraved cover explained, and everything on it to search. React, TypeScript and Vite, frontend only.

```bash
npm install
npm run dev      # local dev server
npm run build    # type-check and build to dist/
npm run data     # download the positions and the paths from NASA/JPL Horizons again
node scripts/fetch-model.mjs    # download the 3D model from NASA again
python3 scripts/cut-photos.py   # cut the sky out of the flyby photos again (needs Pillow and numpy)
```

## Data

The positions come from [NASA/JPL Horizons](https://ssd.jpl.nasa.gov/horizons/). They are saved in `src/data/horizons.json` with the date they were retrieved and the exact request behind each table. The file covers November 2026 to the end of 2029. After that the page shows the last known positions and says that the data has ended. To extend it, change the dates in `scripts/fetch-horizons.mjs` and `scripts/fetch-journey.mjs` and run `npm run data`. The scripts send one request at a time, as Horizons asks.

The 3D journey uses `src/data/journey.json`: both paths since launch, all eight planets, and finer steps around the six flybys. Before 1981 (Voyager 1) and before the end of August 1989 (Voyager 2), Horizons has a mission-design path that is only roughly accurate, not one fitted to tracking data.

`src/data/photos.json` lists the flyby photos with their source, credit and outline. `scripts/cut-photos.py` cuts along the outline of the planet and its rings, not by brightness, so the dark side stays. Voyager 2's photo of Jupiter shows only part of the planet: the script fills in the rest of the globe from the colors of the cloud bands in the photo, and the caption says so.

Phones get a lighter 3D scene: smaller photos, fewer points on the paths and a lower resolution. With reduced motion on, or without WebGL, the page shows a flat map and all six photos instead, and does not download the 3D library.

## The 3D model

`src/voyager-probe.glb` is [Voyager Probe (B)](https://science.nasa.gov/3d-resources/voyager-probe-b/) from NASA 3D Resources, credit NASA/Michael D. Carbajal. `scripts/fetch-model.mjs` drops the PNG copies of its pictures and keeps the WebP ones; nothing else is changed. The page about the spacecraft and the journey both use it. The names, texts and positions of the marked parts are in `src/spacecraft/parts.ts`.

In the journey the spacecraft are drawn far larger than they are, with the antenna towards Earth. How they are turned around that line is not from flight data.

## The Golden Record

`src/record/drawings.ts` has the outlines of the drawings on the cover, in pixels of the photo, and what they mean. `src/record/contents.json` lists everything on the record. The list and the translations of the greetings follow [NASA](https://science.nasa.gov/mission/voyager/golden-record-contents/). The order, the greetings in their own languages and some names are from [Wikipedia](https://en.wikipedia.org/wiki/Contents_of_the_Voyager_Golden_Record), CC BY-SA 4.0. There is no audio and there are no pictures from the record, because the music and most of the pictures are under copyright.

The search and the cards use [jsudc](https://jsudc.dev). It expects a server, and the site has none, so `src/record/library.ts` gives its client a `fetch` that answers from `contents.json`.

## The message and the Pale Blue Dot

`src/Message.tsx` lets a visitor write a message and follow a signal to Voyager 1. Nothing is transmitted: the text and the time it was sent are only in the browser's `localStorage`. The arrival time comes from the same Horizons data and counts in that the spacecraft flies on while the signal is under way.

`src/pale-blue-dot.webp` is the 2020 version of the photo, [PIA23645](https://science.nasa.gov/photojournal/pale-blue-dot-revisited/), credit NASA/JPL-Caltech, made smaller and otherwise unchanged. The facts in the story next to it are from NASA's pages about [the photo](https://science.nasa.gov/mission/voyager/voyager-1s-pale-blue-dot/).

## The slowest remote session

`src/RemoteSession.tsx` sends one command to two places at once: a server on the other side of the planet, which answers after 1.5 seconds, and Voyager 1. Both answers are simulated in the browser: nothing goes over the network and the command is not saved. Voyager 1's times come from the same Horizons data, for the way there and for the way back to where Earth is by then, and its line is to scale. The facts in the two stories are from NASA's pages of [April 22, 2024](https://www.jpl.nasa.gov/news/nasas-voyager-1-resumes-sending-engineering-updates-to-earth), [December 10, 2026](https://science.nasa.gov/blogs/voyager/2026/12/10/nasas-voyager-1-sending-data-to-earth-again/) and [December 22, 2026](https://science.nasa.gov/blogs/voyager/2026/12/22/nasas-voyager-1-returns-science-data-to-earth-again/).

## Deploy

Every push to `main` builds the site and copies it to https://voyager.demo.thilo-ai.com. The workflow needs three repository secrets: `DEPLOY_JUMP_KEY`, `DEPLOY_KEY` and `DEPLOY_KNOWN_HOSTS`. `DEPLOY_KEY` must be a key limited to this site's folder, because the deploy deletes everything there that is not in the build.

## Credits

Idea and direction: Igor Jeremić ([@ijdigital](https://github.com/ijdigital) on GitHub). Built with [Thilo-AI](https://thilo-ai.com).

- Photos: [NASA/JPL](https://www.jpl.nasa.gov/jpl-image-use-policy)
- 3D model of the spacecraft: [NASA/Michael D. Carbajal](https://science.nasa.gov/3d-resources/voyager-probe-b/)
- Positions and paths: [NASA/JPL Horizons](https://ssd.jpl.nasa.gov/horizons/)
- Parts of the record's contents: [Wikipedia](https://en.wikipedia.org/wiki/Contents_of_the_Voyager_Golden_Record), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- Search and cards: [jsudc](https://jsudc.dev)

## License

MIT, see [LICENSE](LICENSE). The Golden Record photo, the planet photos and the Pale Blue Dot are by NASA/JPL, the 3D model is by NASA/Michael D. Carbajal, and none of them are covered by it. Neither are the parts of `src/record/contents.json` from Wikipedia. The planet photos can be used under the [JPL image use policy](https://www.jpl.nasa.gov/jpl-image-use-policy).
