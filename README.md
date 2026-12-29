# voyager

A one-page site that shows where Voyager 1 and Voyager 2 are right now, with live counters. React, TypeScript and Vite, frontend only.

```bash
npm install
npm run dev      # local dev server
npm run build    # type-check and build to dist/
npm run data     # download the positions from NASA/JPL Horizons again
```

## Data

The positions come from [NASA/JPL Horizons](https://ssd.jpl.nasa.gov/horizons/). They are saved in `src/data/horizons.json` with the date they were retrieved and the exact request behind each table. The file covers November 2026 to the end of 2029. To extend it, change the dates in `scripts/fetch-horizons.mjs` and run `npm run data`.

## Deploy

Every push to `main` builds the site and copies it to https://voyager.demo.thilo-ai.com. The workflow needs three repository secrets: `DEPLOY_JUMP_KEY`, `DEPLOY_KEY` and `DEPLOY_KNOWN_HOSTS`. `DEPLOY_KEY` must be a key limited to this site's folder, because the deploy deletes everything there that is not in the build.

## License

MIT, see [LICENSE](LICENSE). The Golden Record photo is by NASA/JPL and is not covered by it.
