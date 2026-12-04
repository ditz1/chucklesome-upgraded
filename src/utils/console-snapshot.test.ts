import { describe, expect, it } from 'vitest'
import { decodeTimes, validateConsoleSnapshot } from './console-snapshot'
import { consoleFixture, sec } from './console-snapshot.fixture'

describe('console snapshot validation', () => {
  it('accepts an anonymized snapshot and decodes delta-encoded times', () => {
    const snapshot = consoleFixture()
    expect(() => validateConsoleSnapshot(snapshot)).not.toThrow()
    expect(decodeTimes(snapshot.records.captions.t)).toEqual([
      sec('2026-09-01T00:00:00Z'),
      sec('2026-10-13T00:00:00Z'),
      sec('2026-10-19T03:30:00Z'),
    ])
  })

  it.each([
    [
      'an extra top-level field',
      (value: any) => (value.profiles = [{ email: 'a@example.com' }]),
    ],
    [
      'a raw profile UUID as a member',
      (value: any) =>
        (value.lookups.members[0] = '2f1c8a0e-1111-4111-8111-111111111111'),
    ],
    [
      'an extra field on a lookup row',
      (value: any) => (value.lookups.models[0].apiKey = 'secret'),
    ],
    [
      'prompt text on a flavor',
      (value: any) => (value.lookups.flavors[0].prompt = 'You are funny'),
    ],
    [
      'an image on another host',
      (value: any) =>
        (value.lookups.images[0][1] = 'https://evil.example/a.jpeg'),
    ],
    [
      'an image URL with a query string',
      (value: any) =>
        (value.lookups.images[0][1] =
          'https://images.crackd.ai/a/b.jpeg?token=1'),
    ],
    [
      'a URL for a non-public image slot',
      (value: any) =>
        (value.lookups.images[1] = [null, 'https://images.crackd.ai/x.jpeg']),
    ],
    [
      'an extra record column',
      (value: any) => (value.records.requests.content = [1, 2]),
    ],
    [
      'a column that is shorter than its times',
      (value: any) => value.records.captions.likes.pop(),
    ],
    [
      'a reference to a missing member',
      (value: any) => (value.records.captions.member[0] = 99),
    ],
    [
      'a record after the snapshot date',
      (value: any) => value.records.bugReports.t.push(sec('2027-01-01')),
    ],
    [
      'negative deltas (unsorted times)',
      (value: any) => (value.records.captions.t[1] = -5),
    ],
    [
      'a mismatched step-type total',
      (value: any) => value.config.stepsByType.push(1),
    ],
    [
      'a context with an unknown tag',
      (value: any) => (value.config.contexts[0].tags = [4]),
    ],
  ])('rejects %s', (_, mutate) => {
    const snapshot = consoleFixture()
    mutate(snapshot)
    expect(() => validateConsoleSnapshot(snapshot)).toThrow()
  })
})
