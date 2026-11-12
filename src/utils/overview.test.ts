import { describe, expect, it } from 'vitest'
import { profileName, readActivityPages, summarizeActivity } from './overview'
import type { ActivityKind, ActivityRow } from '@/types/overview'

const row = (
  profile_id: string | null,
  created_datetime_utc = '2026-11-10T12:00:00Z'
): ActivityRow => ({ profile_id, created_datetime_utc })
const emptySources = (): Record<ActivityKind, ActivityRow[]> => ({
  captions: [],
  images: [],
  votes: [],
  shares: [],
  screenshots: [],
})

describe('overview activity', () => {
  it('ranks users across all five actions and counts each user only once', () => {
    const sources = emptySources()
    sources.captions = [row('a'), row('a'), row(null)]
    sources.images = [row('b')]
    sources.votes = [row('b'), row('b')]
    sources.shares = [row('b')]
    sources.screenshots = [row('a')]
    const summary = summarizeActivity(
      sources,
      '2026-11-09T00:00:00Z',
      '2026-11-11T23:59:59Z',
      'UTC'
    )
    expect(summary.activeUsers).toBe(2)
    expect(summary.users.map((user) => [user.id, user.total])).toEqual([
      ['b', 4],
      ['a', 3],
    ])
    expect(summary.users[0]).toMatchObject({
      captions: 0,
      images: 1,
      votes: 2,
      shares: 1,
      screenshots: 0,
    })
    expect(summary.series[1].captions).toBe(3)
    expect(summary.series[0]).toMatchObject({
      date: '2026-11-09',
      captions: 0,
      votes: 0,
    })
  })

  it('uses the selected timezone across the daylight-saving boundary', () => {
    const sources = emptySources()
    sources.shares = [
      row('a', '2026-11-01T03:30:00Z'),
      row('a', '2026-11-01T05:30:00Z'),
      row('a', '2026-11-01T06:30:00Z'),
    ]
    const result = summarizeActivity(
      sources,
      '2026-10-31T12:00:00Z',
      '2026-11-02T12:00:00Z',
      'America/New_York'
    )
    expect(result.series.map((point) => [point.date, point.shares])).toEqual([
      ['2026-10-31', 1],
      ['2026-11-01', 2],
      ['2026-11-02', 0],
    ])
    expect(result.users[0].lastActive).toBe('2026-11-01T06:30:00Z')
  })

  it('counts every active user while returning only the top five with stable ties', () => {
    const sources = emptySources()
    sources.votes = ['f', 'e', 'd', 'c', 'b', 'a'].map((id) => row(id))
    const result = summarizeActivity(
      sources,
      '2026-11-10T00:00:00Z',
      '2026-11-11T00:00:00Z',
      'UTC'
    )
    expect(result.activeUsers).toBe(6)
    expect(result.users.map((user) => user.id)).toEqual([
      'a',
      'b',
      'c',
      'd',
      'e',
    ])
  })

  it('does not confuse missing profile information with a missing user', () => {
    expect(profileName(null)).toBe('Unknown user')
    expect(
      profileName({ first_name: null, last_name: null, email: 'a@example.com' })
    ).toBe('a@example.com')
    expect(
      profileName({
        first_name: 'Ada',
        last_name: 'Lovelace',
        email: 'a@example.com',
      })
    ).toBe('Ada Lovelace')
  })
})

describe('overview pagination', () => {
  it('continues past the default 1,000-row API page', async () => {
    const all = Array.from({ length: 1205 }, (_, i) => row(String(i)))
    const result = await readActivityPages(async (offset, limit) =>
      all.slice(offset, offset + limit)
    )
    expect(result.rows).toHaveLength(1205)
    expect(result.truncated).toBe(false)
  })

  it("continues when the server's row cap is lower than the requested page size", async () => {
    const all = Array.from({ length: 9 }, (_, i) => row(String(i)))
    const result = await readActivityPages(
      async (offset, limit) => all.slice(offset, offset + Math.min(limit, 3)),
      10
    )
    expect(result.rows).toEqual(all)
    expect(result.truncated).toBe(false)
  })

  it('reports bounded samples and distinguishes an exact-limit result', async () => {
    const all = Array.from({ length: 11 }, (_, i) => row(String(i)))
    expect(
      await readActivityPages(
        async (offset, limit) => all.slice(offset, offset + limit),
        10,
        4
      )
    ).toEqual({ rows: all.slice(0, 10), truncated: true })
    const exact = all.slice(0, 10)
    expect(
      await readActivityPages(
        async (offset, limit) => exact.slice(offset, offset + limit),
        10,
        4
      )
    ).toEqual({ rows: exact, truncated: false })
  })

  it('rejects a failed later page instead of returning a misleading partial ranking', async () => {
    await expect(
      readActivityPages(async (offset) => {
        if (offset > 0) throw new Error('Query failed')
        return [row('a')]
      })
    ).rejects.toThrow('Query failed')
  })
})
