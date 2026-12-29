import { kmPerAu } from './ephemeris'

const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const oneDecimal = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const twoDecimals = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const month = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const day = new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const clock = new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' })
const localMoment = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  hour: 'numeric',
  minute: '2-digit',
})

const exactMoment = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
  timeZoneName: 'short',
})
const exactClock = new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone: 'UTC' })

export const formatWhole = (value: number) => whole.format(value)
export const formatOne = (value: number) => oneDecimal.format(value)
export const formatTwo = (value: number) => twoDecimals.format(value)
/** Distances from the Sun, the same everywhere on the page. */
export const formatAu = (km: number) => `${oneDecimal.format(km / kmPerAu)} au`
export const formatMonth = (date: Date) => month.format(date)
export const formatDay = (date: Date) => day.format(date)
export const formatClock = (date: Date) => `${clock.format(date)} UT`
export const formatLocal = (ms: number) => localMoment.format(ms)
/** To the second, in the visitor's time zone. */
export const formatExactLocal = (ms: number) => exactMoment.format(ms)
export const formatExactUt = (ms: number) => `${day.format(ms)}, ${exactClock.format(ms)} UT`

export function formatDuration(totalSeconds: number) {
  const seconds = Math.floor(totalSeconds)
  const two = (value: number) => String(value).padStart(2, '0')
  return `${Math.floor(seconds / 3600)} h ${two(Math.floor(seconds / 60) % 60)} min ${two(seconds % 60)} s`
}
