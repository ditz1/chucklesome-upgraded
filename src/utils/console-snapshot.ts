// Bundled, anonymized data for the per-section console dashboards.
//
// This module is also imported directly by scripts/import-dashboard-snapshot.mjs
// under Node's type stripping, so it must only use erasable TypeScript syntax and
// type-only imports.
import type { PublicOverviewSource } from '@/types/public-overview'

/**
 * Record sets are stored column by column. `t` holds creation times in epoch
 * seconds, sorted ascending and delta-encoded (the first value is absolute).
 * Other columns hold non-negative integers or -1 for "none"; lookup columns
 * index into `lookups`.
 */
export const CONSOLE_RECORD_COLUMNS = {
  captions: [
    'flavor',
    'image',
    'member',
    'public',
    'likes',
    'request',
    'alignment',
  ],
  requests: ['member', 'image', 'captions'],
  uploads: ['image', 'member', 'commonUse', 'described', 'categories'],
  responses: ['model', 'seconds', 'flavor', 'stepType'],
  chains: ['responses', 'seconds', 'captions', 'flavor'],
  studyVotes: ['study', 'vote', 'input', 'member', 'session', 'ms'],
  bugReports: ['id'],
  reportedCaptions: ['id'],
  reportedImages: ['id'],
  appErrors: ['id'],
} as const

export type ConsoleRecordKind = keyof typeof CONSOLE_RECORD_COLUMNS
export type ConsoleRecordSet<K extends ConsoleRecordKind> = { t: number[] } & {
  [C in (typeof CONSOLE_RECORD_COLUMNS)[K][number]]: number[]
}

export type ConsoleFlavor = {
  id: number
  slug: string
  createdAt: number
  steps: number
}
export type ConsoleModel = { id: number; name: string; provider: string }
export type ConsoleStudy = {
  id: number
  /** null for private studies, whose names are not published. */
  label: string | null
  hidden: boolean
  captions: number
}
export type ConsoleContext = {
  community: number
  createdAt: number
  start: number | null
  end: number | null
  tags: number[]
}

export type ConsoleSnapshot = {
  version: 1
  source: PublicOverviewSource & { kind: 'snapshot'; exportedAt: string }
  lookups: {
    members: string[]
    /** [id, url] for public images; [null, null] marks a non-public image. */
    images: [string | null, string | null][]
    flavors: ConsoleFlavor[]
    models: ConsoleModel[]
    stepTypes: string[]
    studies: ConsoleStudy[]
    voteValues: string[]
    inputMethods: string[]
    categories: string[]
    communities: { id: number; name: string }[]
    tags: { id: number; name: string }[]
    themes: string[]
  }
  config: {
    captionExamples: number
    imageSets: number
    imageSetImages: number
    /** Aligned with lookups.stepTypes. */
    stepsByType: number[]
    /** Aligned with lookups.models. */
    stepsByModel: number[]
    /** Aligned with lookups.categories: current library totals. */
    categoryImages: number[]
    mix: { flavor: number; captions: number }[]
    contexts: ConsoleContext[]
  }
  records: { [K in ConsoleRecordKind]: ConsoleRecordSet<K> }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
const exactKeys = (
  value: Record<string, unknown>,
  allowed: readonly string[]
) =>
  Object.keys(value).length === allowed.length &&
  allowed.every((key) => key in value)
const isInt = (value: unknown): value is number => Number.isSafeInteger(value)
const isCount = (value: unknown): value is number => isInt(value) && value >= 0
const isText = (value: unknown, max = 200): value is string =>
  typeof value === 'string' && value.length <= max
const validDate = (value: unknown): value is string =>
  typeof value === 'string' && Number.isFinite(Date.parse(value))
const MEMBER_ID = /^[a-f0-9]{12}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const PUBLIC_IMAGE_HOSTS = ['images.crackd.ai', 'images.almostcrackd.ai']

export function isPublicImageUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return (
      url.protocol === 'https:' &&
      PUBLIC_IMAGE_HOSTS.includes(url.hostname) &&
      !url.username &&
      !url.password &&
      !url.port &&
      !url.search &&
      !url.hash
    )
  } catch {
    return false
  }
}

type FieldType =
  | 'int'
  | 'count'
  | 'text'
  | 'bool'
  | 'nullableText'
  | 'nullableInt'
  | 'counts'
function checkObjects(
  value: unknown,
  fields: Record<string, FieldType>,
  name: string
) {
  if (!Array.isArray(value)) throw new Error(`Invalid console ${name}.`)
  const keys = Object.keys(fields)
  for (const item of value) {
    if (!isRecord(item) || !exactKeys(item, keys))
      throw new Error(`Invalid or unexpected console ${name} fields.`)
    for (const [key, type] of Object.entries(fields)) {
      const field = item[key]
      const ok =
        type === 'int'
          ? isInt(field)
          : type === 'count'
            ? isCount(field)
            : type === 'text'
              ? isText(field)
              : type === 'bool'
                ? typeof field === 'boolean'
                : type === 'nullableText'
                  ? field === null || isText(field)
                  : type === 'nullableInt'
                    ? field === null || isInt(field)
                    : Array.isArray(field) && field.every(isCount)
      if (!ok) throw new Error(`Invalid console ${name} ${key}.`)
    }
  }
}
function checkTexts(value: unknown, name: string): asserts value is string[] {
  if (!Array.isArray(value) || !value.every((item) => isText(item)))
    throw new Error(`Invalid console ${name}.`)
}
function checkCounts(value: unknown, length: number, name: string) {
  if (!Array.isArray(value) || value.length !== length || !value.every(isCount))
    throw new Error(`Invalid console ${name}.`)
}

/** Expand a delta-encoded time column into absolute epoch seconds. */
export function decodeTimes(deltas: number[]): number[] {
  const times = new Array<number>(deltas.length)
  let current = 0
  for (let index = 0; index < deltas.length; index++) {
    current += deltas[index]
    times[index] = current
  }
  return times
}

// The file is deployed publicly. Reject unknown fields as well as invalid
// values, so an export that adds contacts, prompts, or raw member IDs fails.
export function validateConsoleSnapshot(
  value: unknown
): asserts value is ConsoleSnapshot {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    !exactKeys(value, ['version', 'source', 'lookups', 'config', 'records'])
  )
    throw new Error('Invalid console snapshot structure.')
  const source = value.source
  if (
    !isRecord(source) ||
    !exactKeys(source, ['kind', 'label', 'asOf', 'exportedAt']) ||
    source.kind !== 'snapshot' ||
    !isText(source.label) ||
    !validDate(source.asOf) ||
    !validDate(source.exportedAt) ||
    Date.parse(source.asOf) > Date.parse(source.exportedAt)
  )
    throw new Error('Invalid console snapshot provenance.')
  const lastSecond = Math.floor(Date.parse(source.asOf) / 1000)

  const lookups = value.lookups
  if (
    !isRecord(lookups) ||
    !exactKeys(lookups, [
      'members',
      'images',
      'flavors',
      'models',
      'stepTypes',
      'studies',
      'voteValues',
      'inputMethods',
      'categories',
      'communities',
      'tags',
      'themes',
    ])
  )
    throw new Error('Invalid console snapshot lookups.')
  if (
    !Array.isArray(lookups.members) ||
    !lookups.members.every(
      (member) => typeof member === 'string' && MEMBER_ID.test(member)
    )
  )
    throw new Error('Console snapshot members must be anonymized.')
  if (!Array.isArray(lookups.images))
    throw new Error('Invalid console snapshot images.')
  for (const image of lookups.images) {
    if (!Array.isArray(image) || image.length !== 2)
      throw new Error('Invalid console snapshot image.')
    const [id, url] = image
    if (id === null && url === null) continue
    if (
      typeof id !== 'string' ||
      !UUID.test(id) ||
      typeof url !== 'string' ||
      !isPublicImageUrl(url)
    )
      throw new Error('Invalid console snapshot image URL.')
  }
  checkObjects(
    lookups.flavors,
    { id: 'int', slug: 'text', createdAt: 'count', steps: 'count' },
    'flavors'
  )
  checkObjects(
    lookups.models,
    { id: 'int', name: 'text', provider: 'text' },
    'models'
  )
  checkObjects(
    lookups.studies,
    { id: 'int', label: 'nullableText', hidden: 'bool', captions: 'count' },
    'studies'
  )
  checkObjects(lookups.communities, { id: 'int', name: 'text' }, 'communities')
  checkObjects(lookups.tags, { id: 'int', name: 'text' }, 'tags')
  for (const name of [
    'stepTypes',
    'voteValues',
    'inputMethods',
    'categories',
    'themes',
  ] as const)
    checkTexts(lookups[name], name)

  const config = value.config
  if (
    !isRecord(config) ||
    !exactKeys(config, [
      'captionExamples',
      'imageSets',
      'imageSetImages',
      'stepsByType',
      'stepsByModel',
      'categoryImages',
      'mix',
      'contexts',
    ]) ||
    !isCount(config.captionExamples) ||
    !isCount(config.imageSets) ||
    !isCount(config.imageSetImages)
  )
    throw new Error('Invalid console snapshot configuration.')
  checkCounts(
    config.stepsByType,
    (lookups.stepTypes as string[]).length,
    'step types'
  )
  checkCounts(
    config.stepsByModel,
    (lookups.models as unknown[]).length,
    'step models'
  )
  checkCounts(
    config.categoryImages,
    (lookups.categories as string[]).length,
    'category totals'
  )
  checkObjects(config.mix, { flavor: 'count', captions: 'count' }, 'humor mix')
  checkObjects(
    config.contexts,
    {
      community: 'count',
      createdAt: 'count',
      start: 'nullableInt',
      end: 'nullableInt',
      tags: 'counts',
    },
    'community contexts'
  )
  const flavorCount = (lookups.flavors as unknown[]).length
  for (const mix of config.mix as { flavor: number }[])
    if (mix.flavor >= flavorCount)
      throw new Error('Invalid console humor mix flavor.')
  for (const context of config.contexts as ConsoleContext[])
    if (
      context.community >= (lookups.communities as unknown[]).length ||
      context.tags.some((tag) => tag >= (lookups.tags as unknown[]).length)
    )
      throw new Error('Invalid console community context.')

  const records = value.records
  if (
    !isRecord(records) ||
    !exactKeys(records, Object.keys(CONSOLE_RECORD_COLUMNS))
  )
    throw new Error('Invalid console snapshot record sets.')
  const lookupSizes: Record<string, number> = {
    member: (lookups.members as unknown[]).length,
    image: (lookups.images as unknown[]).length,
    flavor: flavorCount,
    model: (lookups.models as unknown[]).length,
    stepType: (lookups.stepTypes as unknown[]).length,
    study: (lookups.studies as unknown[]).length,
    vote: (lookups.voteValues as unknown[]).length,
    input: (lookups.inputMethods as unknown[]).length,
  }
  for (const [kind, columns] of Object.entries(CONSOLE_RECORD_COLUMNS)) {
    const set = records[kind]
    if (!isRecord(set) || !exactKeys(set, ['t', ...columns]))
      throw new Error(`Invalid console ${kind} records.`)
    const times = set.t
    if (!Array.isArray(times) || !times.every(isCount))
      throw new Error(`Invalid console ${kind} times.`)
    const absolute = decodeTimes(times as number[])
    if (absolute.length && absolute[absolute.length - 1] > lastSecond)
      throw new Error(`Console ${kind} records extend past the snapshot date.`)
    for (const column of columns) {
      const values = set[column]
      if (
        !Array.isArray(values) ||
        values.length !== times.length ||
        !values.every((item) => isInt(item) && item >= -1)
      )
        throw new Error(`Invalid console ${kind} ${column} column.`)
      const size = lookupSizes[column]
      if (size !== undefined && values.some((item: number) => item >= size))
        throw new Error(`Console ${kind} ${column} refers to a missing entry.`)
    }
  }
}
