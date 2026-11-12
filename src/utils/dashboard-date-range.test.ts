import { describe, expect, it } from 'vitest'
import {
  parseDateSelection,
  resolveDateRange,
  validCalendarDate,
  validateDatePair,
} from './dashboard-date-range'

const first = '2025-01-01T00:00:00.000Z'
const last = '2026-10-19T23:59:59.999Z'

describe('dashboard date ranges', () => {
  it('validates real calendar dates including leap years', () => {
    expect(validCalendarDate('2024-02-29')).toBe(true)
    for (const value of [
      '2026-02-29',
      '2026-04-31',
      '2026-13-01',
      '10/01/2026',
      '2026-1-01',
      '',
    ])
      expect(validCalendarDate(value)).toBe(false)
    expect(() => validateDatePair('2026-10-02', '2026-10-01')).toThrow(
      'start date'
    )
    expect(validateDatePair('2026-10-01', '2026-10-01')).toBe(1)
  })

  it('anchors presets to the latest dataset date and includes all calendar days', () => {
    expect(resolveDateRange({ days: 7 }, first, last, 'UTC')).toMatchObject({
      startDate: '2026-10-13',
      endDate: '2026-10-19',
      days: 7,
      startISO: '2026-10-13T00:00:00.000Z',
      endISO: last,
    })
    expect(resolveDateRange({ days: 30 }, first, last, 'UTC').startDate).toBe(
      '2026-09-20'
    )
  })

  it('clips presets and all dates to the actual available history', () => {
    const start = '2026-10-18T12:34:56.789Z'
    const range = resolveDateRange({ days: 30 }, start, last, 'UTC')
    expect(range).toMatchObject({
      startDate: '2026-10-18',
      endDate: '2026-10-19',
      startISO: start,
      endISO: last,
      days: 2,
    })
    expect(resolveDateRange({ all: true }, start, last, 'UTC')).toEqual(range)
    expect(() =>
      resolveDateRange(
        { startDate: '2026-10-17', endDate: '2026-10-19' },
        start,
        last,
        'UTC'
      )
    ).toThrow('between')
  })

  it.each([
    ['2026-03-08', '2026-03-08T05:00:00.000Z', '2026-03-09T03:59:59.999Z', 23],
    ['2026-11-01', '2026-11-01T04:00:00.000Z', '2026-11-02T04:59:59.999Z', 25],
  ])(
    'uses inclusive local calendar boundaries across DST on %s',
    (date, startISO, endISO, hours) => {
      const range = resolveDateRange(
        { startDate: date, endDate: date },
        first,
        '2026-12-31T23:59:59.999Z',
        'America/New_York'
      )
      expect(range).toMatchObject({
        startDate: date,
        endDate: date,
        startISO,
        endISO,
        days: 1,
      })
      expect(Date.parse(range.endISO) - Date.parse(range.startISO) + 1).toBe(
        hours * 3_600_000
      )
    }
  )

  it('handles timezones on either side of UTC and year boundaries', () => {
    expect(
      resolveDateRange(
        { startDate: '2026-01-01', endDate: '2026-01-01' },
        first,
        last,
        'Asia/Tokyo'
      )
    ).toMatchObject({
      startISO: '2025-12-31T15:00:00.000Z',
      endISO: '2026-01-01T14:59:59.999Z',
    })
  })

  it('parses defaults, presets, all dates, and custom pairs without ambiguity', () => {
    expect(parseDateSelection(new URLSearchParams())).toEqual({ days: 30 })
    expect(parseDateSelection(new URLSearchParams('days=7'))).toEqual({
      days: 7,
    })
    expect(parseDateSelection(new URLSearchParams('range=all'))).toEqual({
      all: true,
    })
    expect(
      parseDateSelection(
        new URLSearchParams('startDate=2026-10-01&endDate=2026-10-10')
      )
    ).toEqual({ startDate: '2026-10-01', endDate: '2026-10-10' })
    expect(() =>
      parseDateSelection(new URLSearchParams('range=all&days=7'))
    ).toThrow()
    expect(() =>
      parseDateSelection(new URLSearchParams('startDate=2026-10-01'))
    ).toThrow()
  })
})
