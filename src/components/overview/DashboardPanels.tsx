'use client'

import Link from 'next/link'
import ProviderShareChart from '@/components/chart/ProviderShareChart'

import { useState } from 'react'
import type { ReactNode } from 'react'
import Image from 'next/image'
import { ImageIcon, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatCalendarDate } from './DashboardDateFilters'
import {
  DEFAULT_DASHBOARD_SELECTION,
  useDashboardSelection,
} from './DashboardSelectionContext'
import type { DashboardDateRange } from '@/utils/dashboard-date-range'
import type { PublicOverviewSource } from '@/types/public-overview'
import type {
  SectionBreakdown,
  SectionTable,
  SectionValueFormat,
} from '@/types/console-dashboard'

export function PanelBody({
  loading,
  error,
  empty,
  emptyText,
  children,
}: {
  loading: boolean
  error?: string | null
  empty: boolean
  emptyText: string
  children: ReactNode
}) {
  if (loading)
    return (
      <div
        className="space-y-5 py-2"
        role="status"
        aria-label="Loading dashboard panel"
      >
        {[0, 1, 2].map((i) => (
          <div className="flex items-center gap-3" key={i}>
            <Skeleton className="h-10 w-10 shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    )
  if (error)
    return (
      <p
        role="alert"
        className="py-10 text-center text-sm text-muted-foreground"
      >
        {error}
      </p>
    )
  if (empty)
    return (
      <div className="flex min-h-44 items-center justify-center px-4 text-center text-sm text-muted-foreground">
        {emptyText}
      </div>
    )
  return children
}

export function CaptionImage({
  url,
  large = false,
  alt = '',
}: {
  url: string | null
  large?: boolean
  alt?: string
}) {
  const [failed, setFailed] = useState(false)
  return (
    <div
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted ${large ? 'h-72 w-full' : 'h-14 w-14'}`}
    >
      {url && /^https?:\/\//.test(url) && !failed ? (
        <Image
          src={url}
          alt={alt}
          fill
          sizes={large ? '(max-width: 640px) 90vw, 512px' : '56px'}
          unoptimized
          className={large ? 'object-contain' : 'object-cover'}
          onError={() => setFailed(true)}
        />
      ) : (
        <ImageIcon
          aria-hidden="true"
          className="h-5 w-5 text-muted-foreground"
        />
      )}
    </div>
  )
}

export function formatSeconds(value: number) {
  const unit = (amount: number, suffix: string) =>
    `${amount.toLocaleString('en-US', { maximumFractionDigits: 1 })} ${suffix}`
  if (value >= 3600) return unit(value / 3600, 'h')
  if (value >= 60) return unit(value / 60, 'min')
  return unit(value, 's')
}

export function formatValue(
  value: string | number | null | undefined,
  format: SectionValueFormat,
  timeZone: string
): string {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'string') {
    if (format === 'datetime')
      return new Date(value).toLocaleString('en-US', {
        timeZone,
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    if (format === 'id') return value.length > 12 ? value.slice(0, 8) : value
    return value
  }
  switch (format) {
    case 'percent':
      return `${value.toLocaleString('en-US', { maximumFractionDigits: 1 })}%`
    case 'decimal':
      return value.toLocaleString('en-US', { maximumFractionDigits: 2 })
    case 'seconds':
      return formatSeconds(value)
    case 'id':
      return String(value)
    default:
      return value.toLocaleString('en-US')
  }
}

/** Page heading with refresh, shared by every dashboard page. */
export function DashboardPageHeader({
  title,
  subtitle,
  loading,
  onRefresh,
  actions,
}: {
  title: string
  subtitle: string
  loading: boolean
  actions?: React.ReactNode
  onRefresh: () => void
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="page-header">
        <h1 className="page-title">{title}</h1>
        <p className="page-subtitle">{subtitle}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {actions}
        <Button
          variant="outline"
          size="sm"
          disabled={loading}
          onClick={onRefresh}
        >
          <RefreshCw
            aria-hidden="true"
            className={loading ? 'animate-spin' : ''}
          />
          Refresh
        </Button>
      </div>
    </div>
  )
}

/** The selected dates and data provenance line, plus any loading error. */
export function DashboardStatus({
  range,
  source,
  updatedAt,
  loading,
  error,
  timeZone,
}: {
  range?: DashboardDateRange
  source?: PublicOverviewSource
  updatedAt?: string
  loading: boolean
  error: string | null
  timeZone: string
}) {
  const { selection, setSelection } = useDashboardSelection()
  const snapshotDate =
    source?.kind === 'snapshot'
      ? new Date(source.asOf).toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          timeZone: 'UTC',
        })
      : null
  return (
    <>
      <div
        className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"
        aria-live="polite"
      >
        <p>
          {range && !loading
            ? `${formatCalendarDate(range.startDate)} – ${formatCalendarDate(range.endDate)} · ${timeZone}`
            : loading
              ? 'Updating selected dates…'
              : 'Public content and anonymized activity'}
        </p>
        <p>
          {loading
            ? 'Updating dashboard…'
            : source
              ? snapshotDate
                ? `Snapshot ${snapshotDate} (UTC) · ${timeZone}`
                : `Updated ${formatValue(updatedAt ?? source.asOf, 'datetime', timeZone)} · ${timeZone}`
              : 'Data unavailable'}
        </p>
      </div>
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4 text-sm text-muted-foreground"
        >
          <span>{error}</span>
          {!('days' in selection && selection.days === 30) && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSelection(DEFAULT_DASHBOARD_SELECTION)}
            >
              Show the last 30 days
            </Button>
          )}
        </div>
      )}
    </>
  )
}

export function BreakdownChart({ breakdown }: { breakdown: SectionBreakdown }) {
  if (breakdown.chart === 'provider-share')
    return <ProviderShareChart items={breakdown.items} />

  const total = breakdown.items.reduce((sum, item) => sum + item.value, 0)
  const largest = Math.max(0, ...breakdown.items.map((item) => item.value))
  return (
    <ul className="space-y-4" aria-label={breakdown.title}>
      {breakdown.items.map((item) => (
        <li key={item.label} className="space-y-1.5">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span
              className="min-w-0 truncate text-muted-foreground"
              title={item.label}
            >
              {item.label}
            </span>
            <span className="shrink-0 font-medium tabular-nums">
              {item.value.toLocaleString('en-US')}
              {item.detail && (
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  {item.detail}
                </span>
              )}
            </span>
          </div>
          <div
            aria-hidden="true"
            className="h-1.5 overflow-hidden rounded-sm bg-muted"
          >
            <div
              className="h-full rounded-sm bg-primary transition-all duration-500"
              style={{
                width: `${largest && total ? (item.value / largest) * 100 : 0}%`,
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}

export function SectionDataTable({
  table,
  timeZone,
}: {
  table: SectionTable
  timeZone: string
}) {
  return (
    <div className="overflow-x-auto">
      <table className="table-base w-full">
        <caption className="sr-only">{table.title}</caption>
        <thead className="table-head">
          <tr>
            {table.columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={`!px-2 ${column.align === 'right' ? '!text-right' : ''}`}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, index) => (
            <tr
              key={`${row[table.columns[0].key] ?? 'row'}-${index}`}
              className="transition-colors hover:bg-muted/40"
            >
              {table.columns.map((column) => {
                const value = row[column.key]
                const align = column.align === 'right' ? 'text-right' : ''
                if (column.format === 'image')
                  return (
                    <td key={column.key} className="!px-2 !py-2">
                      <CaptionImage
                        url={typeof value === 'string' ? value : null}
                        alt={`Image ${row.id ?? ''}`}
                      />
                      {typeof row.id === 'string' && (
                        <Link
                          href={'/report?type=image&id=' + row.id}
                          className="mt-1 inline-block text-xs text-primary underline"
                          aria-label={'Report image ' + row.id}
                        >
                          Report image
                        </Link>
                      )}
                    </td>
                  )
                if (column.format === 'id')
                  return (
                    <td
                      key={column.key}
                      className="!px-2 text-xs text-muted-foreground tabular-nums"
                      title={value === null ? undefined : String(value)}
                    >
                      {formatValue(value, 'id', timeZone)}
                    </td>
                  )
                return (
                  <td
                    key={column.key}
                    className={`!px-2 ${align} ${column.format === 'text' ? 'font-medium' : 'tabular-nums'} ${column.format === 'datetime' ? 'whitespace-nowrap text-xs text-muted-foreground' : ''}`}
                  >
                    {formatValue(value, column.format, timeZone)}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
