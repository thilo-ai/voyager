// Downloads the Voyager positions from NASA/JPL Horizons into src/data/horizons.json.
// Run with: npm run data
import { writeFile } from 'node:fs/promises'

const API = 'https://ssd.jpl.nasa.gov/api/horizons.api'
const DAILY_START = '2026-11-01'
const DAILY_STOP = '2030-01-01'
const OUT = new URL('../src/data/horizons.json', import.meta.url)

const requests = []

async function horizons(purpose, params) {
  const query = new URLSearchParams({ format: 'json', OBJ_DATA: 'YES', MAKE_EPHEM: 'YES', CSV_FORMAT: 'YES' })
  for (const [key, value] of Object.entries(params)) query.set(key, `'${value}'`)
  const url = `${API}?${query}`
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${purpose}: HTTP ${response.status}`)
  const { result, error } = await response.json()
  const table = result?.match(/\$\$SOE\n([\s\S]*?)\n\$\$EOE/)
  if (!table) throw new Error(`${purpose}: ${error ?? result}`)
  requests.push({ purpose, url })
  const rows = table[1].split('\n').map((line) => line.split(',').map((cell) => cell.trim()))
  return {
    rows,
    solution: result.match(/Target body name:.*\{source: (.+?)\}/)?.[1],
    launchYear: Number(result.match(/(\d{4})-\w{3}-\d{2}\s+Launch/)?.[1]),
    trackedUntil: Number(result.match(/tracking data spanning \d{4}-(\d{4})/)?.[1]),
  }
}

const vectors = (purpose, command, center, table, start, stop, step, units = 'KM-S') =>
  horizons(purpose, {
    COMMAND: command,
    EPHEM_TYPE: 'VECTORS',
    CENTER: center,
    VEC_TABLE: table,
    REF_PLANE: 'ECLIPTIC',
    TIME_TYPE: 'UT',
    START_TIME: start,
    STOP_TIME: stop,
    STEP_SIZE: step,
    OUT_UNITS: units,
  })

const round = (text, digits) => {
  const value = Number(text)
  if (!Number.isFinite(value)) throw new Error(`Not a number: ${text}`)
  return Number(value.toFixed(digits))
}
const xyz = (row) => [round(row[2], 3), round(row[3], 3), round(row[4], 3)]

async function probe(name, command, pathStart) {
  // Columns: JD, date, light-time, range, range-rate
  const earth = await vectors(`${name}, daily distance from Earth`, command, '500@399', '6', DAILY_START, DAILY_STOP, '1d')
  // Columns: JD, date, X, Y, Z, VX, VY, VZ, light-time, range, range-rate
  const sun = await vectors(`${name}, daily distance and speed from the Sun`, command, '500@10', '3', DAILY_START, DAILY_STOP, '1d')
  const path = await vectors(`${name}, path since launch`, command, '500@10', '1', pathStart, DAILY_STOP, '30d', 'AU-D')
  const sky = await horizons(`${name}, constellation seen from Earth`, {
    COMMAND: command,
    EPHEM_TYPE: 'OBSERVER',
    CENTER: '500@399',
    START_TIME: DAILY_START,
    STOP_TIME: DAILY_STOP,
    STEP_SIZE: '30d',
    QUANTITIES: '29',
  })
  const constellations = [...new Set(sky.rows.map((row) => row[3]))]
  if (constellations.length !== 1) throw new Error(`${name} changes constellation: ${constellations}`)
  if (earth.rows.length !== sun.rows.length) throw new Error(`${name}: row counts differ`)

  if (!earth.launchYear || !earth.trackedUntil) throw new Error(`${name}: launch or tracking year not found`)

  return {
    name,
    solution: earth.solution,
    launchYear: earth.launchYear,
    trackedUntil: earth.trackedUntil,
    constellation: constellations[0],
    daily: earth.rows.map((row, i) => {
      if (row[0] !== sun.rows[i][0]) throw new Error(`${name}: dates differ at row ${i}`)
      const s = sun.rows[i]
      return [
        round(row[3], 1),
        round(row[4], 6),
        round(s[9], 1),
        round(s[10], 6),
        round(Math.hypot(Number(s[5]), Number(s[6]), Number(s[7])), 5),
      ]
    }),
    path: { start: pathStart, stepDays: 30, points: path.rows.map(xyz) },
  }
}

const voyager1 = await probe('Voyager 1', '-31', '1977-09-06')
const voyager2 = await probe('Voyager 2', '-32', '1977-08-21')

const orbits = []
for (const [name, command, stop, step] of [
  ['Jupiter', '5', '1989-07-01', '60d'],
  ['Saturn', '6', '2007-03-01', '150d'],
  ['Uranus', '7', '2061-03-01', '420d'],
  ['Neptune', '8', '2142-01-01', '830d'],
]) {
  const { rows } = await vectors(`${name}, one orbit`, command, '500@10', '1', '1977-08-21', stop, step, 'AU-D')
  orbits.push({ name, points: rows.map(xyz) })
}

const data = {
  source: {
    name: 'NASA/JPL Horizons',
    site: 'https://ssd.jpl.nasa.gov/horizons/',
    retrieved: new Date().toISOString().slice(0, 10),
    note: 'Geometric positions, times in UT. Distances to body centres.',
    requests,
  },
  // Exact by definition (SI and IAU 2012), the same values Horizons uses.
  constants: { lightKmPerSecond: 299792.458, kmPerAu: 149597870.7 },
  daily: {
    start: DAILY_START,
    stop: DAILY_STOP,
    columns: ['earthKm', 'earthKmPerSecond', 'sunKm', 'sunKmPerSecond', 'speedKmPerSecond'],
  },
  probes: { voyager1, voyager2 },
  orbits,
}

// One row per line keeps later updates readable in a diff.
const json = JSON.stringify(data, null, 2).replace(/\[\s+(-?[\d.][^\][]*?)\s+\]/g, (_, body) => `[${body.replace(/\s+/g, ' ')}]`)
await writeFile(OUT, json + '\n')
console.log(`${voyager1.daily.length} days, ${requests.length} requests, ${(json.length / 1024).toFixed(0)} kB`)
