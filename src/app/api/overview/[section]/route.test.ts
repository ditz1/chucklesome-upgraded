import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => ({
  client: { from: vi.fn() },
  createPublicClient: vi.fn(),
  readSnapshotConsoleSection: vi.fn(),
  readLiveConsoleSection: vi.fn(),
}))
vi.mock('@/utils/supabase/public', () => ({
  createPublicClient: mocks.createPublicClient,
  PublicDatabaseConfigurationError: class extends Error {},
}))
vi.mock('@/services/console-sections.service', () => ({
  readSnapshotConsoleSection: mocks.readSnapshotConsoleSection,
}))
vi.mock('@/services/console-live.service', () => ({
  readLiveConsoleSection: mocks.readLiveConsoleSection,
}))
import { PublicDatabaseConfigurationError } from '@/utils/supabase/public'
import { DashboardDateRangeError } from '@/utils/dashboard-date-range'
import { GET } from './route'

const call = (path: string, section: string, init?: RequestInit) =>
  GET(new NextRequest(`https://example.com${path}`, init as never), {
    params: Promise.resolve({ section }),
  })

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('DASHBOARD_DATA_SOURCE', '')
  mocks.createPublicClient.mockReturnValue(mocks.client)
  mocks.readSnapshotConsoleSection.mockReturnValue({
    section: 'captions',
    source: { kind: 'snapshot' },
  })
  mocks.readLiveConsoleSection.mockResolvedValue({
    section: 'captions',
    source: { kind: 'live' },
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe('public dashboard section endpoint', () => {
  it('serves the bundled snapshot by default without contacting a database', async () => {
    mocks.createPublicClient.mockImplementation(() => {
      throw new Error('Database must not be contacted')
    })
    const response = await call(
      '/api/overview/captions?days=7&timeZone=America%2FChicago',
      'captions'
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      source: { kind: 'snapshot' },
    })
    expect(response.headers.get('Cache-Control')).toContain('s-maxage=60')
    expect(mocks.readSnapshotConsoleSection).toHaveBeenCalledWith(
      'captions',
      { days: 7 },
      'America/Chicago'
    )
    expect(mocks.createPublicClient).not.toHaveBeenCalled()
  })

  it('passes All dates and custom ranges through', async () => {
    await call('/api/overview/studies?range=all', 'studies')
    expect(mocks.readSnapshotConsoleSection).toHaveBeenLastCalledWith(
      'studies',
      { all: true },
      'UTC'
    )
    await call(
      '/api/overview/images?startDate=2026-10-01&endDate=2026-10-05',
      'images'
    )
    expect(mocks.readSnapshotConsoleSection).toHaveBeenLastCalledWith(
      'images',
      { startDate: '2026-10-01', endDate: '2026-10-05' },
      'UTC'
    )
  })

  it('uses only the cookie-free public client in live mode', async () => {
    vi.stubEnv('DASHBOARD_DATA_SOURCE', 'live')
    const response = await call(
      '/api/overview/llm-responses?days=30',
      'llm-responses',
      { headers: { cookie: 'admin-session=private-token' } }
    )
    expect(response.status).toBe(200)
    expect(mocks.createPublicClient).toHaveBeenCalledWith()
    expect(mocks.readLiveConsoleSection).toHaveBeenCalledWith(
      mocks.client,
      'llm-responses',
      { days: 30 },
      'UTC'
    )
    expect(mocks.readSnapshotConsoleSection).not.toHaveBeenCalled()
  })

  it('returns 404 for an unknown section', async () => {
    const response = await call('/api/overview/users', 'users')
    expect(response.status).toBe(404)
    expect(mocks.readSnapshotConsoleSection).not.toHaveBeenCalled()
  })

  it.each([
    '/api/overview/captions?days=14',
    '/api/overview/captions?startDate=2026-10-05',
    '/api/overview/captions?startDate=2026-10-05&endDate=2026-10-01',
    '/api/overview/captions?timeZone=Not%2FAZone',
  ])('rejects invalid input %s with 400', async (path) => {
    const response = await call(path, 'captions')
    expect(response.status).toBe(400)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(mocks.readSnapshotConsoleSection).not.toHaveBeenCalled()
  })

  it('reports out-of-range dates from the data as 400', async () => {
    mocks.readSnapshotConsoleSection.mockImplementation(() => {
      throw new DashboardDateRangeError('Choose dates between …')
    })
    const response = await call(
      '/api/overview/captions?startDate=2020-01-01&endDate=2020-01-02',
      'captions'
    )
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'Choose dates between …' })
  })

  it('rejects an unknown data source without falling back', async () => {
    vi.stubEnv('DASHBOARD_DATA_SOURCE', 'unknown')
    const response = await call('/api/overview/captions', 'captions')
    expect(response.status).toBe(503)
    expect(mocks.readSnapshotConsoleSection).not.toHaveBeenCalled()
    expect(mocks.createPublicClient).not.toHaveBeenCalled()
  })

  it('explains a missing live configuration and hides other failures', async () => {
    vi.stubEnv('DASHBOARD_DATA_SOURCE', 'live')
    mocks.createPublicClient.mockImplementation(() => {
      throw new PublicDatabaseConfigurationError('missing')
    })
    const missing = await call('/api/overview/captions', 'captions')
    expect(missing.status).toBe(503)
    expect(await missing.json()).toMatchObject({
      code: 'DATABASE_NOT_CONFIGURED',
    })

    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    mocks.createPublicClient.mockReturnValue(mocks.client)
    mocks.readLiveConsoleSection.mockRejectedValue(
      new Error('relation secret_table does not exist')
    )
    const failed = await call('/api/overview/captions', 'captions')
    expect(failed.status).toBe(503)
    expect(JSON.stringify(await failed.json())).not.toContain('secret_table')
  })
})
