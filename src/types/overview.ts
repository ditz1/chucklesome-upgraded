import type { Tables } from '@/types/supabase'

export type OverviewDays = 7 | 30
export type ActivityKind =
  | 'captions'
  | 'images'
  | 'votes'
  | 'shares'
  | 'screenshots'
export type MetricKind = 'users' | ActivityKind
export type OverviewSection<T> = { data: T | null; error: string | null }
export type OverviewMetric = { total: number | null; period: number | null }
export type ActivityRow = {
  profile_id: string | null
  created_datetime_utc: string
}
export type ActivityPoint = { date: string } & Record<ActivityKind, number>
export type ActiveUser = {
  id: string
  name: string
  email: string | null
  total: number
  lastActive: string
} & Record<ActivityKind, number>
export type OverviewActivity = {
  series: ActivityPoint[]
  users: ActiveUser[]
  activeUsers: number
  truncated: boolean
}
export type PopularCaption = Pick<
  Tables<'captions'>,
  'id' | 'content' | 'like_count' | 'is_featured'
> & {
  author: string
  imageUrl: string | null
  shares: number
  screenshots: number
}
export type RecentSignup = Pick<
  Tables<'profiles'>,
  'id' | 'email' | 'created_datetime_utc'
> & { name: string }
export type OverviewDashboard = {
  days: OverviewDays
  updatedAt: string
  stats: Record<MetricKind, OverviewMetric>
  popular: OverviewSection<PopularCaption[]>
  activity: OverviewSection<OverviewActivity>
  signups: OverviewSection<RecentSignup[]>
}
