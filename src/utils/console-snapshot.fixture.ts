// Test fixture: a tiny console snapshot with hand-checkable numbers.
import type {
  ConsoleRecordKind,
  ConsoleRecordSet,
  ConsoleSnapshot,
} from '@/utils/console-snapshot'
import { CONSOLE_RECORD_COLUMNS } from '@/utils/console-snapshot'

export const sec = (iso: string) => Math.floor(Date.parse(iso) / 1000)
export const PUBLIC_IMAGE_ID = '11111111-1111-4111-8111-111111111111'
export const PUBLIC_IMAGE_URL = 'https://images.crackd.ai/a/b.jpeg'

export function recordSet<K extends ConsoleRecordKind>(
  kind: K,
  rows: Record<string, string | number>[]
): ConsoleRecordSet<K> {
  const at = (row: Record<string, string | number>) => sec(String(row.at))
  const sorted = [...rows].sort((a, b) => at(a) - at(b))
  const times = sorted.map(at)
  const set: Record<string, number[]> = {
    t: times.map((value, index) => (index ? value - times[index - 1] : value)),
  }
  for (const column of CONSOLE_RECORD_COLUMNS[kind])
    set[column] = sorted.map((row) => Number(row[column]))
  return set as ConsoleRecordSet<K>
}

export function consoleFixture(): ConsoleSnapshot {
  return {
    version: 1,
    source: {
      kind: 'snapshot',
      label: 'Anonymized teaching data',
      asOf: '2026-10-19T23:59:59.999Z',
      exportedAt: '2026-11-11T20:32:00.000Z',
    },
    lookups: {
      members: ['aaaaaaaaaaaa', 'bbbbbbbbbbbb'],
      images: [
        [PUBLIC_IMAGE_ID, PUBLIC_IMAGE_URL],
        [null, null],
      ],
      flavors: [
        {
          id: 7,
          slug: 'punny',
          createdAt: sec('2026-10-18T12:00:00Z'),
          steps: 2,
        },
        {
          id: 9,
          slug: 'dry-wit',
          createdAt: sec('2025-01-01T00:00:00Z'),
          steps: 1,
        },
      ],
      models: [
        { id: 1, name: 'GPT-4o', provider: 'OpenAI' },
        { id: 2, name: 'Gemini 2.5 Flash', provider: 'Google' },
      ],
      stepTypes: ['general', 'image-description'],
      studies: [
        { id: 3, label: 'open-study', hidden: false, captions: 5 },
        { id: 4, label: null, hidden: true, captions: 2 },
      ],
      voteValues: ['not funny at all', 'funny', 'very funny'],
      inputMethods: ['button'],
      categories: ['Animals', 'Art'],
      communities: [{ id: 2, name: 'Columbia' }],
      tags: [{ id: 1, name: 'Dining & Food' }],
      themes: ['default'],
    },
    config: {
      captionExamples: 3,
      imageSets: 1,
      imageSetImages: 4,
      stepsByType: [2, 1],
      stepsByModel: [2, 1],
      categoryImages: [5, 0],
      mix: [{ flavor: 0, captions: 2 }],
      contexts: [
        {
          community: 0,
          createdAt: sec('2026-10-18T00:00:00Z'),
          start: null,
          end: null,
          tags: [0],
        },
        {
          community: 0,
          createdAt: sec('2026-01-01T00:00:00Z'),
          start: null,
          end: sec('2026-01-31T00:00:00Z'),
          tags: [],
        },
      ],
    },
    records: {
      captions: recordSet('captions', [
        {
          at: '2026-10-13T00:00:00Z',
          flavor: 0,
          image: 0,
          member: 0,
          public: 1,
          likes: 4,
          request: 1,
          alignment: 80,
        },
        {
          at: '2026-10-19T03:30:00Z',
          flavor: 0,
          image: 1,
          member: 1,
          public: 0,
          likes: 0,
          request: 0,
          alignment: -1,
        },
        {
          at: '2026-09-01T00:00:00Z',
          flavor: 1,
          image: 0,
          member: 0,
          public: 1,
          likes: 10,
          request: 0,
          alignment: -1,
        },
      ]),
      requests: recordSet('requests', [
        { at: '2026-10-13T00:00:00Z', member: 0, image: 0, captions: 3 },
        { at: '2026-10-19T03:30:00Z', member: 1, image: 1, captions: 0 },
      ]),
      uploads: recordSet('uploads', [
        {
          at: '2026-10-14T00:00:00Z',
          image: 0,
          member: 0,
          commonUse: 1,
          described: 1,
          categories: 0b01,
        },
      ]),
      responses: recordSet('responses', [
        {
          at: '2026-10-15T00:00:00Z',
          model: 0,
          seconds: 4,
          flavor: 0,
          stepType: 0,
        },
        {
          at: '2026-10-16T00:00:00Z',
          model: 1,
          seconds: 40,
          flavor: 0,
          stepType: -1,
        },
      ]),
      chains: recordSet('chains', [
        {
          at: '2026-10-15T00:00:00Z',
          responses: 2,
          seconds: 44,
          captions: 1,
          flavor: 0,
        },
      ]),
      studyVotes: recordSet('studyVotes', [
        {
          at: '2026-10-17T00:00:00Z',
          study: 0,
          vote: 1,
          input: 0,
          member: 0,
          session: 0,
          ms: 2000,
        },
        {
          at: '2026-10-17T01:00:00Z',
          study: 1,
          vote: 0,
          input: 0,
          member: 1,
          session: 1,
          ms: 4000,
        },
      ]),
      bugReports: recordSet('bugReports', [
        { at: '2025-02-24T10:00:00Z', id: 1 },
      ]),
      reportedCaptions: recordSet('reportedCaptions', []),
      reportedImages: recordSet('reportedImages', [
        { at: '2026-10-18T00:00:00Z', id: 5 },
      ]),
      appErrors: recordSet('appErrors', []),
    },
  }
}
