import { publicMember } from '@/utils/public-member.mjs'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/supabase'
import type {
  ActivityKind,
  OverviewDays,
  OverviewSection,
} from '@/types/overview'
import type { PublicOverviewDashboard } from '@/types/public-overview'
import {
  ACTIVITY_KINDS,
  readActivityPages,
  summarizeActivity,
} from '@/utils/overview'

import {
  addCalendarDays,
  calendarDate,
  resolveDateRange,
  MAX_DASHBOARD_RANGE_DAYS,
} from '@/utils/dashboard-date-range'
import type { DashboardDateSelection } from '@/utils/dashboard-date-range'

type Client = SupabaseClient<Database>
const METRIC_KINDS = ACTIVITY_KINDS

async function section<T>(
  name: string,
  read: () => Promise<T>
): Promise<OverviewSection<T>> {
  try {
    return { data: await read(), error: null }
  } catch (error) {
    console.error(`Public overview: ${name}`, error)
    return {
      data: null,
      error: `Public ${name} are unavailable. Try refreshing later.`,
    }
  }
}

async function readCount(
  client: Client,
  kind: ActivityKind,
  start: string | undefined,
  end: string
) {
  try {
    const options = { count: 'exact', head: true } as const
    const queries = {
      captions: () =>
        client.from('captions').select('id', options).eq('is_public', true),
      images: () =>
        client.from('images').select('id', options).eq('is_public', true),
      votes: () =>
        client
          .from('caption_votes')
          .select('id, captions!inner(is_public)', options)
          .eq('captions.is_public', true),
      shares: () =>
        client
          .from('shares')
          .select('id, captions!inner(is_public)', options)
          .eq('captions.is_public', true),
      screenshots: () =>
        client
          .from('screenshots')
          .select('id, captions!inner(is_public)', options)
          .eq('captions.is_public', true),
    }
    let query = queries[kind]().lte('created_datetime_utc', end)
    if (start) query = query.gte('created_datetime_utc', start)
    const { count, error } = await query
    if (error) throw error
    return count
  } catch (error) {
    console.error(`Public overview: counting ${kind}`, error)
    return null
  }
}

async function readActivity(
  client: Client,
  start: string,
  end: string,
  timeZone: string
) {
  const pages = await Promise.all(
    ACTIVITY_KINDS.map(async (kind) => {
      const page = await readActivityPages(async (offset, limit) => {
        const queries = {
          captions: () =>
            client
              .from('captions')
              .select('id, profile_id, created_datetime_utc')
              .eq('is_public', true),
          images: () =>
            client
              .from('images')
              .select('id, profile_id, created_datetime_utc')
              .eq('is_public', true),
          votes: () =>
            client
              .from('caption_votes')
              .select(
                'id, profile_id, created_datetime_utc, captions!inner(is_public)'
              )
              .eq('captions.is_public', true),
          shares: () =>
            client
              .from('shares')
              .select(
                'id, profile_id, created_datetime_utc, captions!inner(is_public)'
              )
              .eq('captions.is_public', true),
          screenshots: () =>
            client
              .from('screenshots')
              .select(
                'id, profile_id, created_datetime_utc, captions!inner(is_public)'
              )
              .eq('captions.is_public', true),
        }
        const { data, error } = await queries[kind]()
          .gte('created_datetime_utc', start)
          .lte('created_datetime_utc', end)
          .order('created_datetime_utc', { ascending: false })
          .order('id', { ascending: false })
          .range(offset, offset + limit - 1)
        if (error) throw error
        return (data ?? []).map((row) => ({
          profile_id: row.profile_id,
          created_datetime_utc: row.created_datetime_utc,
        }))
      })
      return { kind, ...page }
    })
  )
  const sources = Object.fromEntries(
    pages.map((page) => [page.kind, page.rows])
  ) as Record<ActivityKind, (typeof pages)[number]['rows']>
  const summary = summarizeActivity(sources, start, end, timeZone)
  return {
    series: summary.series,
    activeUsers: summary.activeUsers,
    truncated: pages.some((page) => page.truncated),
    users: summary.users.map((user) => ({
      ...publicMember(user.id),
      total: user.total,
      lastActive: user.lastActive,
      captions: user.captions,
      images: user.images,
      votes: user.votes,
      shares: user.shares,
      screenshots: user.screenshots,
    })),
  }
}

async function firstPublicDate(client: Client, end: string): Promise<string> {
  const queries = {
    captions: () =>
      client
        .from('captions')
        .select('created_datetime_utc')
        .eq('is_public', true),
    images: () =>
      client
        .from('images')
        .select('created_datetime_utc')
        .eq('is_public', true),
    votes: () =>
      client
        .from('caption_votes')
        .select('created_datetime_utc, captions!inner(is_public)')
        .eq('captions.is_public', true),
    shares: () =>
      client
        .from('shares')
        .select('created_datetime_utc, captions!inner(is_public)')
        .eq('captions.is_public', true),
    screenshots: () =>
      client
        .from('screenshots')
        .select('created_datetime_utc, captions!inner(is_public)')
        .eq('captions.is_public', true),
  }
  const earliest = await Promise.all(
    ACTIVITY_KINDS.map(async (kind) => {
      const { data, error } = await queries[kind]()
        .lte('created_datetime_utc', end)
        .order('created_datetime_utc', { ascending: true })
        .limit(1)
      return !error && data?.[0]?.created_datetime_utc
        ? data[0].created_datetime_utc
        : end
    })
  )
  return earliest.sort((a, b) => Date.parse(a) - Date.parse(b))[0]
}

// The caller must supply the cookie-free public client. All records remain
// subject to anonymous RLS; no authenticated or privileged fallback is used.
export async function readPublicOverview(
  client: Client,
  selection: DashboardDateSelection | OverviewDays,
  timeZone: string
): Promise<PublicOverviewDashboard> {
  const end = new Date().toISOString()
  const first = await firstPublicDate(client, end)
  const earliestAllowed = `${addCalendarDays(calendarDate(end, 'UTC'), 1 - MAX_DASHBOARD_RANGE_DAYS)}T00:00:00.000Z`
  const range = resolveDateRange(
    selection,
    Date.parse(first) > Date.parse(earliestAllowed) ? first : earliestAllowed,
    end,
    timeZone
  )
  const [metrics, popular, activity] = await Promise.all([
    Promise.all(
      METRIC_KINDS.map(async (kind) => {
        const [total, period] = await Promise.all([
          readCount(client, kind, undefined, end),
          readCount(client, kind, range.startISO, range.endISO),
        ])
        return [kind, { total, period }] as const
      })
    ),
    section('captions', async () => {
      const { data, error } = await client
        .from('captions')
        .select(
          'id, content, like_count, is_featured, profile_id, images(url), shares(count), screenshots(count)'
        )
        .eq('is_public', true)
        .eq('images.is_public', true)
        .gt('like_count', 0)
        .gte('created_datetime_utc', range.startISO)
        .lte('created_datetime_utc', range.endISO)
        .order('like_count', { ascending: false })
        .order('id', { ascending: false })
        .limit(5)
      if (error) throw error
      return (data ?? []).map((caption) => ({
        id: caption.id,
        content: caption.content,
        like_count: caption.like_count,
        is_featured: caption.is_featured,
        author: publicMember(caption.profile_id).name,
        imageUrl: caption.images?.url ?? null,
        shares: caption.shares[0]?.count ?? 0,
        screenshots: caption.screenshots[0]?.count ?? 0,
      }))
    }),
    section('activity records', () =>
      readActivity(client, range.startISO, range.endISO, timeZone)
    ),
  ])
  return {
    days: range.days,
    range,
    updatedAt: end,
    source: { kind: 'live', label: 'Live public Supabase data', asOf: end },
    stats: Object.fromEntries(metrics) as PublicOverviewDashboard['stats'],
    popular,
    activity,
  }
}
