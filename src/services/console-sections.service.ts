import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import type {
  ConsoleSectionDashboard,
  SectionBreakdown,
  SectionMetric,
  SectionSeries,
  SectionTable,
} from '@/types/console-dashboard'
import type { OverviewDays } from '@/types/overview'
import type { PublicOverviewSource } from '@/types/public-overview'
import type { ConsoleSectionSlug } from '@/utils/console-sections'
import type {
  ConsoleRecordKind,
  ConsoleSnapshot,
} from '@/utils/console-snapshot'
import {
  CONSOLE_RECORD_COLUMNS,
  decodeTimes,
  validateConsoleSnapshot,
} from '@/utils/console-snapshot'
import {
  addCalendarDays,
  resolveDateRange,
  startOfDate,
} from '@/utils/dashboard-date-range'
import type {
  DashboardDateRange,
  DashboardDateSelection,
} from '@/utils/dashboard-date-range'

// ---------------------------------------------------------------------------
// Snapshot loading

let cachedSnapshot: ConsoleSnapshot | null = null
export function loadBundledConsoleSnapshot(): ConsoleSnapshot {
  if (!cachedSnapshot) {
    const compressed = readFileSync(
      join(process.cwd(), 'src/data/chucklesome-console-snapshot.json.gz')
    )
    const value: unknown = JSON.parse(gunzipSync(compressed).toString('utf8'))
    validateConsoleSnapshot(value)
    cachedSnapshot = value
  }
  return cachedSnapshot
}

// Decoded time columns are reused across requests for the same snapshot.
const decoded = new WeakMap<
  ConsoleSnapshot,
  { times: Record<ConsoleRecordKind, number[]>; first: number }
>()
function prepare(snapshot: ConsoleSnapshot) {
  let prepared = decoded.get(snapshot)
  if (!prepared) {
    const times = Object.fromEntries(
      (Object.keys(CONSOLE_RECORD_COLUMNS) as ConsoleRecordKind[]).map(
        (kind) => [kind, decodeTimes(snapshot.records[kind].t)]
      )
    ) as Record<ConsoleRecordKind, number[]>
    let first = Math.floor(Date.parse(snapshot.source.asOf) / 1000)
    for (const values of Object.values(times))
      if (values.length && values[0] < first) first = values[0]
    prepared = { times, first }
    decoded.set(snapshot, prepared)
  }
  return prepared
}

// ---------------------------------------------------------------------------
// Shared helpers

type Context = {
  snapshot: ConsoleSnapshot
  times: Record<ConsoleRecordKind, number[]>
  range: DashboardDateRange
  startMs: number
  endMs: number
  days: { date: string; start: number }[]
}

/** First index whose time (in ms) is at or after `ms`. Times are ascending. */
function lowerBound(times: number[], ms: number) {
  let low = 0
  let high = times.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (times[middle] * 1000 < ms) low = middle + 1
    else high = middle
  }
  return low
}
/** Index range [from, to) of records created inside the selected range. */
function within(context: Context, kind: ConsoleRecordKind) {
  const times = context.times[kind]
  return {
    from: lowerBound(times, context.startMs),
    to: lowerBound(times, context.endMs + 1),
  }
}

/** Daily counts in the selected timezone; `keysFor` names the series a record adds to. */
function dailySeries(
  context: Context,
  kind: ConsoleRecordKind,
  keys: string[],
  keysFor: (index: number) => string | string[] | null
) {
  const points = context.days.map(({ date }) => {
    const point: { date: string } & Record<string, number | string> = { date }
    for (const key of keys) point[key] = 0
    return point
  })
  const { from, to } = within(context, kind)
  const times = context.times[kind]
  let day = 0
  for (let index = from; index < to; index++) {
    const ms = times[index] * 1000
    while (day + 1 < context.days.length && context.days[day + 1].start <= ms)
      day++
    const add = keysFor(index)
    if (add === null) continue
    for (const key of Array.isArray(add) ? add : [add])
      if (key in points[day]) (points[day][key] as number) += 1
  }
  return points
}

const share = (part: number, whole: number) =>
  whole > 0 ? (part / whole) * 100 : null
const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : null)
const fmt = (value: number) => value.toLocaleString('en-US')
const pct = (part: number, whole: number) => {
  const value = share(part, whole)
  return value === null
    ? '—'
    : `${value.toLocaleString('en-US', { maximumFractionDigits: 1 })}%`
}
function quantile(values: number[], q: number): number | null {
  if (!values.length) return null
  const sorted = Float64Array.from(values).sort()
  const position = (sorted.length - 1) * q
  const low = Math.floor(position)
  const high = Math.ceil(position)
  return sorted[low] + (sorted[high] - sorted[low]) * (position - low)
}
function humanSeconds(value: number | null) {
  if (value === null) return '—'
  if (value >= 3600)
    return `${(value / 3600).toLocaleString('en-US', { maximumFractionDigits: 1 })} h`
  if (value >= 60)
    return `${(value / 60).toLocaleString('en-US', { maximumFractionDigits: 1 })} min`
  return `${value.toLocaleString('en-US', { maximumFractionDigits: 1 })} s`
}
function increment<K>(map: Map<K, number>, key: K, by = 1) {
  map.set(key, (map.get(key) ?? 0) + by)
}
function bucketed(
  values: Iterable<number>,
  buckets: { label: string; min: number; max: number }[]
) {
  const counts = buckets.map(() => 0)
  for (const value of values) {
    const bucket = buckets.findIndex(
      (item) => value >= item.min && value <= item.max
    )
    if (bucket !== -1) counts[bucket] += 1
  }
  return buckets.map((bucket, index) => ({
    label: bucket.label,
    value: counts[index],
  }))
}
const memberName = (id: string) => `Member ${id.slice(0, 6)}`
const flavorSlug = (snapshot: ConsoleSnapshot, index: number) =>
  snapshot.lookups.flavors[index]?.slug ?? 'Unknown flavor'
const isoSeconds = (seconds: number) => new Date(seconds * 1000).toISOString()
const metric = (
  key: string,
  label: string,
  value: number | null,
  footer: string,
  icon: SectionMetric['icon'],
  format: SectionMetric['format'] = 'number'
): SectionMetric => ({ key, label, value, footer, icon, format })

type SectionContent = Omit<
  ConsoleSectionDashboard,
  'section' | 'range' | 'updatedAt' | 'source'
>

// ---------------------------------------------------------------------------
// Sections

function captionsSection(context: Context): SectionContent {
  const { snapshot } = context
  const set = snapshot.records.captions
  const { from, to } = within(context, 'captions')
  let total = 0
  let publicCount = 0
  let requested = 0
  let likes = 0
  let alignmentSum = 0
  let alignmentCount = 0
  const creators = new Set<number>()
  const publicLikes: number[] = []
  const flavors = new Map<
    number,
    { captions: number; public: number; likes: number }
  >()
  for (let index = from; index < to; index++) {
    total++
    const isPublic = set.public[index] === 1
    if (isPublic) {
      publicCount++
      likes += set.likes[index]
      publicLikes.push(set.likes[index])
    }
    if (set.request[index] === 1) requested++
    if (set.member[index] !== -1) creators.add(set.member[index])
    if (set.alignment[index] !== -1) {
      alignmentSum += set.alignment[index]
      alignmentCount++
    }
    const flavor = set.flavor[index]
    if (flavor !== -1) {
      const entry = flavors.get(flavor) ?? { captions: 0, public: 0, likes: 0 }
      entry.captions++
      if (isPublic) {
        entry.public++
        entry.likes += set.likes[index]
      }
      flavors.set(flavor, entry)
    }
  }
  const ranked = [...flavors.entries()].sort(
    (a, b) => b[1].captions - a[1].captions || a[0] - b[0]
  )
  return {
    metrics: [
      metric(
        'captions',
        'Captions created',
        total,
        `All-time total: ${fmt(set.t.length)}`,
        'captions'
      ),
      metric(
        'public',
        'Public share',
        share(publicCount, total),
        `${fmt(publicCount)} public captions`,
        'percent',
        'percent'
      ),
      metric(
        'creators',
        'Caption creators',
        creators.size,
        'Members with captions in range',
        'users'
      ),
      metric(
        'requested',
        'From caption requests',
        requested,
        `${pct(requested, total)} of captions`,
        'sparkles'
      ),
      metric(
        'likes',
        'Avg likes per public caption',
        ratio(likes, publicCount),
        `${fmt(likes)} likes on public captions`,
        'heart',
        'decimal'
      ),
      metric(
        'alignment',
        'Image alignment score',
        alignmentCount ? alignmentSum / alignmentCount : null,
        `${fmt(alignmentCount)} scored captions`,
        'activity',
        'percent'
      ),
    ],
    series: {
      title: 'Captions created',
      description: 'Daily captions by visibility.',
      keys: [
        { key: 'public', label: 'Public' },
        { key: 'private', label: 'Private' },
      ],
      points: dailySeries(
        context,
        'captions',
        ['public', 'private'],
        (index) => (set.public[index] === 1 ? 'public' : 'private')
      ),
    },
    breakdowns: [
      {
        title: 'Top humor flavors',
        description: 'Captions created in the range, by humor flavor.',
        items: ranked.slice(0, 8).map(([flavor, entry]) => ({
          label: flavorSlug(snapshot, flavor),
          value: entry.captions,
          detail: `${pct(entry.public, entry.captions)} public`,
        })),
        empty: 'No flavor-generated captions in this range.',
      },
      {
        title: 'Likes on public captions',
        description: 'Public captions created in the range, by like count.',
        items: bucketed(publicLikes, [
          { label: 'No likes', min: 0, max: 0 },
          { label: '1–4 likes', min: 1, max: 4 },
          { label: '5–19 likes', min: 5, max: 19 },
          { label: '20+ likes', min: 20, max: Infinity },
        ]),
        empty: 'No public captions in this range.',
      },
    ],
    tables: [
      {
        title: 'Humor flavors by captions',
        description:
          'The ten flavors that produced the most captions in the range.',
        columns: [
          { key: 'id', label: 'Id', format: 'id' },
          { key: 'flavor', label: 'Flavor', format: 'text' },
          {
            key: 'captions',
            label: 'Captions',
            format: 'number',
            align: 'right',
          },
          { key: 'public', label: 'Public', format: 'percent', align: 'right' },
          {
            key: 'likes',
            label: 'Avg likes',
            format: 'decimal',
            align: 'right',
          },
        ],
        rows: ranked.slice(0, 10).map(([flavor, entry]) => ({
          id: snapshot.lookups.flavors[flavor].id,
          flavor: flavorSlug(snapshot, flavor),
          captions: entry.captions,
          public: share(entry.public, entry.captions),
          likes: ratio(entry.likes, entry.public),
        })),
        empty: 'No flavor-generated captions in this range.',
      },
    ],
    notes: [
      'Private captions are counted here but never shown. Caption text appears only on the overview, for public captions.',
      `${fmt(snapshot.config.captionExamples)} caption examples are configured to guide generation.`,
    ],
  }
}

function captionRequestsSection(
  context: Context,
  timeZone: string
): SectionContent {
  const { snapshot } = context
  const set = snapshot.records.requests
  const times = context.times.requests
  const { from, to } = within(context, 'requests')
  let captions = 0
  let empty = 0
  const perRequest: number[] = []
  const members = new Map<
    number,
    { requests: number; captions: number; last: number }
  >()
  const images = new Map<number, { requests: number; captions: number }>()
  const weekdays = new Map<string, number>()
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'long',
  })
  for (let index = from; index < to; index++) {
    const produced = set.captions[index]
    captions += produced
    perRequest.push(produced)
    if (produced === 0) empty++
    increment(weekdays, weekday.format(times[index] * 1000))
    const member = set.member[index]
    if (member !== -1) {
      const entry = members.get(member) ?? { requests: 0, captions: 0, last: 0 }
      entry.requests++
      entry.captions += produced
      entry.last = Math.max(entry.last, times[index])
      members.set(member, entry)
    }
    const image = set.image[index]
    if (image !== -1) {
      const entry = images.get(image) ?? { requests: 0, captions: 0 }
      entry.requests++
      entry.captions += produced
      images.set(image, entry)
    }
  }
  const total = to - from
  const publicImages = [...images.keys()].filter(
    (image) => snapshot.lookups.images[image][0] !== null
  )
  const days = [
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
    'Sunday',
  ]
  return {
    metrics: [
      metric(
        'requests',
        'Caption requests',
        total,
        `All-time total: ${fmt(set.t.length)}`,
        'requests'
      ),
      metric(
        'captions',
        'Captions returned',
        captions,
        `From requests made in the range`,
        'captions'
      ),
      metric(
        'members',
        'Requesting members',
        members.size,
        'Members who requested captions',
        'users'
      ),
      metric(
        'images',
        'Images requested',
        images.size,
        `${fmt(publicImages.length)} of them public`,
        'images'
      ),
      metric(
        'average',
        'Captions per request',
        ratio(captions, total),
        'Average across requests in range',
        'layers',
        'decimal'
      ),
      metric(
        'empty',
        'Requests with no captions',
        empty,
        `${pct(empty, total)} of requests`,
        'alert'
      ),
    ],
    series: {
      title: 'Requests and returned captions',
      description: 'Daily caption requests and the captions they produced.',
      keys: [
        { key: 'requests', label: 'Requests' },
        { key: 'captions', label: 'Captions' },
      ],
      points: (() => {
        const points = dailySeries(
          context,
          'requests',
          ['requests', 'captions'],
          () => 'requests'
        )
        // Captions are weighted per request, so add them in a second pass.
        let day = 0
        for (let index = from; index < to; index++) {
          const ms = times[index] * 1000
          while (
            day + 1 < context.days.length &&
            context.days[day + 1].start <= ms
          )
            day++
          ;(points[day].captions as number) += set.captions[index]
        }
        return points
      })(),
    },
    breakdowns: [
      {
        title: 'Captions per request',
        description: 'How many captions each request in the range returned.',
        items: bucketed(perRequest, [
          { label: 'None', min: 0, max: 0 },
          { label: '1–4', min: 1, max: 4 },
          { label: '5–9', min: 5, max: 9 },
          { label: '10–19', min: 10, max: 19 },
          { label: '20+', min: 20, max: Infinity },
        ]),
        empty: 'No caption requests in this range.',
      },
      {
        title: 'Busiest weekdays',
        description: `Requests by weekday in ${timeZone}.`,
        items: total
          ? days.map((day) => ({ label: day, value: weekdays.get(day) ?? 0 }))
          : [],
        empty: 'No caption requests in this range.',
      },
    ],
    tables: [
      {
        title: 'Top requesting members',
        description:
          'Anonymized members with the most caption requests in the range.',
        columns: [
          { key: 'id', label: 'Id', format: 'id' },
          { key: 'member', label: 'Member', format: 'text' },
          {
            key: 'requests',
            label: 'Requests',
            format: 'number',
            align: 'right',
          },
          {
            key: 'captions',
            label: 'Captions',
            format: 'number',
            align: 'right',
          },
          {
            key: 'last',
            label: 'Last request',
            format: 'datetime',
            align: 'right',
          },
        ],
        rows: [...members.entries()]
          .sort(
            (a, b) => b[1].requests - a[1].requests || b[1].last - a[1].last
          )
          .slice(0, 10)
          .map(([member, entry]) => {
            const id = snapshot.lookups.members[member]
            return {
              id,
              member: memberName(id),
              requests: entry.requests,
              captions: entry.captions,
              last: isoSeconds(entry.last),
            }
          }),
        empty: 'No caption requests in this range.',
      },
      {
        title: 'Most requested public images',
        description:
          'Public images that received the most caption requests in the range.',
        columns: [
          { key: 'id', label: 'Id', format: 'id' },
          { key: 'image', label: 'Image', format: 'image' },
          {
            key: 'requests',
            label: 'Requests',
            format: 'number',
            align: 'right',
          },
          {
            key: 'captions',
            label: 'Captions',
            format: 'number',
            align: 'right',
          },
        ],
        rows: publicImages
          .map((image) => [image, images.get(image)!] as const)
          .sort(
            (a, b) =>
              b[1].requests - a[1].requests || b[1].captions - a[1].captions
          )
          .slice(0, 8)
          .map(([image, entry]) => ({
            id: snapshot.lookups.images[image][0],
            image: snapshot.lookups.images[image][1],
            requests: entry.requests,
            captions: entry.captions,
          })),
        empty: 'No requests for public images in this range.',
      },
    ],
    notes: [
      'Caption generation job queues are not readable anonymously, so job status is not shown.',
    ],
  }
}

function imagesSection(context: Context): SectionContent {
  const { snapshot } = context
  const set = snapshot.records.uploads
  const { from, to } = within(context, 'uploads')
  let commonUse = 0
  let described = 0
  let categorized = 0
  const uploaders = new Set<number>()
  const categoryCounts = snapshot.lookups.categories.map(() => 0)
  for (let index = from; index < to; index++) {
    if (set.commonUse[index] === 1) commonUse++
    if (set.described[index] === 1) described++
    if (set.member[index] !== -1) uploaders.add(set.member[index])
    const flags = set.categories[index]
    if (flags > 0) categorized++
    for (let bit = 0; bit < Math.min(30, categoryCounts.length); bit++)
      if (flags & (1 << bit)) categoryCounts[bit]++
  }
  const total = to - from
  const captions = snapshot.records.captions
  const captionRange = within(context, 'captions')
  const captioned = new Map<number, { captions: number; likes: number }>()
  for (let index = captionRange.from; index < captionRange.to; index++) {
    const image = captions.image[index]
    if (image === -1 || snapshot.lookups.images[image][0] === null) continue
    const entry = captioned.get(image) ?? { captions: 0, likes: 0 }
    entry.captions++
    entry.likes += captions.likes[index]
    captioned.set(image, entry)
  }
  const captionsOnPublic = [...captioned.values()].reduce(
    (sum, entry) => sum + entry.captions,
    0
  )
  const categoryItems = (counts: number[]) =>
    snapshot.lookups.categories
      .map((label, index) => ({ label, value: counts[index] }))
      .filter((item) => item.value > 0)
      .sort((a, b) => b.value - a.value)
  return {
    metrics: [
      metric(
        'uploads',
        'Public images added',
        total,
        `All-time total: ${fmt(set.t.length)}`,
        'images'
      ),
      metric(
        'common',
        'Common-use images',
        commonUse,
        `${pct(commonUse, total)} of images added`,
        'layers'
      ),
      metric(
        'described',
        'AI-described',
        share(described, total),
        `${fmt(described)} images with a description`,
        'sparkles',
        'percent'
      ),
      metric(
        'uploaders',
        'Uploaders',
        uploaders.size,
        'Members who added public images',
        'users'
      ),
      metric(
        'categorized',
        'Categorized',
        categorized,
        `${pct(categorized, total)} have a common-use category`,
        'tag'
      ),
      metric(
        'captions',
        'Captions on public images',
        captionsOnPublic,
        `Across ${fmt(captioned.size)} public images`,
        'captions'
      ),
    ],
    series: {
      title: 'Images added',
      description:
        'Daily public images, with common-use images shown separately.',
      keys: [
        { key: 'uploads', label: 'All public' },
        { key: 'commonUse', label: 'Common-use' },
      ],
      points: dailySeries(
        context,
        'uploads',
        ['uploads', 'commonUse'],
        (index) =>
          set.commonUse[index] === 1 ? ['uploads', 'commonUse'] : 'uploads'
      ),
    },
    breakdowns: [
      {
        title: 'Categories of images added',
        description:
          'Common-use categories of public images added in the range.',
        items: categoryItems(categoryCounts),
        empty: 'No categorized images were added in this range.',
      },
      {
        title: 'Category library',
        description: 'All images in each common-use category (all dates).',
        items: categoryItems(snapshot.config.categoryImages),
        empty: 'No common-use categories are configured.',
      },
    ],
    tables: [
      {
        title: 'Most captioned public images',
        description:
          'Public images with the most captions created in the range.',
        columns: [
          { key: 'id', label: 'Id', format: 'id' },
          { key: 'image', label: 'Image', format: 'image' },
          {
            key: 'captions',
            label: 'Captions',
            format: 'number',
            align: 'right',
          },
          { key: 'likes', label: 'Likes', format: 'number', align: 'right' },
        ],
        rows: [...captioned.entries()]
          .sort(
            (a, b) => b[1].captions - a[1].captions || b[1].likes - a[1].likes
          )
          .slice(0, 8)
          .map(([image, entry]) => ({
            id: snapshot.lookups.images[image][0],
            image: snapshot.lookups.images[image][1],
            captions: entry.captions,
            likes: entry.likes,
          })),
        empty: 'No captions on public images in this range.',
      },
    ],
    notes: [
      'Only public images are readable anonymously; private uploads are not included.',
    ],
  }
}

function communitiesSection(context: Context): SectionContent {
  const { snapshot } = context
  const { contexts } = snapshot.config
  const asOf = Math.floor(Date.parse(snapshot.source.asOf) / 1000)
  const isActive = (item: (typeof contexts)[number]) =>
    (item.start === null || item.start <= asOf) &&
    (item.end === null || item.end >= asOf)
  const created = contexts.filter(
    (item) =>
      item.createdAt * 1000 >= context.startMs &&
      item.createdAt * 1000 <= context.endMs
  ).length
  const perCommunity = snapshot.lookups.communities.map(() => ({
    contexts: 0,
    active: 0,
    tagged: 0,
    tags: new Set<number>(),
  }))
  const tagUse = snapshot.lookups.tags.map(() => 0)
  let tagged = 0
  let tagLinks = 0
  for (const item of contexts) {
    const entry = perCommunity[item.community]
    entry.contexts++
    if (isActive(item)) entry.active++
    if (item.tags.length) {
      tagged++
      entry.tagged++
    }
    tagLinks += item.tags.length
    for (const tag of item.tags) {
      tagUse[tag]++
      entry.tags.add(tag)
    }
  }
  const active = contexts.filter(isActive).length
  const asOfLabel = new Date(snapshot.source.asOf).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
  return {
    metrics: [
      metric(
        'communities',
        'Communities',
        snapshot.lookups.communities.length,
        `${fmt(perCommunity.filter((item) => item.contexts).length)} with contexts`,
        'users'
      ),
      metric(
        'contexts',
        'Community contexts',
        contexts.length,
        `${fmt(created)} created in the range`,
        'layers'
      ),
      metric(
        'active',
        'Active contexts',
        active,
        `Within their dates on ${asOfLabel}`,
        'activity'
      ),
      metric(
        'tags',
        'Context tags',
        snapshot.lookups.tags.length,
        `${fmt(tagUse.filter(Boolean).length)} in use`,
        'tag'
      ),
      metric(
        'tagged',
        'Tagged contexts',
        share(tagged, contexts.length),
        `${fmt(tagged)} contexts with a tag`,
        'percent',
        'percent'
      ),
      metric(
        'per',
        'Tags per context',
        ratio(tagLinks, contexts.length),
        'Average across all contexts',
        'link',
        'decimal'
      ),
    ],
    series: null,
    breakdowns: [
      {
        title: 'Contexts per community',
        description: 'All context entries by community.',
        items: snapshot.lookups.communities.map((community, index) => ({
          label: community.name,
          value: perCommunity[index].contexts,
          detail: `${fmt(perCommunity[index].active)} active`,
        })),
        empty: 'No communities are configured.',
      },
      {
        title: 'Most used tags',
        description: 'Tags by the number of contexts they label.',
        items: snapshot.lookups.tags
          .map((tag, index) => ({ label: tag.name, value: tagUse[index] }))
          .filter((item) => item.value > 0)
          .sort((a, b) => b.value - a.value)
          .slice(0, 10),
        empty: 'No contexts are tagged yet.',
      },
    ],
    tables: [
      {
        title: 'Communities',
        description: 'Context coverage for each community.',
        columns: [
          { key: 'id', label: 'Id', format: 'id' },
          { key: 'community', label: 'Community', format: 'text' },
          {
            key: 'contexts',
            label: 'Contexts',
            format: 'number',
            align: 'right',
          },
          { key: 'active', label: 'Active', format: 'number', align: 'right' },
          { key: 'tagged', label: 'Tagged', format: 'percent', align: 'right' },
          { key: 'tags', label: 'Tags used', format: 'number', align: 'right' },
        ],
        rows: snapshot.lookups.communities.map((community, index) => ({
          id: community.id,
          community: community.name,
          contexts: perCommunity[index].contexts,
          active: perCommunity[index].active,
          tagged: share(
            perCommunity[index].tagged,
            perCommunity[index].contexts
          ),
          tags: perCommunity[index].tags.size,
        })),
        empty: 'No communities are configured.',
      },
    ],
    notes: [
      'Community figures describe the current configuration; the date range only filters which contexts count as created in it. Context text is not published.',
    ],
  }
}

function studiesSection(context: Context): SectionContent {
  const { snapshot } = context
  const set = snapshot.records.studyVotes
  const { from, to } = within(context, 'studyVotes')
  const { voteValues, inputMethods, studies } = snapshot.lookups
  const funnyValues = new Set(
    ['funny', 'very funny']
      .map((value) => voteValues.indexOf(value))
      .filter((index) => index !== -1)
  )
  const votes = voteValues.map(() => 0)
  const inputs = inputMethods.map(() => 0)
  const participants = new Set<number>()
  const sessions = new Set<number>()
  const durations: number[] = []
  const perStudy = new Map<
    number,
    { votes: number; funny: number; members: Set<number> }
  >()
  let funny = 0
  for (let index = from; index < to; index++) {
    const vote = set.vote[index]
    if (vote !== -1) votes[vote]++
    if (set.input[index] !== -1) inputs[set.input[index]]++
    if (set.member[index] !== -1) participants.add(set.member[index])
    if (set.session[index] !== -1) sessions.add(set.session[index])
    if (set.ms[index] !== -1) durations.push(set.ms[index])
    const isFunny = funnyValues.has(vote)
    if (isFunny) funny++
    const study = set.study[index]
    if (study !== -1) {
      const entry = perStudy.get(study) ?? {
        votes: 0,
        funny: 0,
        members: new Set<number>(),
      }
      entry.votes++
      if (isFunny) entry.funny++
      if (set.member[index] !== -1) entry.members.add(set.member[index])
      perStudy.set(study, entry)
    }
  }
  const total = to - from
  const median = quantile(durations, 0.5)
  const p90 = quantile(durations, 0.9)
  const studyLabel = (index: number) =>
    studies[index].label ?? `Private study ${studies[index].id}`
  return {
    metrics: [
      metric(
        'votes',
        'Study votes',
        total,
        `All-time total: ${fmt(set.t.length)}`,
        'heart'
      ),
      metric(
        'participants',
        'Participants',
        participants.size,
        'Anonymized members who voted',
        'users'
      ),
      metric(
        'sessions',
        'Voting sessions',
        sessions.size,
        `${ratio(total, sessions.size)?.toLocaleString('en-US', { maximumFractionDigits: 1 }) ?? '—'} votes per session`,
        'activity'
      ),
      metric(
        'studies',
        'Studies with votes',
        perStudy.size,
        `Of ${fmt(studies.length)} studies`,
        'flask'
      ),
      metric(
        'funny',
        'Funny rate',
        share(funny, total),
        'Votes rated funny or very funny',
        'percent',
        'percent'
      ),
      metric(
        'time',
        'Median time to vote',
        median === null ? null : median / 1000,
        `${humanSeconds(p90 === null ? null : p90 / 1000)} at the 90th percentile`,
        'clock',
        'seconds'
      ),
    ],
    series: {
      title: 'Study votes',
      description: 'Daily study votes, with votes rated funny or very funny.',
      keys: [
        { key: 'votes', label: 'All votes' },
        { key: 'funny', label: 'Funny' },
      ],
      points: dailySeries(context, 'studyVotes', ['votes', 'funny'], (index) =>
        funnyValues.has(set.vote[index]) ? ['votes', 'funny'] : 'votes'
      ),
    },
    breakdowns: [
      {
        title: 'How captions were rated',
        description: 'Study votes in the range, from least to most funny.',
        items: total
          ? voteValues.map((label, index) => ({
              label:
                label === 'didnt get it'
                  ? "Didn't get it"
                  : label[0].toUpperCase() + label.slice(1),
              value: votes[index],
              detail: pct(votes[index], total),
            }))
          : [],
        empty: 'No study votes in this range.',
      },
      {
        title: 'Input method',
        description: 'How votes were recorded.',
        items: total
          ? inputMethods.map((label, index) => ({
              label: label[0].toUpperCase() + label.slice(1),
              value: inputs[index],
            }))
          : [],
        empty: 'No study votes in this range.',
      },
    ],
    tables: [
      {
        title: 'Most active studies',
        description: 'Studies with the most votes in the range.',
        columns: [
          { key: 'id', label: 'Id', format: 'id' },
          { key: 'study', label: 'Study', format: 'text' },
          {
            key: 'captions',
            label: 'Captions',
            format: 'number',
            align: 'right',
          },
          { key: 'votes', label: 'Votes', format: 'number', align: 'right' },
          {
            key: 'participants',
            label: 'Participants',
            format: 'number',
            align: 'right',
          },
          { key: 'funny', label: 'Funny', format: 'percent', align: 'right' },
        ],
        rows: [...perStudy.entries()]
          .sort((a, b) => b[1].votes - a[1].votes || a[0] - b[0])
          .slice(0, 10)
          .map(([study, entry]) => ({
            id: studies[study].id,
            study:
              studyLabel(study) + (studies[study].hidden ? ' (hidden)' : ''),
            captions: studies[study].captions,
            votes: entry.votes,
            participants: entry.members.size,
            funny: share(entry.funny, entry.votes),
          })),
        empty: 'No study votes in this range.',
      },
    ],
    notes: [
      `${fmt(snapshot.config.imageSets)} study image sets hold ${fmt(snapshot.config.imageSetImages)} images.`,
      'Private study names are withheld and participants are anonymized. Study participation and demographic records are not readable anonymously.',
    ],
  }
}

function humorSection(context: Context): SectionContent {
  const { snapshot } = context
  const { flavors, stepTypes, models, themes } = snapshot.lookups
  const captions = snapshot.records.captions
  const captionRange = within(context, 'captions')
  const perFlavor = new Map<
    number,
    { captions: number; public: number; likes: number; responses: number }
  >()
  const entryFor = (flavor: number) => {
    let entry = perFlavor.get(flavor)
    if (!entry) {
      entry = { captions: 0, public: 0, likes: 0, responses: 0 }
      perFlavor.set(flavor, entry)
    }
    return entry
  }
  let flavorCaptions = 0
  for (let index = captionRange.from; index < captionRange.to; index++) {
    const flavor = captions.flavor[index]
    if (flavor === -1) continue
    flavorCaptions++
    const entry = entryFor(flavor)
    entry.captions++
    if (captions.public[index] === 1) {
      entry.public++
      entry.likes += captions.likes[index]
    }
  }
  const responses = snapshot.records.responses
  const responseRange = within(context, 'responses')
  let flavorResponses = 0
  for (let index = responseRange.from; index < responseRange.to; index++) {
    if (responses.flavor[index] === -1) continue
    flavorResponses++
    entryFor(responses.flavor[index]).responses++
  }
  const createdInRange = flavors.filter(
    (flavor) =>
      flavor.createdAt * 1000 >= context.startMs &&
      flavor.createdAt * 1000 <= context.endMs
  ).length
  const steps = flavors.reduce((sum, flavor) => sum + flavor.steps, 0)
  const ranked = [...perFlavor.entries()]
    .filter(([, entry]) => entry.captions > 0)
    .sort((a, b) => b[1].captions - a[1].captions || a[0] - b[0])
  const top = ranked.slice(0, 4).map(([flavor]) => flavor)
  return {
    metrics: [
      metric(
        'flavors',
        'Humor flavors',
        flavors.length,
        `${fmt(createdInRange)} created in the range`,
        'sparkles'
      ),
      metric(
        'steps',
        'Prompt steps',
        steps,
        `${ratio(steps, flavors.length)?.toLocaleString('en-US', { maximumFractionDigits: 1 }) ?? '—'} per flavor on average`,
        'layers'
      ),
      metric(
        'used',
        'Flavors in use',
        ranked.length,
        `Of ${fmt(flavors.length)}, with captions in the range`,
        'activity'
      ),
      metric(
        'captions',
        'Flavor captions',
        flavorCaptions,
        `${pct(flavorCaptions, captionRange.to - captionRange.from)} of captions in the range`,
        'captions'
      ),
      metric(
        'responses',
        'Flavor LLM responses',
        flavorResponses,
        'Model responses for flavor steps',
        'cpu'
      ),
      metric(
        'themes',
        'Humor themes',
        themes.length,
        `${fmt(snapshot.config.mix.length)} flavors in the humor mix`,
        'tag'
      ),
    ],
    series: top.length
      ? {
          title: 'Captions from top flavors',
          description:
            'Daily captions from the four most productive flavors in the range.',
          keys: top.map((flavor) => ({
            key: `flavor${flavor}`,
            label: flavorSlug(snapshot, flavor),
          })),
          points: dailySeries(
            context,
            'captions',
            top.map((flavor) => `flavor${flavor}`),
            (index) =>
              top.includes(captions.flavor[index])
                ? `flavor${captions.flavor[index]}`
                : null
          ),
        }
      : null,
    breakdowns: [
      {
        title: 'Steps by type',
        description: 'Configured prompt steps across all flavors.',
        items: stepTypes.map((label, index) => ({
          label,
          value: snapshot.config.stepsByType[index],
          detail: pct(snapshot.config.stepsByType[index], steps),
        })),
        empty: 'No prompt steps are configured.',
      },
      {
        title: 'Models used in steps',
        description: 'The models flavor steps are configured to call.',
        items: models
          .map((model, index) => ({
            label: model.name,
            value: snapshot.config.stepsByModel[index],
            detail: model.provider,
          }))
          .filter((item) => item.value > 0)
          .sort((a, b) => b.value - a.value)
          .slice(0, 8),
        empty: 'No prompt steps are configured.',
      },
    ],
    tables: [
      {
        title: 'Most productive flavors',
        description: 'Flavors ranked by captions created in the range.',
        columns: [
          { key: 'id', label: 'Id', format: 'id' },
          { key: 'flavor', label: 'Flavor', format: 'text' },
          { key: 'steps', label: 'Steps', format: 'number', align: 'right' },
          {
            key: 'captions',
            label: 'Captions',
            format: 'number',
            align: 'right',
          },
          { key: 'public', label: 'Public', format: 'percent', align: 'right' },
          {
            key: 'likes',
            label: 'Avg likes',
            format: 'decimal',
            align: 'right',
          },
          {
            key: 'responses',
            label: 'LLM responses',
            format: 'number',
            align: 'right',
          },
        ],
        rows: ranked.slice(0, 10).map(([flavor, entry]) => ({
          id: flavors[flavor].id,
          flavor: flavors[flavor].slug,
          steps: flavors[flavor].steps,
          captions: entry.captions,
          public: share(entry.public, entry.captions),
          likes: ratio(entry.likes, entry.public),
          responses: entry.responses,
        })),
        empty: 'No flavor-generated captions in this range.',
      },
      {
        title: 'Humor mix',
        description:
          'Flavors in the current humor mix and how many captions each contributes.',
        columns: [
          { key: 'id', label: 'Id', format: 'id' },
          { key: 'flavor', label: 'Flavor', format: 'text' },
          {
            key: 'captions',
            label: 'Captions per mix',
            format: 'number',
            align: 'right',
          },
        ],
        rows: snapshot.config.mix.map((entry) => ({
          id: flavors[entry.flavor].id,
          flavor: flavors[entry.flavor].slug,
          captions: entry.captions,
        })),
        empty: 'The humor mix is empty.',
      },
    ],
    notes: [
      'Step and theme counts describe the current configuration. Prompt text is not published.',
    ],
  }
}

function promptChainsSection(context: Context): SectionContent {
  const { snapshot } = context
  const set = snapshot.records.chains
  const { from, to } = within(context, 'chains')
  let captions = 0
  let steps = 0
  let empty = 0
  const durations: number[] = []
  const stepCounts: number[] = []
  const perFlavor = new Map<
    number,
    { chains: number; captions: number; seconds: number; timed: number }
  >()
  for (let index = from; index < to; index++) {
    captions += set.captions[index]
    steps += set.responses[index]
    stepCounts.push(set.responses[index])
    if (set.captions[index] === 0) empty++
    const timed = set.seconds[index] !== -1 && set.responses[index] > 0
    if (timed) durations.push(set.seconds[index])
    const flavor = set.flavor[index]
    if (flavor !== -1) {
      const entry = perFlavor.get(flavor) ?? {
        chains: 0,
        captions: 0,
        seconds: 0,
        timed: 0,
      }
      entry.chains++
      entry.captions += set.captions[index]
      if (timed) {
        entry.seconds += set.seconds[index]
        entry.timed++
      }
      perFlavor.set(flavor, entry)
    }
  }
  const total = to - from
  const times = context.times.chains
  return {
    metrics: [
      metric(
        'chains',
        'Prompt chains run',
        total,
        `All-time total: ${fmt(set.t.length)}`,
        'link'
      ),
      metric(
        'captions',
        'Captions produced',
        captions,
        `${ratio(captions, total)?.toLocaleString('en-US', { maximumFractionDigits: 1 }) ?? '—'} per chain on average`,
        'captions'
      ),
      metric(
        'steps',
        'Steps per chain',
        ratio(steps, total),
        `${fmt(steps)} model responses`,
        'layers',
        'decimal'
      ),
      metric(
        'median',
        'Median chain time',
        quantile(durations, 0.5),
        `${humanSeconds(quantile(durations, 0.9))} at the 90th percentile`,
        'clock',
        'seconds'
      ),
      metric(
        'empty',
        'Chains without captions',
        empty,
        `${pct(empty, total)} of chains`,
        'alert'
      ),
      metric(
        'flavors',
        'Flavors run',
        perFlavor.size,
        'Distinct humor flavors in the range',
        'sparkles'
      ),
    ],
    series: {
      title: 'Prompt chains and captions',
      description: 'Daily prompt chain runs and the captions they produced.',
      keys: [
        { key: 'chains', label: 'Chains' },
        { key: 'captions', label: 'Captions' },
      ],
      points: (() => {
        const points = dailySeries(
          context,
          'chains',
          ['chains', 'captions'],
          () => 'chains'
        )
        let day = 0
        for (let index = from; index < to; index++) {
          const ms = times[index] * 1000
          while (
            day + 1 < context.days.length &&
            context.days[day + 1].start <= ms
          )
            day++
          ;(points[day].captions as number) += set.captions[index]
        }
        return points
      })(),
    },
    breakdowns: [
      {
        title: 'Steps per chain',
        description: 'Model responses recorded for each chain.',
        items: bucketed(stepCounts, [
          { label: 'No recorded steps', min: 0, max: 0 },
          { label: '1 step', min: 1, max: 1 },
          { label: '2 steps', min: 2, max: 2 },
          { label: '3 steps', min: 3, max: 3 },
          { label: '4 steps', min: 4, max: 4 },
          { label: '5+ steps', min: 5, max: Infinity },
        ]).filter((item) => total > 0),
        empty: 'No prompt chains in this range.',
      },
      {
        title: 'Chain duration',
        description: 'Total model processing time per chain.',
        items: bucketed(durations, [
          { label: 'Under 10 s', min: 0, max: 9.999 },
          { label: '10–29 s', min: 10, max: 29.999 },
          { label: '30–59 s', min: 30, max: 59.999 },
          { label: '1–2 min', min: 60, max: 119.999 },
          { label: '2 min or more', min: 120, max: Infinity },
        ]).filter(() => durations.length > 0),
        empty: 'No timed prompt chains in this range.',
      },
    ],
    tables: [
      {
        title: 'Flavors by prompt chains',
        description:
          'Humor flavors that ran the most prompt chains in the range.',
        columns: [
          { key: 'id', label: 'Id', format: 'id' },
          { key: 'flavor', label: 'Flavor', format: 'text' },
          { key: 'chains', label: 'Chains', format: 'number', align: 'right' },
          {
            key: 'captions',
            label: 'Captions',
            format: 'number',
            align: 'right',
          },
          {
            key: 'perChain',
            label: 'Per chain',
            format: 'decimal',
            align: 'right',
          },
          {
            key: 'seconds',
            label: 'Avg time',
            format: 'seconds',
            align: 'right',
          },
        ],
        rows: [...perFlavor.entries()]
          .sort((a, b) => b[1].chains - a[1].chains || a[0] - b[0])
          .slice(0, 10)
          .map(([flavor, entry]) => ({
            id: snapshot.lookups.flavors[flavor].id,
            flavor: flavorSlug(snapshot, flavor),
            chains: entry.chains,
            captions: entry.captions,
            perChain: ratio(entry.captions, entry.chains),
            seconds: ratio(entry.seconds, entry.timed),
          })),
        empty: 'No prompt chains in this range.',
      },
    ],
    notes: ['Prompts and model output are not published.'],
  }
}

function llmResponsesSection(context: Context): SectionContent {
  const { snapshot } = context
  const set = snapshot.records.responses
  const { from, to } = within(context, 'responses')
  const { models, stepTypes } = snapshot.lookups
  const perModel = new Map<number, number[]>()
  const modelCounts = new Map<number, number>()
  const providerCounts = new Map(models.map(({ provider }) => [provider, 0]))
  const typeCounts = stepTypes.map(() => 0)
  let untyped = 0
  let slow = 0
  let processing = 0
  const durations: number[] = []
  for (let index = from; index < to; index++) {
    const model = set.model[index]
    const seconds = set.seconds[index]
    const provider = models[model]?.provider ?? 'Unknown'
    increment(providerCounts, provider)
    if (model !== -1) {
      increment(modelCounts, model)
      if (seconds !== -1) {
        const values = perModel.get(model) ?? []
        values.push(seconds)
        perModel.set(model, values)
      }
    }
    if (seconds !== -1) {
      durations.push(seconds)
      processing += seconds
      if (seconds > 30) slow++
    }
    if (set.stepType[index] === -1) untyped++
    else typeCounts[set.stepType[index]]++
  }
  const total = to - from
  const mean = durations.length ? processing / durations.length : null
  const providers = [...providerCounts.keys()]
  const providerOf = models.map(({ provider }) => providers.indexOf(provider))
  const unknownProvider = providers.indexOf('Unknown')
  const usedProviders = new Set(
    [...modelCounts.keys()].map((model) => models[model].provider)
  )
  return {
    metrics: [
      metric(
        'responses',
        'Model responses',
        total,
        `All-time total: ${fmt(set.t.length)}`,
        'cpu'
      ),
      metric(
        'models',
        'Models used',
        modelCounts.size,
        `Of ${fmt(models.length)} configured models`,
        'layers'
      ),
      metric(
        'providers',
        'Providers used',
        usedProviders.size,
        providers
          .filter((provider) => usedProviders.has(provider))
          .join(', ') || 'None in this range',
        'link'
      ),
      metric(
        'median',
        'Median processing time',
        quantile(durations, 0.5),
        `Mean ${humanSeconds(mean)}`,
        'clock',
        'seconds'
      ),
      metric(
        'p90',
        '90th percentile time',
        quantile(durations, 0.9),
        `${fmt(slow)} responses took over 30 s`,
        'alert',
        'seconds'
      ),
      metric(
        'total',
        'Total processing time',
        durations.length ? processing : null,
        'Summed across responses in range',
        'activity',
        'seconds'
      ),
    ],
    series: {
      title: 'Responses by provider',
      description: 'Daily model responses for each provider.',
      keys: providers.map((provider, index) => ({
        key: `provider${index}`,
        label: provider,
      })),
      points: dailySeries(
        context,
        'responses',
        providers.map((_, index) => `provider${index}`),
        (index) => `provider${providerOf[set.model[index]] ?? unknownProvider}`
      ),
    },
    breakdowns: [
      {
        chart: 'provider-share',
        title: 'Provider share',
        description: 'Share of model responses in the range.',
        items: total
          ? Array.from(providerCounts, ([label, value], seriesIndex) => ({
              label,
              value,
              detail: pct(value, total),
              seriesIndex,
            })).sort((a, b) => b.value - a.value)
          : [],
        empty: 'No model responses in this range.',
      },
      {
        title: 'Responses by step type',
        description: 'The pipeline step each response served.',
        items: total
          ? [
              ...stepTypes.map((label, index) => ({
                label,
                value: typeCounts[index],
              })),
              { label: 'Unspecified', value: untyped },
            ].sort((a, b) => b.value - a.value)
          : [],
        empty: 'No model responses in this range.',
      },
    ],
    tables: [
      {
        title: 'Models',
        description: 'Models that responded in the range, busiest first.',
        columns: [
          { key: 'id', label: 'Id', format: 'id' },
          { key: 'model', label: 'Model', format: 'text' },
          { key: 'provider', label: 'Provider', format: 'text' },
          {
            key: 'responses',
            label: 'Responses',
            format: 'number',
            align: 'right',
          },
          { key: 'share', label: 'Share', format: 'percent', align: 'right' },
          {
            key: 'median',
            label: 'Median time',
            format: 'seconds',
            align: 'right',
          },
          {
            key: 'mean',
            label: 'Mean time',
            format: 'seconds',
            align: 'right',
          },
        ],
        rows: [...modelCounts.entries()]
          .sort((a, b) => b[1] - a[1] || a[0] - b[0])
          .map(([model, responses]) => {
            const values = perModel.get(model) ?? []
            return {
              id: models[model].id,
              model: models[model].name,
              provider: models[model].provider,
              responses,
              share: share(responses, total),
              median: quantile(values, 0.5),
              mean: values.length
                ? values.reduce((sum, value) => sum + value, 0) / values.length
                : null,
            }
          }),
        empty: 'No model responses in this range.',
      },
    ],
    notes: ['Prompts and response text are not published.'],
  }
}

function moderationSection(context: Context): SectionContent {
  const { snapshot } = context
  const kinds = [
    { kind: 'bugReports', label: 'Bug reports', icon: 'bug' },
    { kind: 'reportedImages', label: 'Reported images', icon: 'images' },
    { kind: 'reportedCaptions', label: 'Reported captions', icon: 'captions' },
    { kind: 'appErrors', label: 'App errors', icon: 'alert' },
  ] as const
  const counts = kinds.map(({ kind }) => {
    const { from, to } = within(context, kind)
    return to - from
  })
  const total = counts.reduce((sum, value) => sum + value, 0)
  const recent = kinds
    .flatMap(({ kind, label }) => {
      const { from, to } = within(context, kind)
      const times = context.times[kind]
      const ids = snapshot.records[kind].id
      return Array.from({ length: to - from }, (_, offset) => ({
        id: ids[from + offset],
        type: label.replace(/s$/, ''),
        created: times[from + offset],
      }))
    })
    .sort((a, b) => b.created - a.created || b.id - a.id)
    .slice(0, 12)
  return {
    metrics: kinds.map(({ kind, label, icon }, index) =>
      metric(
        kind,
        label,
        counts[index],
        `All-time total: ${fmt(snapshot.records[kind].t.length)}`,
        icon
      )
    ),
    series: {
      title: 'Reports and errors',
      description: 'Daily reports, bug reports, and app errors.',
      keys: kinds.map(({ kind, label }) => ({ key: kind, label })),
      points: (() => {
        const [first, ...rest] = kinds
        const points = dailySeries(
          context,
          first.kind,
          kinds.map(({ kind }) => kind),
          () => first.kind
        )
        for (const { kind } of rest) {
          const extra = dailySeries(context, kind, [kind], () => kind)
          extra.forEach((point, index) => {
            points[index][kind] = point[kind]
          })
        }
        return points
      })(),
    },
    breakdowns: [
      {
        title: 'By type',
        description: 'Reports and errors in the range.',
        items: total
          ? kinds.map(({ label }, index) => ({
              label,
              value: counts[index],
              detail: pct(counts[index], total),
            }))
          : [],
        empty: 'No reports or errors in this range.',
      },
    ],
    tables: [
      {
        title: 'Most recent items',
        description: 'The latest reports and errors in the range.',
        columns: [
          { key: 'id', label: 'Id', format: 'id' },
          { key: 'type', label: 'Type', format: 'text' },
          {
            key: 'created',
            label: 'Created',
            format: 'datetime',
            align: 'right',
          },
        ],
        rows: recent.map((item) => ({
          id: item.id,
          type: item.type,
          created: isoSeconds(item.created),
        })),
        empty: 'No reports or errors in this range.',
      },
    ],
    notes: [
      'Report reasons, bug report text, and who filed them are not published.',
    ],
  }
}

// ---------------------------------------------------------------------------
// Entry points

export function buildConsoleSection(
  snapshot: ConsoleSnapshot,
  section: ConsoleSectionSlug,
  selection: DashboardDateSelection | OverviewDays,
  timeZone: string,
  source?: PublicOverviewSource
): ConsoleSectionDashboard {
  const { times, first } = prepare(snapshot)
  const range = resolveDateRange(
    selection,
    new Date(first * 1000).toISOString(),
    snapshot.source.asOf,
    timeZone
  )
  const startMs = Date.parse(range.startISO)
  const endMs = Date.parse(range.endISO)
  const days: Context['days'] = []
  for (
    let date = range.startDate;
    date <= range.endDate;
    date = addCalendarDays(date, 1)
  )
    days.push({
      date,
      start: days.length === 0 ? startMs : startOfDate(date, timeZone),
    })
  const context: Context = { snapshot, times, range, startMs, endMs, days }
  const content =
    section === 'captions'
      ? captionsSection(context)
      : section === 'caption-requests'
        ? captionRequestsSection(context, timeZone)
        : section === 'images'
          ? imagesSection(context)
          : section === 'communities'
            ? communitiesSection(context)
            : section === 'studies'
              ? studiesSection(context)
              : section === 'humor-flavors'
                ? humorSection(context)
                : section === 'llm-prompt-chains'
                  ? promptChainsSection(context)
                  : section === 'llm-responses'
                    ? llmResponsesSection(context)
                    : moderationSection(context)
  return {
    section,
    range,
    updatedAt: source?.asOf ?? snapshot.source.exportedAt,
    source: source ?? snapshot.source,
    ...content,
  }
}

export function readSnapshotConsoleSection(
  section: ConsoleSectionSlug,
  selection: DashboardDateSelection | OverviewDays,
  timeZone: string
) {
  return buildConsoleSection(
    loadBundledConsoleSnapshot(),
    section,
    selection,
    timeZone
  )
}
