import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DashboardSnapshot } from '@/utils/dashboard-snapshot'
import {
  summarizeSnapshot,
  readSnapshotOverview,
  loadBundledSnapshot,
} from './snapshot-overview.service'
import { ACTIVITY_KINDS } from '@/utils/overview'

const memberA = 'aaaaaaaaaaaa'
const memberB = 'bbbbbbbbbbbb'
function fixture(): DashboardSnapshot {
  return {
    version: 2,
    source: {
      kind: 'snapshot',
      label: 'Anonymized teaching data',
      asOf: '2026-10-19T23:59:59.999Z',
      exportedAt: '2026-11-11T20:32:00.000Z',
    },
    totals: { captions: 4, images: 1, votes: 2, shares: 0, screenshots: 0 },
    captions: [],
    events: {
      captions: [
        ['2026-09-20T00:00:00.000Z', memberA],
        ['2026-10-12T23:59:59.999Z', memberA],
        ['2026-10-13T00:00:00.000Z', memberB],
        ['2026-10-19T12:00:00.000Z', null],
      ],
      images: [['2026-09-20T00:00:00.000Z', memberA]],
      votes: [
        ['2026-10-13T01:00:00.000Z', memberB],
        ['2026-10-19T01:00:00.000Z', memberA],
      ],
      shares: [],
      screenshots: [],
    },
  }
}
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('anonymized snapshot overview', () => {
  it('anchors the activity window to the dataset date rather than the current date', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2099-01-01T00:00:00Z'))
    const result = summarizeSnapshot(fixture(), 7, 'UTC')
    expect(result.stats.captions).toEqual({ total: 4, period: 2 })
    expect(result.activity.data?.series).toHaveLength(7)
    expect(result.activity.data?.series[0].date).toBe('2026-10-13')
    expect(result.activity.data?.series.at(-1)?.date).toBe('2026-10-19')
    expect(result.source.asOf).toBe('2026-10-19T23:59:59.999Z')
    expect(result.updatedAt).toBe(fixture().source.exportedAt)
  })

  it('includes the complete 30-day window and keeps all-time totals separate', () => {
    const result = summarizeSnapshot(fixture(), 30, 'UTC')
    expect(result.stats.captions).toEqual({ total: 4, period: 4 })
    expect(result.stats.images.period).toBe(1)
    expect(result.activity.data?.series).toHaveLength(30)
    expect(result.activity.data?.series[0].date).toBe('2026-09-20')
    expect(result.activity.data?.activeUsers).toBe(2)
    expect(result.activity.data?.truncated).toBe(false)
  })

  it('preserves anonymous member labels and computes rankings from public events', () => {
    const result = summarizeSnapshot(fixture(), 7, 'UTC')
    const users = result.activity.data?.users ?? []
    expect(users.map((user) => [user.id, user.total])).toEqual([
      [memberB, 2],
      [memberA, 1],
    ])
    expect(users[0].name).toBe('Member bbbbbb')
    expect(users.every((user) => !('email' in user))).toBe(true)
  })

  it('groups real event times in the requested timezone', () => {
    const result = summarizeSnapshot(fixture(), 7, 'America/New_York')
    const days = result.activity.data?.series ?? []
    expect(days.find((day) => day.date === '2026-10-13')).toMatchObject({
      captions: 0,
      votes: 0,
    })
    expect(days.find((day) => day.date === '2026-10-18')?.votes).toBe(1)
    expect(result.stats.captions.period).toBe(1)
  })

  it('includes both custom endpoints and filters popular captions by creation date', () => {
    const snapshot = fixture()
    snapshot.captions = [
      ['before', '2026-10-12T23:59:59.999Z', 100],
      ['start', '2026-10-13T00:00:00.000Z', 10],
      ['end', '2026-10-13T23:59:59.999Z', 20],
      ['after', '2026-10-14T00:00:00.000Z', 500],
    ].map(([id, created_datetime_utc, like_count]) => ({
      id: String(id),
      created_datetime_utc: String(created_datetime_utc),
      like_count: Number(like_count),
      content: 'Public caption',
      is_featured: false,
      author: 'Member aaaaaa',
      imageUrl: null,
      shares: 0,
      screenshots: 0,
    }))
    const result = summarizeSnapshot(
      snapshot,
      { startDate: '2026-10-13', endDate: '2026-10-13' },
      'UTC'
    )
    expect(result.stats.captions).toEqual({ total: 4, period: 1 })
    expect(result.stats.votes.period).toBe(1)
    expect(result.activity.data?.activeUsers).toBe(1)
    expect(result.activity.data?.series).toHaveLength(1)
    expect(result.popular.data?.map((caption) => caption.id)).toEqual([
      'end',
      'start',
    ])
    expect(result.range).toMatchObject({
      startDate: '2026-10-13',
      endDate: '2026-10-13',
      days: 1,
    })
  })

  it('returns zero counts and empty rankings for a valid date with no activity', () => {
    const result = summarizeSnapshot(
      fixture(),
      { startDate: '2026-10-01', endDate: '2026-10-01' },
      'UTC'
    )
    expect(ACTIVITY_KINDS.map((kind) => result.stats[kind].period)).toEqual([
      0, 0, 0, 0, 0,
    ])
    expect(result.activity.data?.users).toEqual([])
    expect(result.activity.data?.activeUsers).toBe(0)
    expect(result.activity.data?.series).toHaveLength(1)
    expect(result.popular.data).toEqual([])
  })

  it('rejects custom dates outside the available history', () => {
    expect(() =>
      summarizeSnapshot(
        fixture(),
        { startDate: '2026-09-19', endDate: '2026-10-19' },
        'UTC'
      )
    ).toThrow('between')
    expect(() =>
      summarizeSnapshot(
        fixture(),
        { startDate: '2026-10-19', endDate: '2026-10-20' },
        'UTC'
      )
    ).toThrow('between')
  })

  it('serves the complete imported artifact without any network request', () => {
    const fetch = vi.fn(() => {
      throw new Error('Network is unavailable')
    })
    vi.stubGlobal('fetch', fetch)
    const bundledSnapshot = loadBundledSnapshot()
    const result = readSnapshotOverview({ all: true }, 'UTC')
    for (const kind of ACTIVITY_KINDS) {
      expect(result.stats[kind].total).toBe(bundledSnapshot.totals[kind])
      expect(result.stats[kind].period).toBe(
        bundledSnapshot.events[kind].length
      )
      expect(
        result.activity.data?.series.reduce((sum, day) => sum + day[kind], 0)
      ).toBe(result.stats[kind].period)
    }
    expect(result.popular.data).toHaveLength(5)
    expect(result.activity.data?.activeUsers).toBeGreaterThan(0)
    expect(fetch).not.toHaveBeenCalled()
  })
})
