import { describe, expect, it } from 'vitest'
import { loadBundledSnapshot } from '@/services/snapshot-overview.service'
import { validateDashboardSnapshot } from './dashboard-snapshot'

const copy = () =>
  JSON.parse(
    JSON.stringify({
      version: 2,
      source: {
        kind: 'snapshot',
        label: 'Public teaching data',
        asOf: '2026-10-19T23:59:59.999Z',
        exportedAt: '2026-11-12T12:00:00.000Z',
      },
      totals: { captions: 1, images: 0, votes: 1, shares: 0, screenshots: 0 },
      events: {
        captions: [['2026-10-01T12:00:00.000Z', 'aaaaaaaaaaaa']],
        images: [],
        votes: [['2026-10-02T12:00:00.000Z', 'bbbbbbbbbbbb']],
        shares: [],
        screenshots: [],
      },
      captions: [
        {
          id: 'caption-id',
          content: 'Public caption',
          created_datetime_utc: '2026-10-01T12:00:00.000Z',
          author: 'Member aaaaaa',
          like_count: 5,
          is_featured: false,
          imageUrl: 'https://images.crackd.ai/image.jpg',
          shares: 0,
          screenshots: 0,
        },
      ],
    })
  )

describe('snapshot publication validation', () => {
  it('validates the actual exported dashboard artifact', () => {
    expect(() => validateDashboardSnapshot(loadBundledSnapshot())).not.toThrow()
  })

  it('rejects unexpected tables and contact fields', () => {
    const snapshot = copy()
    snapshot.profiles = [{ email: 'private@example.com' }]
    expect(() => validateDashboardSnapshot(snapshot)).toThrow('structure')
    delete snapshot.profiles
    snapshot.captions[0].email = 'private@example.com'
    expect(() => validateDashboardSnapshot(snapshot)).toThrow('popular caption')
  })

  it('rejects original profile IDs and named caption authors', () => {
    const snapshot = copy()
    snapshot.events.votes[0][1] = '11111111-1111-4111-8111-111111111111'
    expect(() => validateDashboardSnapshot(snapshot)).toThrow('non-anonymized')
    const other = copy()
    other.captions[0].author = 'A real account name'
    expect(() => validateDashboardSnapshot(other)).toThrow('non-anonymized')
  })

  it.each([
    'https://images.crackd.ai/image.jpg?token=secret',
    'http://localhost:54321/private.jpg',
    'https://unexpected.example/private.jpg',
  ])('rejects private, local, or credential-bearing image URLs: %s', (url) => {
    const snapshot = copy()
    snapshot.captions[0].imageUrl = url
    expect(() => validateDashboardSnapshot(snapshot)).toThrow('image URL')
  })

  it('rejects events and caption dates beyond the declared dataset date', () => {
    const snapshot = copy()
    snapshot.events.votes[0][0] = '2099-01-01T00:00:00.000Z'
    expect(() => validateDashboardSnapshot(snapshot)).toThrow('event')
    const other = copy()
    other.captions[0].created_datetime_utc = '2099-01-01T00:00:00.000Z'
    expect(() => validateDashboardSnapshot(other)).toThrow('caption')
  })

  it('requires complete event history matching the public database counts', () => {
    for (const count of [0, 2]) {
      const snapshot = copy()
      snapshot.totals.votes = count
      expect(() => validateDashboardSnapshot(snapshot)).toThrow('count')
    }
  })
})
