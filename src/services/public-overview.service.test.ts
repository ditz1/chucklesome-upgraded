import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/supabase'
import { readPublicOverview } from './public-overview.service'

type Request = {
  table: string
  selection: string
  head: boolean
  filters: [string, unknown][]
  offset: number | null
}
const rawProfileId = '11111111-1111-4111-8111-111111111111'
const stamp = '2026-11-10T12:00:00Z'
let requests: Request[]
let failedTable: string
let client: SupabaseClient<Database>
const auth = { getUser: vi.fn() }

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-11-11T12:00:00Z'))
  requests = []
  failedTable = ''
  auth.getUser.mockClear()
  client = {
    auth,
    from(table: string) {
      const request: Request = {
        table,
        selection: '',
        head: false,
        filters: [],
        offset: null,
      }
      requests.push(request)
      const response = () => {
        if (table === failedTable)
          return {
            data: null,
            error: { message: 'Denied by public permissions' },
            count: null,
          }
        if (request.head)
          return {
            data: null,
            error: null,
            count: request.filters.some(
              ([key]) => key === 'gte:created_datetime_utc'
            )
              ? 5
              : 50,
          }
        if (request.selection.startsWith('created_datetime_utc'))
          return {
            data: [{ created_datetime_utc: '2025-03-03T18:38:07.843Z' }],
            error: null,
          }
        if (request.offset !== null)
          return {
            data:
              request.offset === 0
                ? [{ profile_id: rawProfileId, created_datetime_utc: stamp }]
                : [],
            error: null,
          }
        if (table === 'profiles')
          return {
            data: [
              {
                id: rawProfileId,
                created_datetime_utc: stamp,
                email: 'private@example.com',
                first_name: 'Private person',
              },
            ],
            error: null,
          }
        return {
          data: [
            {
              id: 'public-caption-id',
              profile_id: rawProfileId,
              content: 'Public caption',
              like_count: 42,
              is_featured: false,
              images: { url: 'https://images.crackd.ai/public.jpg' },
              shares: [{ count: 3 }],
              screenshots: [{ count: 2 }],
            },
          ],
          error: null,
        }
      }
      const query = {
        select(selection: string, options?: { head?: boolean }) {
          request.selection = selection
          request.head = options?.head ?? false
          return query
        },
        eq(key: string, value: unknown) {
          request.filters.push([`eq:${key}`, value])
          return query
        },
        gt(key: string, value: unknown) {
          request.filters.push([`gt:${key}`, value])
          return query
        },
        gte(key: string, value: unknown) {
          request.filters.push([`gte:${key}`, value])
          return query
        },
        lte(key: string, value: unknown) {
          request.filters.push([`lte:${key}`, value])
          return query
        },
        order() {
          return query
        },
        limit() {
          return query
        },
        range(offset: number) {
          request.offset = offset
          return query
        },
        then(resolve: (value: ReturnType<typeof response>) => unknown) {
          return Promise.resolve(response()).then(resolve)
        },
      }
      return query
    },
  } as unknown as SupabaseClient<Database>
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('public overview data', () => {
  it('keeps profile identities and contact details out of every response', async () => {
    const dashboard = await readPublicOverview(client, 30, 'UTC')
    const serialized = JSON.stringify(dashboard)
    expect(serialized).not.toContain(rawProfileId)
    expect(serialized).not.toContain('private@example.com')
    expect(serialized).not.toContain('Private person')
    expect(serialized).not.toContain('email')
    expect(dashboard.activity.data?.users[0].name).toMatch(
      /^Member [a-f0-9]{6}$/
    )
    expect(dashboard.activity.data?.users[0].id).toMatch(/^[a-f0-9]{12}$/)
    expect(dashboard.activity.data?.users[0].total).toBe(5)
    expect(dashboard.popular.data?.[0].author).toBe(
      dashboard.activity.data?.users[0].name
    )
    expect(auth.getUser).not.toHaveBeenCalled()
    expect(requests.some((request) => request.table === 'profiles')).toBe(false)
    for (const request of requests)
      expect(request.selection).not.toMatch(
        /email|first_name|last_name|is_superadmin/
      )
  })

  it('restricts captions and images to public rows and engagement to public captions', async () => {
    await readPublicOverview(client, 7, 'UTC')
    for (const request of requests) {
      if (['captions', 'images'].includes(request.table))
        expect(request.filters).toContainEqual(['eq:is_public', true])
      if (['caption_votes', 'shares', 'screenshots'].includes(request.table)) {
        expect(request.selection).toContain('captions!inner(is_public)')
        expect(request.filters).toContainEqual(['eq:captions.is_public', true])
      }
      if (request.selection.includes('content'))
        expect(request.filters).toContainEqual(['eq:images.is_public', true])
    }
  })

  it('uses the same timezone-aware calendar range for counts, activity, and popular captions', async () => {
    const dashboard = await readPublicOverview(client, 30, 'America/New_York')
    expect(dashboard.stats.captions).toEqual({ total: 50, period: 5 })
    const starts = requests.flatMap((request) =>
      request.filters
        .filter(([key]) => key === 'gte:created_datetime_utc')
        .map(([, value]) => value)
    )
    expect(new Set(starts).size).toBe(1)
    expect(starts[0]).toBe('2026-10-13T04:00:00.000Z')
    expect(dashboard.range).toMatchObject({
      startDate: '2026-10-13',
      endDate: '2026-11-11',
      days: 30,
    })
    const popular = requests.find((request) =>
      request.selection.includes('content')
    )
    expect(
      popular?.filters.some(([key]) => key === 'gte:created_datetime_utc')
    ).toBe(true)
    expect(dashboard.popular.data?.[0]).toMatchObject({
      like_count: 42,
      shares: 3,
      screenshots: 2,
    })
  })

  it('passes both inclusive custom boundaries to every period query', async () => {
    const dashboard = await readPublicOverview(
      client,
      { startDate: '2026-11-01', endDate: '2026-11-01' },
      'America/New_York'
    )
    expect(dashboard.range.startISO).toBe('2026-11-01T04:00:00.000Z')
    expect(dashboard.range.endISO).toBe('2026-11-02T04:59:59.999Z')
    const periodQueries = requests.filter((request) =>
      request.filters.some(([key]) => key === 'gte:created_datetime_utc')
    )
    expect(periodQueries.length).toBeGreaterThanOrEqual(11)
    for (const request of periodQueries) {
      expect(request.filters).toContainEqual([
        'gte:created_datetime_utc',
        dashboard.range.startISO,
      ])
      expect(request.filters).toContainEqual([
        'lte:created_datetime_utc',
        dashboard.range.endISO,
      ])
    }
  })

  it('does not substitute privileged data or zero counts when public permissions reject a query', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    failedTable = 'caption_votes'
    const dashboard = await readPublicOverview(client, 30, 'UTC')
    expect(dashboard.stats.votes).toEqual({ total: null, period: null })
    expect(dashboard.activity.data).toBeNull()
    expect(dashboard.activity.error).toContain('unavailable')
    expect(dashboard.popular.data).toHaveLength(1)
    expect(auth.getUser).not.toHaveBeenCalled()
  })
})
