// Downloads the paths for the 3D journey from NASA/JPL Horizons into src/data/journey.json.
// Run with: npm run data
import { writeFile } from 'node:fs/promises'
import { requests, round, toJson, vectors } from './horizons.mjs'

const OUT = new URL('../src/data/journey.json', import.meta.url)
/** The last day of the daily table in fetch-horizons.mjs. */
const DAILY_STOP = '2030-01-01'
/** One step further, because a track stops at its last whole step and the page needs every day of the daily table. */
const END = new Date(Date.parse(DAILY_STOP) + 60 * 86_400_000).toISOString().slice(0, 10)
const SECONDS = { m: 60, h: 3600, d: 86400 }

/** Position (km) and velocity (km/s) from the Sun's centre, ecliptic J2000, at even steps. */
async function track(purpose, command, start, stop, step) {
  // Columns: JD, date, X, Y, Z, VX, VY, VZ
  const { rows } = await vectors(purpose, command, '500@10', '2', start, stop, step)
  console.log(`${purpose}: ${rows.length} rows`)
  return {
    start: `${start.replace(' ', 'T')}${start.includes(' ') ? '' : 'T00:00'}Z`,
    stepSeconds: parseInt(step) * SECONDS[step.at(-1)],
    rows: rows.map((row) => [...row.slice(2, 5).map((v) => round(v, 0)), ...row.slice(5, 8).map((v) => round(v, 5))]),
  }
}

const minute = (ms) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ')
const HOUR = 3_600_000

// From coarse to fine: the page uses the last track that covers a moment.
const probes = {
  voyager1: [
    await track('Voyager 1, 1977 to 1990', '-31', '1977-09-06', '1990-01-14', '10d'),
    await track('Voyager 1, since 1990', '-31', '1990-01-01', END, '60d'),
    await track('Voyager 1, first weeks', '-31', '1977-09-05 14:00', '1977-10-05 14:00', '12h'),
  ],
  voyager2: [
    await track('Voyager 2, 1977 to 1990', '-32', '1977-08-21', '1990-01-14', '10d'),
    await track('Voyager 2, since 1990', '-32', '1990-01-01', END, '60d'),
    await track('Voyager 2, first weeks', '-32', '1977-08-20 16:00', '1977-10-05 16:00', '12h'),
  ],
}

// At least one full orbit each, and up to 2030 for the planets that go round faster.
const planets = {}
for (const [name, command, stop, step] of [
  ['Mercury', '199', '1977-11-20', '3d'],
  ['Venus', '299', '1978-04-15', '8d'],
  ['Earth', '399', '1978-09-10', '10d'],
  ['Mars', '499', '1979-08-01', '20d'],
  ['Jupiter', '5', '2030-02-01', '60d'],
  ['Saturn', '6', '2030-04-01', '120d'],
  ['Uranus', '7', '2062-06-01', '300d'],
  ['Neptune', '8', '2143-06-01', '600d'],
]) {
  planets[name] = [await track(`${name}, orbit`, command, '1977-08-20', stop, step)]
}

const flybys = []
for (const [probe, planet, command, about] of [
  ['voyager1', 'Jupiter', '599', '1979-03-05T12:00Z'],
  ['voyager2', 'Jupiter', '599', '1979-07-09T22:00Z'],
  ['voyager1', 'Saturn', '699', '1980-11-12T23:00Z'],
  ['voyager2', 'Saturn', '699', '1981-08-26T03:00Z'],
  ['voyager2', 'Uranus', '799', '1986-01-24T18:00Z'],
  ['voyager2', 'Neptune', '899', '1989-08-25T04:00Z'],
]) {
  const probeCommand = probe === 'voyager1' ? '-31' : '-32'
  const label = `${probe === 'voyager1' ? 'Voyager 1' : 'Voyager 2'} at ${planet}`
  const at = Date.parse(about)
  const day = (offset) => minute(at + offset * 24 * HOUR)
  probes[probe].push(await track(`${label}, 20 days each way`, probeCommand, day(-20), day(20), '4h'))
  probes[probe].push(await track(`${label}, closest day`, probeCommand, day(-0.5), day(0.5), '10m'))
  planets[planet].push(await track(`${label}, the planet`, command, day(-20), day(20), '12h'))

  // Closest approach, measured by Horizons from the planet's centre.
  const { rows } = await vectors(`${label}, closest approach`, probeCommand, `500@${command}`, '6', day(-0.25), day(0.25), '1m')
  const closest = rows.reduce((best, row) => (Number(row[3]) < Number(best[3]) ? row : best))
  const time = new Date(Math.round((Number(closest[0]) - 2440587.5) * 1440) * 60_000).toISOString()
  flybys.push({ probe, planet, time, distanceKm: round(closest[3], 0) })
  console.log(flybys.at(-1))
}

const json = toJson({
  source: {
    name: 'NASA/JPL Horizons',
    site: 'https://ssd.jpl.nasa.gov/horizons/',
    retrieved: new Date().toISOString().slice(0, 10),
    note: 'Geometric positions from the centre of the Sun, ecliptic J2000, times in UT. Rows: x, y, z in km and vx, vy, vz in km/s.',
    requests,
  },
  probes,
  planets,
  flybys,
})
await writeFile(OUT, json)
console.log(`${requests.length} requests, ${(json.length / 1024).toFixed(0)} kB`)
