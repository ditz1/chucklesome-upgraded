import type { DashboardDateRange } from '@/utils/dashboard-date-range'
import type {
  ActiveUser,
  ActivityKind,
  OverviewMetric,
  OverviewDashboard,
  OverviewSection,
} from '@/types/overview'

export type PublicActiveUser = Omit<ActiveUser, 'email'>
export type PublicOverviewSource = {
  kind: 'live' | 'snapshot'
  label: string
  asOf: string
  exportedAt?: string
}
export type PublicOverviewDashboard = Omit<
  OverviewDashboard,
  'activity' | 'signups' | 'stats' | 'days'
> & {
  days: number
  range: DashboardDateRange
  source: PublicOverviewSource
  stats: Record<ActivityKind, OverviewMetric>
  activity: OverviewSection<{
    series: NonNullable<OverviewDashboard['activity']['data']>['series']
    users: PublicActiveUser[]
    activeUsers: number
    truncated: boolean
  }>
}
