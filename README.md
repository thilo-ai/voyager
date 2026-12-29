# voyager

A site that shows where Voyager 1 and Voyager 2 are right now, with live counters, and a page (`/spacecraft/`) with a 3D model of the spacecraft to turn, zoom and read about. React, TypeScript and Vite, frontend only.

```bash
npm install
npm run dev      # local dev server
npm run build    # type-check and build to dist/
npm run data     # download the positions and the paths from NASA/JPL Horizons again
node scripts/fetch-model.mjs    # download the 3D model from NASA again
python3 scripts/cut-photos.py   # cut the sky out of the flyby photos again (needs Pillow and numpy)
```

## Data

The positions come from [NASA/JPL Horizons](https://ssd.jpl.nasa.gov/horizons/). They are saved in `src/data/horizons.json` with the date they were retrieved and the exact request behind each table. The file covers November 2026 to the end of 2029. To extend it, change the dates in `scripts/fetch-horizons.mjs` and `scripts/fetch-journey.mjs` and run `npm run data`. The scripts send one request at a time, as Horizons asks.

The 3D journey uses `src/data/journey.json`: both paths since launch, all eight planets, and finer steps around the six flybys. Before 1981 (Voyager 1) and before the end of August 1989 (Voyager 2), Horizons has a mission-design path that is only roughly accurate, not one fitted to tracking data.

`src/data/photos.json` lists the flyby photos with their source, credit and outline. `scripts/cut-photos.py` cuts along the outline of the planet and its rings, not by brightness, so the dark side stays. Voyager 2's photo of Jupiter shows only part of the planet: the script fills in the rest of the globe from the colors of the cloud bands in the photo, and the caption says so.

Phones get a lighter 3D scene: smaller photos, fewer points on the paths and a lower resolution. With reduced motion on, or without WebGL, the page shows a flat map and all six photos instead, and does not download the 3D library.

## The 3D model

`src/voyager-probe.glb` is [Voyager Probe (B)](https://science.nasa.gov/3d-resources/voyager-probe-b/) from NASA 3D Resources, credit NASA/Michael D. Carbajal. `scripts/fetch-model.mjs` drops the PNG copies of its pictures and keeps the WebP ones; nothing else is changed. The page about the spacecraft and the journey both use it. The names, texts and positions of the marked parts are in `src/spacecraft/parts.ts`.

In the journey the spacecraft are drawn far larger than they are, with the antenna towards Earth. How they are turned around that line is not from flight data.

## Deploy

Every push to `main` builds the site and copies it to https://voyager.demo.thilo-ai.com. The workflow needs three repository secrets: `DEPLOY_JUMP_KEY`, `DEPLOY_KEY` and `DEPLOY_KNOWN_HOSTS`. `DEPLOY_KEY` must be a key limited to this site's folder, because the deploy deletes everything there that is not in the build.

## License

MIT, see [LICENSE](LICENSE). The Golden Record photo and the planet photos are by NASA/JPL, the 3D model is by NASA/Michael D. Carbajal, and none of them are covered by it. The planet photos can be used under the [JPL image use policy](https://www.jpl.nasa.gov/jpl-image-use-policy).
