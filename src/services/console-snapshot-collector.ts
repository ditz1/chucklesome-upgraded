// Collects the anonymized per-section console dataset using only the anonymous
// (publishable-key) client. Shared by scripts/import-dashboard-snapshot.mjs and
// the optional live data source.
//
// Node imports this file directly with type stripping, so keep runtime imports
// relative with explicit extensions and all other imports type-only.
//
// Only the columns needed for counts are selected: no prompts, responses,
// caption text, report reasons, contacts, or raw profile IDs leave the database.
import { publicMember } from '../utils/public-member.mjs'
import type {
  ConsoleContext,
  ConsoleRecordKind,
  ConsoleSnapshot,
} from '../utils/console-snapshot'

type Row = Record<string, unknown>
// Any Supabase client (typed or untyped) created with a publishable key.
export type ConsoleQueryClient = { from: (table: string) => any }
type Log = (message: string) => void
type Filter = (query: any) => any

const PAGE_SIZE = 1000
const CONCURRENCY = 8
const VOTE_ORDER = [
  'not funny at all',
  'not very funny',
  'meh',
  'funny',
  'very funny',
  'didnt get it',
]

/** Delta-encode ascending epoch seconds; decodeTimes is the inverse. */
export function encodeTimes(sortedSeconds: number[]): number[] {
  return sortedSeconds.map((value, index) =>
    index === 0 ? value : value - sortedSeconds[index - 1]
  )
}

const seconds = (value: unknown): number => {
  const stamp = Date.parse(String(value))
  if (!Number.isFinite(stamp)) throw new Error(`Invalid timestamp: ${value}`)
  return Math.floor(stamp / 1000)
}
// Columns without a time zone are stored in UTC.
const utcSeconds = (value: unknown): number | null =>
  value == null
    ? null
    : seconds(/[zZ]|[+-]\d\d:?\d\d$/.test(String(value)) ? value : `${value}Z`)
const id = (value: unknown) => (value == null ? null : String(value))
const count = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.round(value)
    : 0

function publicImageUrl(value: unknown): string | null {
  try {
    const url = new URL(String(value))
    if (
      url.protocol === 'https:' &&
      ['images.crackd.ai', 'images.almostcrackd.ai'].includes(url.hostname) &&
      !url.username &&
      !url.password &&
      !url.port
    )
      return url.origin + url.pathname
  } catch {}
  return null
}

async function exactCount(
  client: ConsoleQueryClient,
  table: string,
  timeColumn: string | null,
  end: string,
  filter?: Filter
): Promise<number> {
  let query = client.from(table).select('id', { count: 'exact', head: true })
  if (timeColumn) query = query.lte(timeColumn, end)
  if (filter) query = filter(query)
  const { count: total, error } = await query
  if (error || total == null)
    throw new Error(
      `Could not count ${table}: ${error?.message ?? 'no count returned'}`
    )
  return total
}

// Read every row visible to the anonymous role, in stable id order, and check
// the result against an exact count so a partial export can never be saved.
async function readAll(
  client: ConsoleQueryClient,
  table: string,
  columns: string,
  end: string,
  timeColumn: string | null = 'created_datetime_utc',
  log?: Log,
  filter?: Filter
): Promise<Row[]> {
  const total = await exactCount(client, table, timeColumn, end, filter)
  const offsets: number[] = []
  for (let offset = 0; offset < total; offset += PAGE_SIZE) offsets.push(offset)
  const pages: Row[][] = new Array(offsets.length)
  let next = 0
  const worker = async () => {
    while (next < offsets.length) {
      const index = next++
      let query = client.from(table).select(columns)
      if (timeColumn) query = query.lte(timeColumn, end)
      if (filter) query = filter(query)
      const { data, error } = await query
        .order('id', { ascending: true })
        .range(offsets[index], offsets[index] + PAGE_SIZE - 1)
      if (error) throw new Error(`Could not read ${table}: ${error.message}`)
      pages[index] = (data ?? []) as Row[]
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker))
  const rows = pages.flat()
  if (rows.length !== total)
    throw new Error(
      `Incomplete ${table} export: expected ${total}, received ${rows.length}. Retry the export.`
    )
  if (total >= 10_000) log?.(`${table}: ${total.toLocaleString()} rows read.`)
  return rows
}

class Index<K> {
  readonly values: K[] = []
  private readonly map = new Map<K, number>()
  get(key: K | null): number {
    if (key === null) return -1
    let index = this.map.get(key)
    if (index === undefined) {
      index = this.values.length
      this.map.set(key, index)
      this.values.push(key)
    }
    return index
  }
}

function columnize<K extends ConsoleRecordKind>(
  rows: ({ t: number } & Record<string, number>)[],
  columns: readonly string[]
): ConsoleSnapshot['records'][K] {
  const sorted = [...rows].sort((a, b) => a.t - b.t)
  const set: Record<string, number[]> = {
    t: encodeTimes(sorted.map((row) => row.t)),
  }
  for (const column of columns) set[column] = sorted.map((row) => row[column])
  return set as ConsoleSnapshot['records'][K]
}

export async function collectConsoleSnapshot(
  client: ConsoleQueryClient,
  options: {
    asOf: string
    label: string
    exportedAt?: string
    log?: Log
  }
): Promise<ConsoleSnapshot> {
  const end = options.asOf
  const log = options.log
  const read = (
    table: string,
    columns: string,
    timeColumn: string | null = 'created_datetime_utc',
    filter?: Filter
  ) => readAll(client, table, columns, end, timeColumn, log, filter)

  const [
    captions,
    images,
    describedImages,
    categories,
    categoryMappings,
    requests,
    chains,
    responses,
    models,
    providers,
    flavors,
    steps,
    stepTypes,
    themes,
    mix,
    studies,
    studyMappings,
    votes,
    communities,
    contexts,
    tags,
    tagMappings,
    bugReports,
    reportedCaptions,
    reportedImages,
    appErrors,
    captionExamples,
    imageSets,
    imageSetImages,
  ] = await Promise.all([
    read(
      'captions',
      'id, created_datetime_utc, is_public, profile_id, image_id, humor_flavor_id, caption_request_id, llm_prompt_chain_id, like_count, image_alignment_score'
    ),
    read(
      'images',
      'id, created_datetime_utc, url, is_public, is_common_use, profile_id'
    ),
    // Ids only: description text is never fetched.
    read('images', 'id', 'created_datetime_utc', (query) =>
      query.not('image_description', 'is', null)
    ),
    read('common_use_categories', 'id, name', null),
    read(
      'common_use_category_image_mappings',
      'id, image_id, common_use_category_id',
      null
    ),
    read('caption_requests', 'id, created_datetime_utc, profile_id, image_id'),
    read('llm_prompt_chains', 'id, created_datetime_utc'),
    read(
      'llm_model_responses',
      'id, created_datetime_utc, processing_time_seconds, llm_model_id, humor_flavor_id, llm_prompt_chain_id, humor_flavor_step_id'
    ),
    read('llm_models', 'id, name, llm_provider_id', null),
    read('llm_providers', 'id, name', null),
    read('humor_flavors', 'id, slug, created_datetime_utc', null),
    read(
      'humor_flavor_steps',
      'id, humor_flavor_id, humor_flavor_step_type_id, llm_model_id',
      null
    ),
    read('humor_flavor_step_types', 'id, slug', null),
    read('humor_themes', 'id, name', null),
    read('humor_flavor_mix', 'id, humor_flavor_id, caption_count', null),
    read('studies', 'id, slug, is_private, is_hidden', null),
    read('study_caption_mappings', 'id, study_id', null),
    read(
      'study_caption_vote_events',
      'id, created_datetime_utc, study_caption_mapping_id, vote_value, input_method, profile_id, session_id, time_to_vote_ms'
    ),
    read('communities', 'id, name', null),
    read(
      'community_contexts',
      'id, community_id, created_datetime_utc, start_datetime_utc, end_datetime_utc',
      null
    ),
    read('community_context_tags', 'id, name', null),
    read(
      'community_context_tag_mappings',
      'id, community_context_id, community_context_tag_id',
      null
    ),
    read('bug_reports', 'id, created_datetime_utc'),
    read('reported_captions', 'id, created_datetime_utc'),
    read('reported_images', 'id, created_datetime_utc'),
    read('testflight_errors', 'id, created_datetime_utc'),
    exactCount(client, 'caption_examples', null, end),
    exactCount(client, 'study_image_sets', null, end),
    exactCount(client, 'study_image_set_image_mappings', null, end),
  ])

  const members = new Index<string>()
  const member = (profileId: unknown) =>
    profileId == null ? -1 : members.get(publicMember(String(profileId)).id)

  // Public images carry their id and URL. Any other referenced image gets an
  // anonymous slot so distinct-image counts stay correct.
  const imageIndex = new Index<string>()
  const publicImages = new Map<string, string>()
  for (const image of images) {
    const url = image.is_public === true ? publicImageUrl(image.url) : null
    if (url) publicImages.set(String(image.id), url)
  }
  const image = (imageId: unknown) => imageIndex.get(id(imageId))

  const flavorList = [...flavors].sort((a, b) => Number(a.id) - Number(b.id))
  const flavorIndex = new Map(
    flavorList.map((row, index) => [String(row.id), index])
  )
  const flavor = (flavorId: unknown) =>
    flavorId == null ? -1 : (flavorIndex.get(String(flavorId)) ?? -1)

  const providerNames = new Map(
    providers.map((row) => [String(row.id), String(row.name)])
  )
  const modelList = [...models].sort((a, b) => Number(a.id) - Number(b.id))
  const modelIndex = new Map(
    modelList.map((row, index) => [String(row.id), index])
  )
  const typeList = [...stepTypes].sort((a, b) => Number(a.id) - Number(b.id))
  const typeIndex = new Map(
    typeList.map((row, index) => [String(row.id), index])
  )

  const stepsByType = typeList.map(() => 0)
  const stepsByModel = modelList.map(() => 0)
  const stepsPerFlavor = new Map<string, number>()
  const stepType = new Map<string, number>()
  for (const step of steps) {
    const type = typeIndex.get(String(step.humor_flavor_step_type_id))
    const model = modelIndex.get(String(step.llm_model_id))
    if (type !== undefined) {
      stepsByType[type] += 1
      stepType.set(String(step.id), type)
    }
    if (model !== undefined) stepsByModel[model] += 1
    const key = String(step.humor_flavor_id)
    stepsPerFlavor.set(key, (stepsPerFlavor.get(key) ?? 0) + 1)
  }

  const captionsPerRequest = new Map<string, number>()
  const captionsPerChain = new Map<string, number>()
  const captionRows = captions.map((caption) => {
    const request = id(caption.caption_request_id)
    const chain = id(caption.llm_prompt_chain_id)
    if (request)
      captionsPerRequest.set(
        request,
        (captionsPerRequest.get(request) ?? 0) + 1
      )
    if (chain)
      captionsPerChain.set(chain, (captionsPerChain.get(chain) ?? 0) + 1)
    const score = Number(caption.image_alignment_score)
    return {
      t: seconds(caption.created_datetime_utc),
      flavor: flavor(caption.humor_flavor_id),
      image: image(caption.image_id),
      member: member(caption.profile_id),
      public: caption.is_public === true ? 1 : 0,
      likes: count(caption.like_count),
      request: request ? 1 : 0,
      alignment:
        caption.image_alignment_score != null && Number.isFinite(score)
          ? Math.max(0, Math.min(100, Math.round(score * 100)))
          : -1,
    }
  })

  const categoryList = [...categories].sort(
    (a, b) => Number(a.id) - Number(b.id)
  )
  const categoryIndex = new Map(
    categoryList.map((row, index) => [String(row.id), index])
  )
  const categoryImages = categoryList.map(() => 0)
  const imageCategories = new Map<string, number>()
  for (const mapping of categoryMappings) {
    const category = categoryIndex.get(String(mapping.common_use_category_id))
    if (category === undefined) continue
    categoryImages[category] += 1
    // Bit flags; categories past the 30th are counted in totals only.
    if (category < 30) {
      const key = String(mapping.image_id)
      imageCategories.set(
        key,
        (imageCategories.get(key) ?? 0) | (1 << category)
      )
    }
  }
  const described = new Set(describedImages.map((row) => String(row.id)))
  const uploadRows = images
    .filter((row) => row.is_public === true)
    .map((row) => ({
      t: seconds(row.created_datetime_utc),
      image: image(row.id),
      member: member(row.profile_id),
      commonUse: row.is_common_use === true ? 1 : 0,
      described: described.has(String(row.id)) ? 1 : 0,
      categories: imageCategories.get(String(row.id)) ?? 0,
    }))

  const requestRows = requests.map((row) => ({
    t: seconds(row.created_datetime_utc),
    member: member(row.profile_id),
    image: image(row.image_id),
    captions: captionsPerRequest.get(String(row.id)) ?? 0,
  }))

  const chainStats = new Map<
    string,
    { responses: number; seconds: number; flavor: number }
  >()
  const responseRows = responses.map((row) => {
    const chain = id(row.llm_prompt_chain_id)
    const time = row.processing_time_seconds
    const flavorSlot = flavor(row.humor_flavor_id)
    if (chain) {
      const stats = chainStats.get(chain) ?? {
        responses: 0,
        seconds: 0,
        flavor: -1,
      }
      stats.responses += 1
      if (typeof time === 'number' && time >= 0) stats.seconds += time
      if (stats.flavor === -1) stats.flavor = flavorSlot
      chainStats.set(chain, stats)
    }
    return {
      t: seconds(row.created_datetime_utc),
      model: modelIndex.get(String(row.llm_model_id)) ?? -1,
      seconds: typeof time === 'number' && time >= 0 ? Math.round(time) : -1,
      flavor: flavorSlot,
      stepType:
        row.humor_flavor_step_id == null
          ? -1
          : (stepType.get(String(row.humor_flavor_step_id)) ?? -1),
    }
  })
  const chainRows = chains.map((row) => {
    const stats = chainStats.get(String(row.id))
    return {
      t: seconds(row.created_datetime_utc),
      responses: stats?.responses ?? 0,
      seconds: stats ? stats.seconds : -1,
      captions: captionsPerChain.get(String(row.id)) ?? 0,
      flavor: stats?.flavor ?? -1,
    }
  })

  const studyList = [...studies].sort((a, b) => Number(a.id) - Number(b.id))
  const studyIndex = new Map(
    studyList.map((row, index) => [String(row.id), index])
  )
  const studyCaptions = studyList.map(() => 0)
  const mappingStudy = new Map<string, number>()
  for (const mapping of studyMappings) {
    const study = studyIndex.get(String(mapping.study_id))
    if (study === undefined) continue
    studyCaptions[study] += 1
    mappingStudy.set(String(mapping.id), study)
  }
  const observedVotes = new Set(
    votes.map((row) => String(row.vote_value ?? 'unknown'))
  )
  const voteValues = [
    ...VOTE_ORDER.filter((value) => observedVotes.has(value)),
    ...[...observedVotes].filter((value) => !VOTE_ORDER.includes(value)).sort(),
  ]
  const inputs = new Index<string>()
  const sessions = new Index<string>()
  const voteRows = votes.map((row) => ({
    t: seconds(row.created_datetime_utc),
    study: mappingStudy.get(String(row.study_caption_mapping_id)) ?? -1,
    vote: voteValues.indexOf(String(row.vote_value ?? 'unknown')),
    input: inputs.get(String(row.input_method ?? 'unknown')),
    member: member(row.profile_id),
    session: sessions.get(id(row.session_id)),
    ms:
      typeof row.time_to_vote_ms === 'number' && row.time_to_vote_ms >= 0
        ? Math.round(row.time_to_vote_ms)
        : -1,
  }))

  const communityList = [...communities].sort(
    (a, b) => Number(a.id) - Number(b.id)
  )
  const communityIndex = new Map(
    communityList.map((row, index) => [String(row.id), index])
  )
  const tagList = [...tags].sort((a, b) => Number(a.id) - Number(b.id))
  const tagIndex = new Map(tagList.map((row, index) => [String(row.id), index]))
  const contextTags = new Map<string, number[]>()
  for (const mapping of tagMappings) {
    const tag = tagIndex.get(String(mapping.community_context_tag_id))
    if (tag === undefined) continue
    const key = String(mapping.community_context_id)
    contextTags.set(key, [...(contextTags.get(key) ?? []), tag])
  }
  const contextList: ConsoleContext[] = contexts
    .filter((row) => communityIndex.has(String(row.community_id)))
    .map((row) => ({
      community: communityIndex.get(String(row.community_id))!,
      createdAt: seconds(row.created_datetime_utc),
      start: utcSeconds(row.start_datetime_utc),
      end: utcSeconds(row.end_datetime_utc),
      tags: [...new Set(contextTags.get(String(row.id)) ?? [])].sort(
        (a, b) => a - b
      ),
    }))
    .sort((a, b) => a.createdAt - b.createdAt)

  const moderation = (rows: Row[]) =>
    rows.map((row) => ({
      t: seconds(row.created_datetime_utc),
      id: Number(row.id),
    }))

  const snapshot: ConsoleSnapshot = {
    version: 1,
    source: {
      kind: 'snapshot',
      label: options.label,
      asOf: end,
      exportedAt: options.exportedAt ?? new Date().toISOString(),
    },
    lookups: {
      members: members.values,
      images: imageIndex.values.map((key) => {
        const url = publicImages.get(key)
        return url ? [key, url] : [null, null]
      }),
      flavors: flavorList.map((row) => ({
        id: Number(row.id),
        slug: String(row.slug ?? `flavor-${row.id}`),
        createdAt: seconds(row.created_datetime_utc),
        steps: stepsPerFlavor.get(String(row.id)) ?? 0,
      })),
      models: modelList.map((row) => ({
        id: Number(row.id),
        name: String(row.name),
        provider: providerNames.get(String(row.llm_provider_id)) ?? 'Unknown',
      })),
      stepTypes: typeList.map((row) => String(row.slug)),
      studies: studyList.map((row, index) => ({
        id: Number(row.id),
        label:
          row.is_private === true
            ? null
            : String(row.slug ?? `study-${row.id}`),
        hidden: row.is_hidden === true,
        captions: studyCaptions[index],
      })),
      voteValues,
      inputMethods: inputs.values,
      categories: categoryList.map((row) => String(row.name).trim()),
      communities: communityList.map((row) => ({
        id: Number(row.id),
        name: String(row.name),
      })),
      tags: tagList.map((row) => ({
        id: Number(row.id),
        name: String(row.name),
      })),
      themes: themes
        .sort((a, b) => Number(a.id) - Number(b.id))
        .map((row) => String(row.name)),
    },
    config: {
      captionExamples,
      imageSets,
      imageSetImages,
      stepsByType,
      stepsByModel,
      categoryImages,
      mix: mix
        .filter((row) => flavor(row.humor_flavor_id) !== -1)
        .map((row) => ({
          flavor: flavor(row.humor_flavor_id),
          captions: count(row.caption_count),
        })),
      contexts: contextList,
    },
    records: {
      captions: columnize<'captions'>(captionRows, [
        'flavor',
        'image',
        'member',
        'public',
        'likes',
        'request',
        'alignment',
      ]),
      requests: columnize<'requests'>(requestRows, [
        'member',
        'image',
        'captions',
      ]),
      uploads: columnize<'uploads'>(uploadRows, [
        'image',
        'member',
        'commonUse',
        'described',
        'categories',
      ]),
      responses: columnize<'responses'>(responseRows, [
        'model',
        'seconds',
        'flavor',
        'stepType',
      ]),
      chains: columnize<'chains'>(chainRows, [
        'responses',
        'seconds',
        'captions',
        'flavor',
      ]),
      studyVotes: columnize<'studyVotes'>(voteRows, [
        'study',
        'vote',
        'input',
        'member',
        'session',
        'ms',
      ]),
      bugReports: columnize<'bugReports'>(moderation(bugReports), ['id']),
      reportedCaptions: columnize<'reportedCaptions'>(
        moderation(reportedCaptions),
        ['id']
      ),
      reportedImages: columnize<'reportedImages'>(moderation(reportedImages), [
        'id',
      ]),
      appErrors: columnize<'appErrors'>(moderation(appErrors), ['id']),
    },
  }
  return snapshot
}
