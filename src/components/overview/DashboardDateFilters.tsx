'use client'

import { useEffect, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type {
  DashboardDateRange,
  DashboardDateSelection,
} from '@/utils/dashboard-date-range'
import { validateDatePair } from '@/utils/dashboard-date-range'

export function formatCalendarDate(value: string) {
  return new Date(`${value}T12:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export default function DashboardDateFilters({
  range,
  selection,
  onChange,
}: {
  range?: DashboardDateRange
  selection: DashboardDateSelection
  onChange: (selection: DashboardDateSelection) => void
}) {
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (range) {
      setStartDate(range.startDate)
      setEndDate(range.endDate)
      setError(null)
    }
  }, [range?.startDate, range?.endDate])

  return (
    <section
      aria-label="Dashboard date filters"
      className="rounded-lg border bg-card p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <CalendarDays
            aria-hidden="true"
            className="h-4 w-4 text-muted-foreground"
          />
          Date range
        </div>
        <div
          className="inline-flex flex-wrap gap-1 rounded-lg border bg-muted/40 p-1"
          role="group"
          aria-label="Date range presets"
        >
          {([7, 30] as const).map((days) => (
            <Button
              key={days}
              type="button"
              size="sm"
              className="h-8 px-3 text-xs"
              variant={
                'days' in selection && selection.days === days
                  ? 'default'
                  : 'ghost'
              }
              aria-pressed={'days' in selection && selection.days === days}
              onClick={() => onChange({ days })}
            >
              Last {days} days
            </Button>
          ))}
          <Button
            type="button"
            size="sm"
            className="h-8 px-3 text-xs"
            variant={'all' in selection ? 'default' : 'ghost'}
            aria-pressed={'all' in selection}
            onClick={() => onChange({ all: true })}
          >
            All dates
          </Button>
        </div>
      </div>
      <details
        className="mt-3 border-t pt-3"
        open={'startDate' in selection || undefined}
      >
        <summary className="w-fit cursor-pointer rounded-sm text-sm font-medium text-primary focus-visible:outline-ring">
          Custom dates
        </summary>
        <form
          className="mt-4 grid gap-3 sm:flex sm:flex-wrap sm:items-end"
          onSubmit={(event) => {
            event.preventDefault()
            try {
              validateDatePair(startDate, endDate)
              if (
                range &&
                (startDate < range.availableFrom || endDate > range.availableTo)
              )
                throw new Error(
                  `Choose dates between ${formatCalendarDate(range.availableFrom)} and ${formatCalendarDate(range.availableTo)}.`
                )
              setError(null)
              onChange({ startDate, endDate })
            } catch (cause) {
              setError(
                cause instanceof Error
                  ? cause.message
                  : 'Choose a valid date range.'
              )
            }
          }}
        >
          <div className="min-w-0 flex-1 basis-40 sm:max-w-52">
            <label
              htmlFor="dashboard-start-date"
              className="mb-1.5 block text-xs font-medium"
            >
              From
            </label>
            <input
              id="dashboard-start-date"
              type="date"
              required
              value={startDate}
              min={range?.availableFrom}
              max={range?.availableTo}
              onChange={(event) => {
                setStartDate(event.target.value)
                setError(null)
              }}
              aria-describedby={
                error ? 'dashboard-date-error' : 'dashboard-date-help'
              }
              aria-invalid={!!error}
              className="h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring [color-scheme:light] dark:[color-scheme:dark]"
            />
          </div>
          <div className="min-w-0 flex-1 basis-40 sm:max-w-52">
            <label
              htmlFor="dashboard-end-date"
              className="mb-1.5 block text-xs font-medium"
            >
              To
            </label>
            <input
              id="dashboard-end-date"
              type="date"
              required
              value={endDate}
              min={range?.availableFrom}
              max={range?.availableTo}
              onChange={(event) => {
                setEndDate(event.target.value)
                setError(null)
              }}
              aria-describedby={
                error ? 'dashboard-date-error' : 'dashboard-date-help'
              }
              aria-invalid={!!error}
              className="h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring [color-scheme:light] dark:[color-scheme:dark]"
            />
          </div>
          <Button
            type="submit"
            disabled={!startDate || !endDate}
            className="h-10"
          >
            Apply dates
          </Button>
        </form>
        {error && (
          <p
            id="dashboard-date-error"
            role="alert"
            className="mt-3 text-sm text-destructive"
          >
            {error}
          </p>
        )}
        <p
          id="dashboard-date-help"
          className="mt-3 text-xs leading-relaxed text-muted-foreground"
        >
          Dates include both endpoints in the selected timezone.
          {range && (
            <>
              {' '}
              Available: {formatCalendarDate(range.availableFrom)} –{' '}
              {formatCalendarDate(range.availableTo)}.
            </>
          )}
        </p>
      </details>
    </section>
  )
}
