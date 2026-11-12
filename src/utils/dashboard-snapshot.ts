import type { ActivityKind, PopularCaption } from '@/types/overview'
import type { PublicOverviewSource } from '@/types/public-overview'

export type DashboardSnapshot = {
  version: 2
  source: PublicOverviewSource & { kind: 'snapshot'; exportedAt: string }
  totals: Record<ActivityKind, number>
  captions: (PopularCaption & { created_datetime_utc: string })[]
  events: Record<ActivityKind, [timestamp: string, memberId: string | null][]>
}

const kinds: ActivityKind[] = [
  'captions',
  'images',
  'votes',
  'shares',
  'screenshots',
]
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
const onlyKeys = (value: Record<string, unknown>, allowed: string[]) =>
  Object.keys(value).every((key) => allowed.includes(key)) &&
  allowed.every((key) => key in value)
const isCount = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) >= 0
const validDate = (value: unknown): value is string =>
  typeof value === 'string' && Number.isFinite(Date.parse(value))

// Reject extra fields as well as invalid values: this file is deployed publicly,
// so an export containing contacts, credentials, or raw member IDs must fail.
export function validateDashboardSnapshot(
  value: unknown
): asserts value is DashboardSnapshot {
  if (
    !isRecord(value) ||
    value.version !== 2 ||
    !onlyKeys(value, ['version', 'source', 'totals', 'captions', 'events'])
  )
    throw new Error('Invalid dashboard snapshot structure.')
  const source = value.source
  if (
    !isRecord(source) ||
    !onlyKeys(source, ['kind', 'label', 'asOf', 'exportedAt']) ||
    source.kind !== 'snapshot' ||
    typeof source.label !== 'string' ||
    !validDate(source.asOf) ||
    !validDate(source.exportedAt) ||
    Date.parse(source.asOf) > Date.parse(source.exportedAt)
  )
    throw new Error('Invalid dashboard snapshot provenance.')
  const last = Date.parse(source.asOf)
  if (
    !isRecord(value.totals) ||
    !onlyKeys(value.totals, kinds) ||
    !isRecord(value.events) ||
    !onlyKeys(value.events, kinds)
  )
    throw new Error('Invalid snapshot counts or activity types.')
  for (const kind of kinds) {
    const count = value.totals[kind]
    const events = value.events[kind]
    if (!isCount(count) || !Array.isArray(events) || count !== events.length)
      throw new Error(`Invalid ${kind} snapshot count.`)
    for (const event of events) {
      if (
        !Array.isArray(event) ||
        event.length !== 2 ||
        !validDate(event[0]) ||
        Date.parse(event[0]) > last ||
        (event[1] !== null &&
          (typeof event[1] !== 'string' || !/^[a-f0-9]{12}$/.test(event[1])))
      )
        throw new Error(`Invalid or non-anonymized ${kind} event.`)
    }
  }
  if (
    !Array.isArray(value.captions) ||
    value.captions.length > Number(value.totals.captions)
  )
    throw new Error('Invalid popular captions snapshot.')
  for (const caption of value.captions) {
    if (
      !isRecord(caption) ||
      !onlyKeys(caption, [
        'id',
        'content',
        'created_datetime_utc',
        'like_count',
        'is_featured',
        'author',
        'imageUrl',
        'shares',
        'screenshots',
      ]) ||
      typeof caption.id !== 'string' ||
      !validDate(caption.created_datetime_utc) ||
      Date.parse(caption.created_datetime_utc) > last ||
      (caption.content !== null && typeof caption.content !== 'string') ||
      !isCount(caption.like_count) ||
      typeof caption.is_featured !== 'boolean' ||
      typeof caption.author !== 'string' ||
      !/^(Member [a-f0-9]{6}|Community member)$/.test(caption.author) ||
      !isCount(caption.shares) ||
      !isCount(caption.screenshots)
    )
      throw new Error('Invalid or non-anonymized popular caption.')
    if (caption.imageUrl !== null) {
      if (typeof caption.imageUrl !== 'string')
        throw new Error('Invalid snapshot image URL.')
      const url = new URL(caption.imageUrl)
      if (
        url.protocol !== 'https:' ||
        !['images.crackd.ai', 'images.almostcrackd.ai'].includes(
          url.hostname
        ) ||
        url.username ||
        url.password ||
        url.port ||
        url.search ||
        url.hash
      )
        throw new Error('Invalid snapshot image URL.')
    }
  }
}
