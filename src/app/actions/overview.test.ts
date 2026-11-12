import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  from: vi.fn(),
  admin: true,
  failedTable: '',
  requests: [] as {
    table: string
    filters: [string, unknown][]
    selection: string
    head: boolean
  }[],
}))
vi.mock('@/utils/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: mocks.getUser },
    from: mocks.from,
  }),
}))
import { fetchOverviewDashboard } from './overview'

beforeEach(() => {
  vi.restoreAllMocks()
  mocks.admin = true
  mocks.failedTable = ''
  mocks.requests = []
  mocks.getUser.mockResolvedValue({
    data: { user: { id: 'admin' } },
    error: null,
  })
  mocks.from.mockImplementation((table: string) => {
    const request = {
      table,
      filters: [] as [string, unknown][],
      selection: '',
      head: false,
    }
    mocks.requests.push(request)
    const response = () => {
      if (request.selection === 'is_superadmin')
        return { data: { is_superadmin: mocks.admin }, error: null }
      if (table === mocks.failedTable)
        return {
          data: null,
          count: null,
          error: { message: 'Database unavailable' },
        }
      if (request.head)
        return {
          data: null,
          count: request.filters.some(([key]) => key.startsWith('gte'))
            ? 12
            : 100,
          error: null,
        }
      return { data: [], error: null }
    }
    const query = {
      select: (selection: string, options?: { head?: boolean }) => {
        request.selection = selection
        request.head = options?.head ?? false
        return query
      },
      eq: (key: string, value: unknown) => {
        request.filters.push([`eq:${key}`, value])
        return query
      },
      gt: (key: string, value: unknown) => {
        request.filters.push([`gt:${key}`, value])
        return query
      },
      gte: (key: string, value: unknown) => {
        request.filters.push([`gte:${key}`, value])
        return query
      },
      lte: (key: string, value: unknown) => {
        request.filters.push([`lte:${key}`, value])
        return query
      },
      order: () => query,
      range: () => query,
      limit: () => query,
      in: () => query,
      single: async () => response(),
      then: (resolve: (result: ReturnType<typeof response>) => unknown) =>
        Promise.resolve(response()).then(resolve),
    }
    return query
  })
})

describe('overview dashboard action', () => {
  it('requires a verified user before reading dashboard data', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: null })
    await expect(fetchOverviewDashboard()).rejects.toThrow('Sign in')
    expect(mocks.from).not.toHaveBeenCalled()
  })

  it('checks superadmin access independently of the page layout', async () => {
    mocks.admin = false
    await expect(fetchOverviewDashboard()).rejects.toThrow('Superadmin')
    expect(mocks.requests).toHaveLength(1)
    expect(mocks.requests[0].selection).toBe('is_superadmin')
  })

  it('keeps all-time totals separate from period counts with one consistent time window', async () => {
    const dashboard = await fetchOverviewDashboard(30, 'America/New_York')
    expect(dashboard.stats.captions).toEqual({ total: 100, period: 12 })
    expect(dashboard.stats.users).toEqual({ total: 100, period: 12 })
    const starts = mocks.requests.flatMap((request) =>
      request.filters
        .filter(([key]) => key === 'gte:created_datetime_utc')
        .map(([, value]) => value)
    )
    expect(new Set(starts).size).toBe(1)
    expect(
      Date.parse(dashboard.updatedAt) - Date.parse(String(starts[0]))
    ).toBe(30 * 86_400_000)
    const popular = mocks.requests.find((request) =>
      request.selection.includes('author:profiles')
    )
    expect(popular?.filters).toContainEqual(['eq:is_public', true])
    expect(popular?.filters).toContainEqual(['gt:like_count', 0])
    expect(
      popular?.filters.some(([key]) => key === 'gte:created_datetime_utc')
    ).toBe(false)
    expect(dashboard.activity.data?.activeUsers).toBe(0)
  })

  it('preserves successful panels and marks failed queries unavailable instead of zero', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    mocks.failedTable = 'caption_votes'
    const dashboard = await fetchOverviewDashboard()
    expect(dashboard.stats.votes).toEqual({ total: null, period: null })
    expect(dashboard.stats.captions).toEqual({ total: 100, period: 12 })
    expect(dashboard.activity.data).toBeNull()
    expect(dashboard.activity.error).toContain("Couldn't load activity")
    expect(dashboard.popular).toEqual({ data: [], error: null })
    expect(dashboard.signups).toEqual({ data: [], error: null })
  })

  it('validates untrusted action inputs', async () => {
    await expect(fetchOverviewDashboard(90 as 7)).rejects.toThrow(
      'Invalid overview period'
    )
    await expect(
      fetchOverviewDashboard(7, 'Invalid/Timezone')
    ).rejects.toThrow()
    expect(mocks.from).not.toHaveBeenCalled()
  })
})
