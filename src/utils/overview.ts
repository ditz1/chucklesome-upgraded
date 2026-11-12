import type {
  ActiveUser,
  ActivityKind,
  ActivityPoint,
  ActivityRow,
  OverviewActivity,
} from '@/types/overview'

export const ACTIVITY_KINDS: ActivityKind[] = [
  'captions',
  'images',
  'votes',
  'shares',
  'screenshots',
]
export const OVERVIEW_ACTIVITY_LIMIT = 10_000

export function profileName(
  profile: {
    first_name: string | null
    last_name: string | null
    email: string | null
  } | null
): string {
  if (!profile) return 'Unknown user'
  return (
    [profile.first_name, profile.last_name].filter(Boolean).join(' ').trim() ||
    profile.email ||
    'Unnamed user'
  )
}

// Continue past the API's row limit, then check for an extra row before marking
// the bounded activity sample as incomplete. Never silently rank a partial page.
export async function readActivityPages(
  fetchPage: (offset: number, limit: number) => Promise<ActivityRow[]>,
  limit = OVERVIEW_ACTIVITY_LIMIT,
  pageSize = 1000
): Promise<{ rows: ActivityRow[]; truncated: boolean }> {
  const rows: ActivityRow[] = []
  while (rows.length < limit) {
    const requested = Math.min(pageSize, limit - rows.length)
    const page = await fetchPage(rows.length, requested)
    rows.push(...page)
    if (page.length === 0) return { rows, truncated: false }
    // A short page can mean PostgREST has a lower maximum than requested.
  }
  const extra = await fetchPage(rows.length, 1)
  return { rows, truncated: extra.length > 0 }
}

const emptyCounts = (): Record<ActivityKind, number> => ({
  captions: 0,
  images: 0,
  votes: 0,
  shares: 0,
  screenshots: 0,
})

export function summarizeActivity(
  sources: Record<ActivityKind, ActivityRow[]>,
  start: string,
  end: string,
  timeZone: string
): Omit<OverviewActivity, 'truncated'> {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  const dateKey = (stamp: string) => formatter.format(new Date(stamp))
  const first = dateKey(start)
  const last = dateKey(end)
  const daily = new Map<string, ActivityPoint>()
  for (
    const cursor = new Date(`${first}T12:00:00Z`);
    cursor.toISOString().slice(0, 10) <= last;
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  ) {
    const date = cursor.toISOString().slice(0, 10)
    daily.set(date, { date, ...emptyCounts() })
  }

  const users = new Map<string, ActiveUser>()
  for (const kind of ACTIVITY_KINDS) {
    for (const row of sources[kind]) {
      const day = daily.get(dateKey(row.created_datetime_utc))
      if (day) day[kind] += 1
      if (!row.profile_id) continue
      let user = users.get(row.profile_id)
      if (!user) {
        user = {
          id: row.profile_id,
          name: 'Unknown user',
          email: null,
          total: 0,
          lastActive: row.created_datetime_utc,
          ...emptyCounts(),
        }
        users.set(user.id, user)
      }
      user[kind] += 1
      user.total += 1
      if (new Date(row.created_datetime_utc) > new Date(user.lastActive))
        user.lastActive = row.created_datetime_utc
    }
  }

  return {
    series: [...daily.values()],
    activeUsers: users.size,
    users: [...users.values()]
      .sort(
        (a, b) =>
          b.total - a.total ||
          Date.parse(b.lastActive) - Date.parse(a.lastActive) ||
          a.id.localeCompare(b.id)
      )
      .slice(0, 5),
  }
}
