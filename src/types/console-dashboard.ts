import type { DashboardDateRange } from '@/utils/dashboard-date-range'
import type { PublicOverviewSource } from '@/types/public-overview'
import type { ConsoleSectionSlug } from '@/utils/console-sections'

export type SectionValueFormat =
  | 'number'
  | 'percent'
  | 'decimal'
  | 'seconds'
  | 'datetime'
  | 'text'
  | 'image'
  | 'id'

export type SectionMetricIcon =
  | 'activity'
  | 'captions'
  | 'requests'
  | 'images'
  | 'users'
  | 'heart'
  | 'percent'
  | 'clock'
  | 'layers'
  | 'cpu'
  | 'tag'
  | 'alert'
  | 'flask'
  | 'sparkles'
  | 'link'
  | 'bug'

export type SectionMetric = {
  key: string
  label: string
  /** null when the value cannot be computed for the selected range. */
  value: number | null
  format: 'number' | 'percent' | 'decimal' | 'seconds'
  footer: string
  icon: SectionMetricIcon
}

export type SectionSeries = {
  title: string
  description: string
  keys: { key: string; label: string }[]
  points: ({ date: string } & Record<string, number | string>)[]
}

export type SectionBreakdown = {
  chart?: 'provider-share'
  title: string
  description: string
  items: {
    label: string
    value: number
    detail?: string
    seriesIndex?: number
  }[]
  empty: string
}

export type SectionTableColumn = {
  key: string
  label: string
  format: SectionValueFormat
  align?: 'left' | 'right'
}

export type SectionTable = {
  title: string
  description: string
  columns: SectionTableColumn[]
  rows: Record<string, string | number | null>[]
  empty: string
}

export type ConsoleSectionDashboard = {
  section: ConsoleSectionSlug
  range: DashboardDateRange
  updatedAt: string
  source: PublicOverviewSource
  metrics: SectionMetric[]
  series: SectionSeries | null
  breakdowns: SectionBreakdown[]
  tables: SectionTable[]
  notes: string[]
}
