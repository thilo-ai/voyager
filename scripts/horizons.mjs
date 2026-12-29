// Shared by the download scripts. Horizons asks for one request at a time, so always await each call.
const API = 'https://ssd.jpl.nasa.gov/api/horizons.api'

/** Every request made in this run, saved next to the data. */
export const requests = []

export async function horizons(purpose, params) {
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

export const vectors = (purpose, command, center, table, start, stop, step, units = 'KM-S') =>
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

export const round = (text, digits) => {
  const value = Number(text)
  if (!Number.isFinite(value)) throw new Error(`Not a number: ${text}`)
  return Number(value.toFixed(digits))
}

/** One row per line keeps later updates readable in a diff. */
export const toJson = (data) =>
  JSON.stringify(data, null, 2).replace(/\[\s+(-?[\d.][^\][]*?)\s+\]/g, (_, body) => `[${body.replace(/\s+/g, ' ')}]`) + '\n'
