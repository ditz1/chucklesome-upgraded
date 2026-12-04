import { createClient } from '@supabase/supabase-js'
import { readFile, mkdir, writeFile, rename, unlink } from 'node:fs/promises'
import { resolve, dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { publicMember } from '../src/utils/public-member.mjs'
import { validateDashboardSnapshot } from '../src/utils/dashboard-snapshot.ts'
import { validateConsoleSnapshot } from '../src/utils/console-snapshot.ts'
import { collectConsoleSnapshot } from '../src/services/console-snapshot-collector.ts'

const root = fileURLToPath(new URL('../', import.meta.url))
const arguments_ = process.argv.slice(2)
if (
  arguments_.length !== 0 &&
  (arguments_.length !== 2 || arguments_[0] !== '--source')
) {
  throw new Error(
    'Use npm run dashboard:import -- --source ../chucklesome-local-supabase'
  )
}
const sourceDirectory = resolve(
  arguments_[1] ?? resolve(root, '../chucklesome-local-supabase')
)
const config = await readFile(
  resolve(sourceDirectory, 'supabase/config.toml'),
  'utf8'
)
const projectId = config.match(/^project_id\s*=\s*"([^"]+)"/m)?.[1]
const port = config.match(/^\[api\][\s\S]*?^port\s*=\s*(\d+)/m)?.[1]
if (
  projectId !== 'chucklesome-local-supabase' ||
  !port ||
  basename(sourceDirectory) !== projectId
) {
  throw new Error('The source must be the chucklesome-local-supabase project.')
}
const privacy = JSON.parse(
  await readFile(
    resolve(
      dirname(sourceDirectory),
      'supabase-teaching-data/PRIVACY_REPORT.json'
    ),
    'utf8'
  )
)
if (
  !/^\d{4}-\d{2}-\d{2}$/.test(privacy.snapshot_date) ||
  !Array.isArray(privacy.anonymized)
) {
  throw new Error(
    'A valid anonymized teaching-data privacy report is required.'
  )
}
process.loadEnvFile(resolve(root, '.env.local'))
const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '')
if (
  !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
  url.port !== port ||
  url.protocol !== 'http:' ||
  url.username ||
  url.password
) {
  throw new Error(
    'The local public Supabase URL must match the identified source project and API port.'
  )
}
const key =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
let publicKey = key?.startsWith('sb_publishable_') ?? false
if (!publicKey && key) {
  try {
    publicKey =
      JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString())
        .role === 'anon'
  } catch {}
}
if (!publicKey)
  throw new Error(
    'Use the local project’s publishable/anonymous key, never a privileged key.'
  )
const client = createClient(url.href, key, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
})
const kinds = ['captions', 'images', 'votes', 'shares', 'screenshots']
const tables = {
  captions: 'captions',
  images: 'images',
  votes: 'caption_votes',
  shares: 'shares',
  screenshots: 'screenshots',
}
const end = `${privacy.snapshot_date}T23:59:59.999Z`

function publicQuery(kind, columns, options) {
  const engagement = ['votes', 'shares', 'screenshots'].includes(kind)
  return client
    .from(tables[kind])
    .select(
      engagement ? `${columns}, captions!inner(is_public)` : columns,
      options
    )
    .eq(engagement ? 'captions.is_public' : 'is_public', true)
    .lte('created_datetime_utc', end)
}
async function count(kind) {
  let query = publicQuery(kind, 'id', { count: 'exact', head: true })
  const { count, error } = await query.abortSignal(AbortSignal.timeout(30000))
  if (error || count === null)
    throw new Error(
      `Could not count public ${kind}: ${error?.message ?? 'No count returned'}`
    )
  return count
}
function imageUrl(value) {
  try {
    const url = new URL(value)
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

console.log(
  `Exporting public dashboard records from ${projectId}; dataset dated ${privacy.snapshot_date}.`
)
const totals = {}
const events = {}
await Promise.all(
  kinds.map(async (kind) => {
    const total = await count(kind)
    const expected = total
    totals[kind] = total
    const rows = []
    let offset = 0
    while (true) {
      if (offset > 500000)
        throw new Error(`Unexpectedly large ${kind} source; export stopped.`)
      const { data, error } = await publicQuery(
        kind,
        'id, profile_id, created_datetime_utc'
      )
        .order('created_datetime_utc', { ascending: false })
        .order('id', { ascending: false })
        .range(offset, offset + 999)
        .abortSignal(AbortSignal.timeout(30000))
      if (error)
        throw new Error(`Could not export public ${kind}: ${error.message}`)
      if (!data?.length) break
      for (const row of data)
        rows.push([
          new Date(row.created_datetime_utc).toISOString(),
          row.profile_id ? publicMember(row.profile_id).id : null,
        ])
      offset += data.length
      if (offset % 25000 === 0)
        console.log(`${kind}: ${offset.toLocaleString()} records exported…`)
      if (rows.length > expected)
        throw new Error(`${kind} changed while exporting; retry the export.`)
    }
    if (rows.length !== expected)
      throw new Error(
        `Incomplete ${kind} export: expected ${expected}, received ${rows.length}.`
      )
    events[kind] = rows
    console.log(
      `${kind}: ${total.toLocaleString()} public records total; ${rows.length.toLocaleString()} in the full snapshot history.`
    )
  })
)
const captions = []
let captionOffset = 0
while (true) {
  const { data, error } = await client
    .from('captions')
    .select(
      'id, content, created_datetime_utc, like_count, is_featured, profile_id, images(url), shares(count), screenshots(count)'
    )
    .eq('is_public', true)
    .eq('images.is_public', true)
    .gt('like_count', 0)
    .lte('created_datetime_utc', end)
    .order('like_count', { ascending: false })
    .order('id', { ascending: false })
    .range(captionOffset, captionOffset + 999)
    .abortSignal(AbortSignal.timeout(30000))
  if (error)
    throw new Error(`Could not export public captions: ${error.message}`)
  if (!data?.length) break
  captions.push(...data)
  captionOffset += data.length
  if (captionOffset > totals.captions)
    throw new Error('The caption source changed while exporting.')
}
const snapshot = {
  version: 2,
  source: {
    kind: 'snapshot',
    label: 'Anonymized Supabase teaching dataset',
    asOf: end,
    exportedAt: new Date().toISOString(),
  },
  totals,
  captions: captions.map((caption) => ({
    id: caption.id,
    content: caption.content,
    created_datetime_utc: new Date(caption.created_datetime_utc).toISOString(),
    like_count: caption.like_count,
    is_featured: caption.is_featured,
    author: publicMember(caption.profile_id).name,
    imageUrl: imageUrl(caption.images?.url),
    shares: caption.shares[0]?.count ?? 0,
    screenshots: caption.screenshots[0]?.count ?? 0,
  })),
  events,
}
validateDashboardSnapshot(snapshot)

console.log('Exporting per-section console dashboard data…')
const consoleSnapshot = await collectConsoleSnapshot(client, {
  asOf: end,
  label: snapshot.source.label,
  exportedAt: snapshot.source.exportedAt,
  log: (message) => console.log(message),
})
validateConsoleSnapshot(consoleSnapshot)

async function saveAtomically(name, value) {
  const output = resolve(root, 'src/data', name)
  const serialized = gzipSync(JSON.stringify(value), { level: 9 })
  await mkdir(dirname(output), { recursive: true })
  const temporary = output + '.tmp'
  try {
    await writeFile(temporary, serialized)
    await rename(temporary, output)
  } catch (error) {
    await unlink(temporary).catch(() => undefined)
    throw error
  }
  console.log(
    `Saved ${Math.ceil(Buffer.byteLength(serialized) / 1024).toLocaleString()} KiB of sanitized dashboard data to src/data/${name}.`
  )
}
// Both files are validated before either is written.
await saveAtomically('chucklesome-public-snapshot.json.gz', snapshot)
await saveAtomically('chucklesome-console-snapshot.json.gz', consoleSnapshot)
console.log(
  'The deployed dashboard uses these bundled copies; the local database is only needed when refreshing the export.'
)
