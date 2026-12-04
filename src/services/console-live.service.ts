import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/supabase'
import type { OverviewDays } from '@/types/overview'
import type { ConsoleSectionSlug } from '@/utils/console-sections'
import type { ConsoleSnapshot } from '@/utils/console-snapshot'
import { validateConsoleSnapshot } from '@/utils/console-snapshot'
import type { DashboardDateSelection } from '@/utils/dashboard-date-range'
import { collectConsoleSnapshot } from '@/services/console-snapshot-collector'
import { buildConsoleSection } from '@/services/console-sections.service'

// Collecting the console dataset reads several hundred thousand rows, so live
// mode reuses one collection for a few minutes (and shares in-flight loads).
export const LIVE_CONSOLE_TTL_MS = 5 * 60_000
const LIVE_LABEL = 'Live public Supabase data'
let cache: { loadedAt: number; snapshot: Promise<ConsoleSnapshot> } | null =
  null

export function resetLiveConsoleCache() {
  cache = null
}

function liveSnapshot(client: SupabaseClient<Database>) {
  const now = Date.now()
  if (!cache || now - cache.loadedAt > LIVE_CONSOLE_TTL_MS) {
    const asOf = new Date(now).toISOString()
    const snapshot = collectConsoleSnapshot(client, {
      asOf,
      label: LIVE_LABEL,
      exportedAt: asOf,
    }).then((value) => {
      validateConsoleSnapshot(value)
      return value
    })
    const entry = { loadedAt: now, snapshot }
    cache = entry
    // Never keep a failed load: the next request retries.
    snapshot.catch(() => {
      if (cache === entry) cache = null
    })
  }
  return cache.snapshot
}

// The caller must supply the cookie-free public client, so every row remains
// subject to anonymous RLS with no authenticated or privileged fallback.
export async function readLiveConsoleSection(
  client: SupabaseClient<Database>,
  section: ConsoleSectionSlug,
  selection: DashboardDateSelection | OverviewDays,
  timeZone: string
) {
  const snapshot = await liveSnapshot(client)
  return buildConsoleSection(snapshot, section, selection, timeZone, {
    kind: 'live',
    label: LIVE_LABEL,
    asOf: snapshot.source.asOf,
  })
}
