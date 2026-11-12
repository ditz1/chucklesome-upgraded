'use server'

import { createClient } from '@/utils/supabase/server'
import {
  ACTIVITY_KINDS,
  profileName,
  readActivityPages,
  summarizeActivity,
} from '@/utils/overview'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/supabase'
import type {
  ActivityKind,
  MetricKind,
  OverviewDashboard,
  OverviewDays,
  OverviewSection,
} from '@/types/overview'

type Client = SupabaseClient<Database>
const TABLES = {
  users: 'profiles',
  captions: 'captions',
  images: 'images',
  votes: 'caption_votes',
  shares: 'shares',
  screenshots: 'screenshots',
} as const

async function section<T>(
  name: string,
  read: () => Promise<T>
): Promise<OverviewSection<T>> {
  try {
    return { data: await read(), error: null }
  } catch (error) {
    console.error(`Overview: ${name}`, error)
    return { data: null, error: `Couldn't load ${name}. Try refreshing.` }
  }
}

async function readCount(
  client: Client,
  kind: MetricKind,
  end: string,
  start?: string
): Promise<number | null> {
  try {
    let query = client
      .from(TABLES[kind])
      .select('id', { count: 'exact', head: true })
      .lte('created_datetime_utc', end)
    if (start) query = query.gte('created_datetime_utc', start)
    const { count, error } = await query
    if (error) throw error
    return count
  } catch (error) {
    console.error(`Overview: counting ${kind}`, error)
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
        const { data, error } = await client
          .from(TABLES[kind])
          .select('id, profile_id, created_datetime_utc')
          .gte('created_datetime_utc', start)
          .lte('created_datetime_utc', end)
          .order('created_datetime_utc', { ascending: false })
          .order('id', { ascending: false })
          .range(offset, offset + limit - 1)
        if (error) throw error
        return data ?? []
      })
      return { kind, ...page }
    })
  )
  const sources = Object.fromEntries(
    pages.map((page) => [page.kind, page.rows])
  ) as Record<ActivityKind, (typeof pages)[number]['rows']>
  const summary = summarizeActivity(sources, start, end, timeZone)
  if (summary.users.length) {
    const { data, error } = await client
      .from('profiles')
      .select('id, first_name, last_name, email')
      .in(
        'id',
        summary.users.map((user) => user.id)
      )
    if (error) throw error
    const profiles = new Map(
      (data ?? []).map((profile) => [profile.id, profile])
    )
    summary.users = summary.users.map((user) => {
      const profile = profiles.get(user.id)
      return {
        ...user,
        name: profileName(profile ?? null),
        email: profile?.email ?? null,
      }
    })
  }
  return { ...summary, truncated: pages.some((page) => page.truncated) }
}

export async function fetchOverviewDashboard(
  days: OverviewDays = 30,
  timeZone = 'UTC'
): Promise<OverviewDashboard> {
  if (days !== 7 && days !== 30) throw new Error('Invalid overview period.')
  new Intl.DateTimeFormat('en-US', { timeZone }).format()
  const client = await createClient()
  const {
    data: { user },
    error: authError,
  } = await client.auth.getUser()
  if (authError || !user) throw new Error('Sign in to view the dashboard.')
  const { data: profile, error: profileError } = await client
    .from('profiles')
    .select('is_superadmin')
    .eq('id', user.id)
    .single()
  if (profileError || !profile?.is_superadmin)
    throw new Error('Superadmin access is required.')

  const end = new Date().toISOString()
  const start = new Date(Date.parse(end) - days * 86_400_000).toISOString()
  const [metrics, popular, activity, signups] = await Promise.all([
    Promise.all(
      (Object.keys(TABLES) as MetricKind[]).map(async (kind) => {
        const [total, period] = await Promise.all([
          readCount(client, kind, end),
          readCount(client, kind, end, start),
        ])
        return [kind, { total, period }] as const
      })
    ),
    section('popular captions', async () => {
      const { data, error } = await client
        .from('captions')
        .select(
          `
        id, content, like_count, is_featured,
        author:profiles!captions_profile_id_fkey(first_name, last_name, email),
        images(url), shares(count), screenshots(count)
      `
        )
        .eq('is_public', true)
        .gt('like_count', 0)
        .lte('created_datetime_utc', end)
        .order('like_count', { ascending: false })
        .order('id', { ascending: false })
        .limit(5)
      if (error) throw error
      return (data ?? []).map((caption) => ({
        id: caption.id,
        content: caption.content,
        like_count: caption.like_count,
        is_featured: caption.is_featured,
        author: profileName(caption.author),
        imageUrl: caption.images?.url ?? null,
        shares: caption.shares[0]?.count ?? 0,
        screenshots: caption.screenshots[0]?.count ?? 0,
      }))
    }),
    section('activity', () => readActivity(client, start, end, timeZone)),
    section('recent signups', async () => {
      const { data, error } = await client
        .from('profiles')
        .select('id, first_name, last_name, email, created_datetime_utc')
        .gte('created_datetime_utc', start)
        .lte('created_datetime_utc', end)
        .order('created_datetime_utc', { ascending: false })
        .order('id', { ascending: false })
        .limit(5)
      if (error) throw error
      return (data ?? []).map((profile) => ({
        id: profile.id,
        name: profileName(profile),
        email: profile.email,
        created_datetime_utc: profile.created_datetime_utc,
      }))
    }),
  ])

  return {
    days,
    updatedAt: end,
    stats: Object.fromEntries(metrics) as OverviewDashboard['stats'],
    popular,
    activity,
    signups,
  }
}
