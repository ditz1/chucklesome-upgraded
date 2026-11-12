import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => ({
  client: { from: vi.fn() },
  createPublicClient: vi.fn(),
  readPublicOverview: vi.fn(),
  readSnapshotOverview: vi.fn(),
}))
vi.mock('@/utils/supabase/public', () => ({
  createPublicClient: mocks.createPublicClient,
  PublicDatabaseConfigurationError: class extends Error {},
}))
vi.mock('@/services/public-overview.service', () => ({
  readPublicOverview: mocks.readPublicOverview,
}))
vi.mock('@/services/snapshot-overview.service', () => ({
  readSnapshotOverview: mocks.readSnapshotOverview,
}))
import { PublicDatabaseConfigurationError } from '@/utils/supabase/public'
import { GET } from './route'
import { DashboardDateRangeError } from '@/utils/dashboard-date-range'

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('DASHBOARD_DATA_SOURCE', 'live')
  mocks.createPublicClient.mockReturnValue(mocks.client)
  mocks.readPublicOverview.mockResolvedValue({
    days: 30,
    stats: {},
    popular: { data: [] },
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe('public overview endpoint', () => {
  it('uses the bundled snapshot by default without a local or hosted database connection', async () => {
    vi.stubEnv('DASHBOARD_DATA_SOURCE', '')
    mocks.createPublicClient.mockImplementation(() => {
      throw new Error('Database must not be contacted')
    })
    mocks.readSnapshotOverview.mockReturnValue({
      source: { kind: 'snapshot', asOf: '2026-10-19T23:59:59.999Z' },
    })
    const response = await GET(
      new NextRequest('https://example.com/api/overview?days=7&timeZone=UTC')
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      source: { kind: 'snapshot' },
    })
    expect(mocks.readSnapshotOverview).toHaveBeenCalledWith({ days: 7 }, 'UTC')
    expect(mocks.createPublicClient).not.toHaveBeenCalled()
    expect(mocks.readPublicOverview).not.toHaveBeenCalled()
  })

  it('rejects an invalid configured source without falling back to a database', async () => {
    vi.stubEnv('DASHBOARD_DATA_SOURCE', 'unknown')
    const response = await GET(
      new NextRequest('https://example.com/api/overview')
    )
    expect(response.status).toBe(503)
    expect(mocks.createPublicClient).not.toHaveBeenCalled()
    expect(mocks.readSnapshotOverview).not.toHaveBeenCalled()
  })

  it('serves data with no sign-in and never forwards request cookies to the data source', async () => {
    const response = await GET(
      new NextRequest(
        'https://example.com/api/overview?days=7&timeZone=America%2FNew_York',
        {
          headers: {
            cookie: 'admin-session=private-token',
            authorization: 'Bearer private-token',
          },
        }
      )
    )
    expect(response.status).toBe(200)
    expect(mocks.createPublicClient).toHaveBeenCalledWith()
    expect(mocks.readPublicOverview).toHaveBeenCalledWith(
      mocks.client,
      { days: 7 },
      'America/New_York'
    )
    expect(response.headers.get('Set-Cookie')).toBeNull()
    expect(response.headers.get('Cache-Control')).toContain('s-maxage=60')
  })

  it.each([
    'days=90',
    'days=abc',
    'timeZone=Invalid%2FTimezone',
    'startDate=2026-10-01',
    'startDate=2026-10-02&endDate=2026-10-01',
    'startDate=2026-02-30&endDate=2026-03-01',
    'range=all&days=30',
    'startDate=2026-10-01&endDate=2026-10-01&days=7',
    'startDate=2010-01-01&endDate=2026-10-19',
  ])(
    'validates query input before contacting the database: %s',
    async (params) => {
      expect(
        (
          await GET(
            new NextRequest(`https://example.com/api/overview?${params}`)
          )
        ).status
      ).toBe(400)
      expect(mocks.createPublicClient).not.toHaveBeenCalled()
    }
  )

  it.each([
    [
      'startDate=2026-10-01&endDate=2026-10-05',
      { startDate: '2026-10-01', endDate: '2026-10-05' },
    ],
    ['range=all', { all: true }],
  ])('accepts date selection %s', async (params, selection) => {
    vi.stubEnv('DASHBOARD_DATA_SOURCE', 'snapshot')
    mocks.readSnapshotOverview.mockReturnValue({ range: selection })
    const response = await GET(
      new NextRequest(`https://example.com/api/overview?${params}`)
    )
    expect(response.status).toBe(200)
    expect(mocks.readSnapshotOverview).toHaveBeenCalledWith(selection, 'UTC')
    expect(mocks.createPublicClient).not.toHaveBeenCalled()
  })

  it('returns a useful 400 when dates are outside the snapshot bounds', async () => {
    vi.stubEnv('DASHBOARD_DATA_SOURCE', 'snapshot')
    mocks.readSnapshotOverview.mockImplementation(() => {
      throw new DashboardDateRangeError(
        'Choose dates between 2025-03-03 and 2026-10-19.'
      )
    })
    const response = await GET(
      new NextRequest(
        'https://example.com/api/overview?startDate=2024-01-01&endDate=2024-01-02'
      )
    )
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({
      error: 'Choose dates between 2025-03-03 and 2026-10-19.',
    })
    expect(response.headers.get('Cache-Control')).toBe('no-store')
  })

  it('returns a connection-pending response without a login redirect', async () => {
    mocks.createPublicClient.mockImplementation(() => {
      throw new PublicDatabaseConfigurationError('Missing settings')
    })
    const response = await GET(
      new NextRequest('https://example.com/api/overview')
    )
    expect(response.status).toBe(503)
    expect(await response.json()).toMatchObject({
      code: 'DATABASE_NOT_CONFIGURED',
    })
    expect(response.headers.get('Location')).toBeNull()
    expect(mocks.readPublicOverview).not.toHaveBeenCalled()
  })

  it('does not leak database or configuration error details', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    mocks.readPublicOverview.mockRejectedValue(
      new Error('Internal connection details')
    )
    const response = await GET(
      new NextRequest('https://example.com/api/overview')
    )
    expect(response.status).toBe(503)
    expect(await response.text()).not.toContain('Internal connection details')
  })
})
