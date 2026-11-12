import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import type { ActivityKind, OverviewDays } from '@/types/overview'
import type { PublicOverviewDashboard } from '@/types/public-overview'
import type { DashboardSnapshot } from '@/utils/dashboard-snapshot'
import { validateDashboardSnapshot } from '@/utils/dashboard-snapshot'
import { ACTIVITY_KINDS, summarizeActivity } from '@/utils/overview'
import { resolveDateRange } from '@/utils/dashboard-date-range'
import type { DashboardDateSelection } from '@/utils/dashboard-date-range'

let cachedSnapshot: DashboardSnapshot | null = null
export function loadBundledSnapshot(): DashboardSnapshot {
  if (!cachedSnapshot) {
    const compressed = readFileSync(
      join(process.cwd(), 'src/data/chucklesome-public-snapshot.json.gz')
    )
    const value: unknown = JSON.parse(gunzipSync(compressed).toString('utf8'))
    validateDashboardSnapshot(value)
    cachedSnapshot = value
  }
  return cachedSnapshot
}

export function summarizeSnapshot(
  snapshot: DashboardSnapshot,
  selection: DashboardDateSelection | OverviewDays,
  timeZone: string
): PublicOverviewDashboard {
  let first = snapshot.source.asOf
  for (const kind of ACTIVITY_KINDS) {
    for (const [stamp] of snapshot.events[kind])
      if (stamp < first) first = stamp
  }
  const range = resolveDateRange(
    selection,
    first,
    snapshot.source.asOf,
    timeZone
  )
  const startTime = Date.parse(range.startISO)
  const endTime = Date.parse(range.endISO)
  const sources = Object.fromEntries(
    ACTIVITY_KINDS.map((kind) => [
      kind,
      snapshot.events[kind]
        .filter(([stamp]) => {
          const time = Date.parse(stamp)
          return time >= startTime && time <= endTime
        })
        .map(([created_datetime_utc, profile_id]) => ({
          created_datetime_utc,
          profile_id,
        })),
    ])
  ) as Record<
    ActivityKind,
    { profile_id: string | null; created_datetime_utc: string }[]
  >
  const summary = summarizeActivity(
    sources,
    range.startISO,
    range.endISO,
    timeZone
  )
  const popular = snapshot.captions
    .filter((caption) => {
      const stamp = Date.parse(caption.created_datetime_utc)
      return stamp >= startTime && stamp <= endTime
    })
    .sort((a, b) => b.like_count - a.like_count || b.id.localeCompare(a.id))
    .slice(0, 5)

  return {
    days: range.days,
    range,
    updatedAt: snapshot.source.exportedAt,
    source: snapshot.source,
    stats: Object.fromEntries(
      ACTIVITY_KINDS.map((kind) => [
        kind,
        { total: snapshot.totals[kind], period: sources[kind].length },
      ])
    ) as PublicOverviewDashboard['stats'],
    popular: { data: popular, error: null },
    activity: {
      error: null,
      data: {
        series: summary.series,
        activeUsers: summary.activeUsers,
        truncated: false,
        users: summary.users.map((user) => ({
          id: user.id,
          name: `Member ${user.id.slice(0, 6)}`,
          total: user.total,
          lastActive: user.lastActive,
          captions: user.captions,
          images: user.images,
          votes: user.votes,
          shares: user.shares,
          screenshots: user.screenshots,
        })),
      },
    },
  }
}

export function readSnapshotOverview(
  selection: DashboardDateSelection | OverviewDays,
  timeZone: string
) {
  return summarizeSnapshot(loadBundledSnapshot(), selection, timeZone)
}
