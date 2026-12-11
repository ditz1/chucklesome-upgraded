import { describe, expect, it } from 'vitest'
import {
  buildConsoleSection,
  loadBundledConsoleSnapshot,
  readSnapshotConsoleSection,
} from './console-sections.service'
import { CONSOLE_SECTION_SLUGS } from '@/utils/console-sections'
import type { ConsoleSectionDashboard } from '@/types/console-dashboard'
import {
  consoleFixture,
  PUBLIC_IMAGE_ID,
  PUBLIC_IMAGE_URL,
} from '@/utils/console-snapshot.fixture'
import { DashboardDateRangeError } from '@/utils/dashboard-date-range'

const values = (result: ConsoleSectionDashboard) =>
  Object.fromEntries(result.metrics.map((metric) => [metric.key, metric.value]))
const week = { days: 7 } as const

describe('console section dashboards', () => {
  it('anchors presets to the snapshot date and spans all record types for All dates', () => {
    const snapshot = consoleFixture()
    const recent = buildConsoleSection(snapshot, 'captions', week, 'UTC')
    expect(recent.range).toMatchObject({
      startDate: '2026-10-13',
      endDate: '2026-10-19',
      availableFrom: '2025-02-24',
      availableTo: '2026-10-19',
    })
    expect(recent.series?.points).toHaveLength(7)
    const all = buildConsoleSection(
      snapshot,
      'moderation',
      { all: true },
      'UTC'
    )
    expect(all.range.startDate).toBe('2025-02-24')
    expect(values(all).bugReports).toBe(1)
    expect(recent.source.kind).toBe('snapshot')
    expect(recent.updatedAt).toBe(snapshot.source.exportedAt)
  })

  it('rejects custom dates outside the dataset', () => {
    expect(() =>
      buildConsoleSection(
        consoleFixture(),
        'captions',
        { startDate: '2024-01-01', endDate: '2024-01-31' },
        'UTC'
      )
    ).toThrow(DashboardDateRangeError)
  })

  it('summarizes captions, including private captions only as counts', () => {
    const result = buildConsoleSection(
      consoleFixture(),
      'captions',
      week,
      'UTC'
    )
    expect(values(result)).toEqual({
      captions: 2,
      public: 50,
      creators: 2,
      requested: 1,
      likes: 4,
      alignment: 80,
    })
    expect(result.metrics[0].footer).toBe('All-time total: 3')
    expect(result.series?.points[0]).toEqual({
      date: '2026-10-13',
      public: 1,
      private: 0,
    })
    expect(result.series?.points[6]).toEqual({
      date: '2026-10-19',
      public: 0,
      private: 1,
    })
    expect(result.tables[0].rows).toEqual([
      { id: 7, flavor: 'punny', captions: 2, public: 50, likes: 4 },
    ])
  })

  it('uses the selected timezone for range boundaries and daily buckets', () => {
    const result = buildConsoleSection(
      consoleFixture(),
      'captions',
      week,
      'America/New_York'
    )
    // 2026-10-13T00:00Z is Oct 12 in New York; 2026-10-19T03:30Z is Oct 18.
    expect(values(result).captions).toBe(1)
    expect(
      result.series?.points.find((point) => point.date === '2026-10-18')
    ).toMatchObject({ private: 1 })
    expect(result.range.startISO).toBe('2026-10-13T04:00:00.000Z')
  })

  it('summarizes caption requests and lists only public images', () => {
    const result = buildConsoleSection(
      consoleFixture(),
      'caption-requests',
      week,
      'UTC'
    )
    expect(values(result)).toEqual({
      requests: 2,
      captions: 3,
      members: 2,
      images: 2,
      average: 1.5,
      empty: 1,
    })
    expect(result.series?.points[0]).toMatchObject({ requests: 1, captions: 3 })
    // Ties on request count go to the most recent requester.
    expect(result.tables[0].rows).toEqual([
      {
        id: 'bbbbbbbbbbbb',
        member: 'Member bbbbbb',
        requests: 1,
        captions: 0,
        last: '2026-10-19T03:30:00.000Z',
      },
      {
        id: 'aaaaaaaaaaaa',
        member: 'Member aaaaaa',
        requests: 1,
        captions: 3,
        last: '2026-10-13T00:00:00.000Z',
      },
    ])
    expect(result.tables[1].rows).toEqual([
      {
        id: PUBLIC_IMAGE_ID,
        image: PUBLIC_IMAGE_URL,
        requests: 1,
        captions: 3,
      },
    ])
  })

  it('summarizes public images and their categories', () => {
    const result = buildConsoleSection(consoleFixture(), 'images', week, 'UTC')
    expect(values(result)).toMatchObject({
      uploads: 1,
      common: 1,
      described: 100,
      uploaders: 1,
      categorized: 1,
      captions: 1,
    })
    expect(result.breakdowns[0].items).toEqual([{ label: 'Animals', value: 1 }])
    expect(result.tables[0].rows).toEqual([
      { id: PUBLIC_IMAGE_ID, image: PUBLIC_IMAGE_URL, captions: 1, likes: 4 },
    ])
  })

  it('withholds private study names and reports vote statistics', () => {
    const result = buildConsoleSection(consoleFixture(), 'studies', week, 'UTC')
    expect(values(result)).toEqual({
      votes: 2,
      participants: 2,
      sessions: 2,
      studies: 2,
      funny: 50,
      time: 3,
    })
    const labels = result.tables[0].rows.map((row) => row.study)
    expect(labels).toEqual(['open-study', 'Private study 4 (hidden)'])
  })

  it('summarizes the humor pipeline, prompt chains, and model responses', () => {
    const snapshot = consoleFixture()
    const humor = buildConsoleSection(snapshot, 'humor-flavors', week, 'UTC')
    expect(values(humor)).toEqual({
      flavors: 2,
      steps: 3,
      used: 1,
      captions: 2,
      responses: 2,
      themes: 1,
    })
    expect(humor.metrics[0].footer).toBe('1 created in the range')
    expect(humor.tables[1].rows).toEqual([
      { id: 7, flavor: 'punny', captions: 2 },
    ])

    const chains = buildConsoleSection(
      snapshot,
      'llm-prompt-chains',
      week,
      'UTC'
    )
    expect(values(chains)).toEqual({
      chains: 1,
      captions: 1,
      steps: 2,
      median: 44,
      empty: 0,
      flavors: 1,
    })

    const responses = buildConsoleSection(
      snapshot,
      'llm-responses',
      week,
      'UTC'
    )
    expect(values(responses)).toEqual({
      responses: 2,
      models: 2,
      providers: 2,
      median: 22,
      p90: 36.4,
      total: 44,
    })
    expect(responses.series?.keys.map((key) => key.label)).toEqual([
      'OpenAI',
      'Google',
    ])
  })

  it('includes unattributed responses in the provider share total and daily series', () => {
    const snapshot = consoleFixture()
    snapshot.records.responses.model[0] = -1
    const result = buildConsoleSection(snapshot, 'llm-responses', week, 'UTC')
    const breakdown = result.breakdowns.find(
      ({ chart }) => chart === 'provider-share'
    )!
    expect(breakdown.items).toEqual([
      { label: 'Google', value: 1, detail: '50%', seriesIndex: 1 },
      { label: 'Unknown', value: 1, detail: '50%', seriesIndex: 2 },
      { label: 'OpenAI', value: 0, detail: '0%', seriesIndex: 0 },
    ])
    expect(values(result).responses).toBe(
      breakdown.items.reduce((sum, item) => sum + item.value, 0)
    )
    expect(values(result).providers).toBe(1)
    expect(
      result.series?.points.find((point) => point.date === '2026-10-15')
        ?.provider2
    ).toBe(1)
  })

  it('summarizes communities and moderation without publishing text', () => {
    const snapshot = consoleFixture()
    const communities = buildConsoleSection(
      snapshot,
      'communities',
      week,
      'UTC'
    )
    expect(values(communities)).toMatchObject({
      communities: 1,
      contexts: 2,
      active: 1,
      tags: 1,
      tagged: 50,
    })
    expect(communities.series).toBeNull()
    const moderation = buildConsoleSection(snapshot, 'moderation', week, 'UTC')
    expect(values(moderation)).toEqual({
      bugReports: 0,
      reportedImages: 1,
      reportedCaptions: 0,
      appErrors: 0,
    })
    expect(moderation.tables[0].rows).toEqual([
      { id: 5, type: 'Reported image', created: '2026-10-18T00:00:00.000Z' },
    ])
  })

  it.each(CONSOLE_SECTION_SLUGS)(
    'builds %s from the bundled snapshot with Id as the first table column',
    (section) => {
      const result = readSnapshotConsoleSection(section, { days: 30 }, 'UTC')
      expect(result.section).toBe(section)
      expect(result.metrics.length).toBeGreaterThanOrEqual(4)
      for (const table of result.tables) {
        expect(table.columns[0]).toMatchObject({ key: 'id', label: 'Id' })
        // Member rows only ever carry the anonymized 12-character label.
        if (table.columns.some((column) => column.key === 'member'))
          for (const row of table.rows) expect(row.id).toMatch(/^[a-f0-9]{12}$/)
      }
    }
  )

  it('loads and validates the bundled snapshot once', () => {
    const snapshot = loadBundledConsoleSnapshot()
    expect(loadBundledConsoleSnapshot()).toBe(snapshot)
    expect(snapshot.source.asOf).toBe('2026-10-19T23:59:59.999Z')
  })
})
