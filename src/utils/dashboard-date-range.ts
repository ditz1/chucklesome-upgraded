import type { OverviewDays } from '@/types/overview'

export type DashboardDateSelection =
  | { days: OverviewDays }
  | { startDate: string; endDate: string }
  | { all: true }
export type DashboardDateRange = {
  startDate: string
  endDate: string
  startISO: string
  endISO: string
  timeZone: string
  days: number
  availableFrom: string
  availableTo: string
}
export class DashboardDateRangeError extends Error {}
export const MAX_DASHBOARD_RANGE_DAYS = 2000
const DAY = 86_400_000

export function validCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const stamp = Date.parse(`${value}T00:00:00Z`)
  return (
    Number.isFinite(stamp) &&
    new Date(stamp).toISOString().slice(0, 10) === value
  )
}
export function addCalendarDays(value: string, days: number): string {
  return new Date(Date.parse(`${value}T00:00:00Z`) + days * DAY)
    .toISOString()
    .slice(0, 10)
}
export function calendarDate(stamp: string | number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(stamp))
  const get = (kind: string) => parts.find((part) => part.type === kind)?.value
  return `${get('year')}-${get('month')}-${get('day')}`
}
export function validateDatePair(startDate: string, endDate: string) {
  if (!validCalendarDate(startDate) || !validCalendarDate(endDate))
    throw new DashboardDateRangeError('Enter valid start and end dates.')
  if (startDate > endDate)
    throw new DashboardDateRangeError(
      'The start date must be on or before the end date.'
    )
  const days =
    (Date.parse(`${endDate}T00:00:00Z`) -
      Date.parse(`${startDate}T00:00:00Z`)) /
      DAY +
    1
  if (days > MAX_DASHBOARD_RANGE_DAYS)
    throw new DashboardDateRangeError(
      `Choose a range of ${MAX_DASHBOARD_RANGE_DAYS.toLocaleString()} days or fewer.`
    )
  return days
}

// Find the start of a calendar date in the chosen zone. Date comparisons remain
// monotonic across DST, including places where the midnight hour is skipped.
export function startOfDate(date: string, timeZone: string): number {
  const target = Date.parse(`${date}T00:00:00Z`)
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  let low = target - 36 * 3_600_000
  let high = target + 36 * 3_600_000
  while (low < high) {
    const middle = Math.floor((low + high) / 2)
    if (formatter.format(new Date(middle)) < date) low = middle + 1
    else high = middle
  }
  if (formatter.format(new Date(low)) !== date)
    throw new DashboardDateRangeError(
      'That date does not exist in the selected timezone.'
    )
  return low
}

export function resolveDateRange(
  selection: DashboardDateSelection | OverviewDays,
  first: string,
  last: string,
  timeZone: string
): DashboardDateRange {
  const chosen = typeof selection === 'number' ? { days: selection } : selection
  const availableFrom = calendarDate(first, timeZone)
  const availableTo = calendarDate(last, timeZone)
  let startDate: string
  let endDate: string
  if ('startDate' in chosen) {
    startDate = chosen.startDate
    endDate = chosen.endDate
  } else {
    endDate = availableTo
    startDate =
      'all' in chosen
        ? availableFrom
        : addCalendarDays(endDate, 1 - chosen.days)
    if (startDate < availableFrom) startDate = availableFrom
  }
  const days = validateDatePair(startDate, endDate)
  if (startDate < availableFrom || endDate > availableTo)
    throw new DashboardDateRangeError(
      `Choose dates between ${availableFrom} and ${availableTo}.`
    )
  return {
    startDate,
    endDate,
    days,
    timeZone,
    availableFrom,
    availableTo,
    startISO: new Date(
      Math.max(startOfDate(startDate, timeZone), Date.parse(first))
    ).toISOString(),
    endISO: new Date(
      Math.min(
        startOfDate(addCalendarDays(endDate, 1), timeZone) - 1,
        Date.parse(last)
      )
    ).toISOString(),
  }
}

export function parseDateSelection(
  params: URLSearchParams
): DashboardDateSelection {
  const startDate = params.get('startDate')
  const endDate = params.get('endDate')
  const days = params.get('days')
  const range = params.get('range')
  if (startDate !== null || endDate !== null) {
    if (!startDate || !endDate || days !== null || range !== null)
      throw new DashboardDateRangeError(
        'Supply both start and end dates without a preset.'
      )
    validateDatePair(startDate, endDate)
    return { startDate, endDate }
  }
  if (range !== null) {
    if (range !== 'all' || days !== null)
      throw new DashboardDateRangeError('Choose a valid date range.')
    return { all: true }
  }
  if (days !== null && days !== '7' && days !== '30')
    throw new DashboardDateRangeError(
      'Choose a 7-day or 30-day preset, or supply a date range.'
    )
  return { days: days === '7' ? 7 : 30 }
}
