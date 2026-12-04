import { describe, expect, it } from 'vitest'
import { collectConsoleSnapshot } from './console-snapshot-collector'
import { decodeTimes, validateConsoleSnapshot } from '@/utils/console-snapshot'
import { publicMember } from '@/utils/public-member.mjs'

const PROFILE = '2f1c8a0e-1111-4111-8111-111111111111'
const PUBLIC_IMAGE = '11111111-1111-4111-8111-111111111111'
const PRIVATE_IMAGE = '22222222-2222-4222-8222-222222222222'
const ts = (day: number) =>
  `2026-10-${String(day).padStart(2, '0')}T12:00:00.123456+00:00`

function tables(): Record<string, Record<string, unknown>[]> {
  return {
    captions: [
      {
        id: 'c1',
        created_datetime_utc: ts(12),
        is_public: true,
        profile_id: PROFILE,
        image_id: PUBLIC_IMAGE,
        humor_flavor_id: 7,
        caption_request_id: 1,
        llm_prompt_chain_id: 50,
        like_count: 3,
        image_alignment_score: 0.756,
      },
      {
        id: 'c2',
        created_datetime_utc: ts(10),
        is_public: false,
        profile_id: null,
        image_id: PRIVATE_IMAGE,
        humor_flavor_id: null,
        caption_request_id: null,
        llm_prompt_chain_id: null,
        like_count: 0,
        image_alignment_score: null,
      },
    ],
    images: [
      {
        id: PUBLIC_IMAGE,
        created_datetime_utc: ts(1),
        url: 'https://images.crackd.ai/x/y.jpeg?sig=1',
        is_public: true,
        is_common_use: true,
        profile_id: PROFILE,
        image_description: 'A cat',
      },
    ],
    common_use_categories: [{ id: 4, name: 'Animals ' }],
    common_use_category_image_mappings: [
      { id: 1, image_id: PUBLIC_IMAGE, common_use_category_id: 4 },
    ],
    caption_requests: [
      {
        id: 1,
        created_datetime_utc: ts(11),
        profile_id: PROFILE,
        image_id: PUBLIC_IMAGE,
      },
    ],
    llm_prompt_chains: [{ id: 50, created_datetime_utc: ts(11) }],
    llm_model_responses: [
      {
        id: 'r1',
        created_datetime_utc: ts(11),
        processing_time_seconds: 5,
        llm_model_id: 2,
        humor_flavor_id: 7,
        llm_prompt_chain_id: 50,
        humor_flavor_step_id: 70,
      },
      {
        id: 'r2',
        created_datetime_utc: ts(11),
        processing_time_seconds: null,
        llm_model_id: 2,
        humor_flavor_id: 7,
        llm_prompt_chain_id: 50,
        humor_flavor_step_id: null,
      },
    ],
    llm_models: [{ id: 2, name: 'GPT-4o', llm_provider_id: 1 }],
    llm_providers: [{ id: 1, name: 'OpenAI' }],
    humor_flavors: [{ id: 7, slug: 'punny', created_datetime_utc: ts(1) }],
    humor_flavor_steps: [
      {
        id: 70,
        humor_flavor_id: 7,
        humor_flavor_step_type_id: 3,
        llm_model_id: 2,
      },
    ],
    humor_flavor_step_types: [{ id: 3, slug: 'general' }],
    humor_themes: [{ id: 1, name: 'default' }],
    humor_flavor_mix: [{ id: 1, humor_flavor_id: 7, caption_count: 2 }],
    studies: [
      { id: 3, slug: 'open-study', is_private: false, is_hidden: false },
      { id: 4, slug: 'secret-study-name', is_private: true, is_hidden: true },
    ],
    study_caption_mappings: [{ id: 30, study_id: 4 }],
    study_caption_vote_events: [
      {
        id: 1,
        created_datetime_utc: ts(13),
        study_caption_mapping_id: 30,
        vote_value: 'funny',
        input_method: 'button',
        profile_id: PROFILE,
        session_id: 'aaaaaaaa-0000-4000-8000-000000000000',
        time_to_vote_ms: 1500,
      },
    ],
    communities: [{ id: 2, name: 'Columbia' }],
    community_contexts: [
      {
        id: 9,
        community_id: 2,
        created_datetime_utc: ts(2),
        start_datetime_utc: '2026-10-01T00:00:00',
        end_datetime_utc: null,
      },
    ],
    community_context_tags: [{ id: 1, name: 'Food' }],
    community_context_tag_mappings: [
      { id: 1, community_context_id: 9, community_context_tag_id: 1 },
    ],
    bug_reports: [{ id: 8, created_datetime_utc: ts(3) }],
    reported_captions: [],
    reported_images: [],
    testflight_errors: [],
    caption_examples: [{ id: 1 }, { id: 2 }],
    study_image_sets: [{ id: 1 }],
    study_image_set_image_mappings: [{ id: 1 }, { id: 2 }],
  }
}

// A minimal stand-in for the Supabase query builder that records each select.
function fakeClient(data = tables(), shortTable?: string) {
  const selects: { table: string; columns: string }[] = []
  const client = {
    from(table: string) {
      const rows = data[table]
      if (!rows) throw new Error(`Unexpected table ${table}`)
      let head = false
      let filtered = false
      let from = 0
      let to = Infinity
      const builder: any = {
        select(columns: string, options?: { head?: boolean }) {
          head = !!options?.head
          if (!head) selects.push({ table, columns })
          return builder
        },
        lte: () => builder,
        not(column: string, operator: string, value: unknown) {
          if (
            column !== 'image_description' ||
            operator !== 'is' ||
            value !== null
          )
            throw new Error('Unexpected filter')
          filtered = true
          return builder
        },
        order: () => builder,
        range(start: number, end: number) {
          from = start
          to = end
          return builder
        },
        then(resolve: (value: unknown) => unknown) {
          const visible = filtered
            ? rows.filter((row) => row.image_description != null)
            : rows
          const page = visible.slice(from, to + 1)
          return Promise.resolve(
            head
              ? { count: visible.length, error: null }
              : {
                  data: table === shortTable ? page.slice(1) : page,
                  error: null,
                }
          ).then(resolve)
        },
      }
      return builder
    },
  }
  return { client, selects }
}

describe('console snapshot collector', () => {
  it('builds a valid, anonymized snapshot', async () => {
    const { client } = fakeClient()
    const snapshot = await collectConsoleSnapshot(client, {
      asOf: '2026-10-19T23:59:59.999Z',
      label: 'Test data',
      exportedAt: '2026-11-01T00:00:00.000Z',
    })
    expect(() => validateConsoleSnapshot(snapshot)).not.toThrow()
    expect(snapshot.lookups.members).toEqual([publicMember(PROFILE).id])
    expect(JSON.stringify(snapshot)).not.toContain(PROFILE)
    // Public image URLs drop query strings; non-public images keep no id or URL.
    expect(snapshot.lookups.images).toContainEqual([
      PUBLIC_IMAGE,
      'https://images.crackd.ai/x/y.jpeg',
    ])
    expect(snapshot.lookups.images).toContainEqual([null, null])
    expect(JSON.stringify(snapshot)).not.toContain(PRIVATE_IMAGE)
    expect(snapshot.lookups.studies).toEqual([
      { id: 3, label: 'open-study', hidden: false, captions: 0 },
      { id: 4, label: null, hidden: true, captions: 1 },
    ])
    expect(JSON.stringify(snapshot)).not.toContain('secret-study-name')
    expect(snapshot.lookups.categories).toEqual(['Animals'])
    // Captions are sorted by time; per-request and per-chain totals are joined.
    expect(decodeTimes(snapshot.records.captions.t)).toEqual([
      Date.parse('2026-10-10T12:00:00Z') / 1000,
      Date.parse('2026-10-12T12:00:00Z') / 1000,
    ])
    expect(snapshot.records.captions.alignment).toEqual([-1, 76])
    expect(snapshot.records.requests.captions).toEqual([1])
    expect(snapshot.records.chains).toMatchObject({
      responses: [2],
      seconds: [5],
      captions: [1],
      flavor: [0],
    })
    expect(snapshot.records.responses.stepType).toEqual([0, -1])
    expect(snapshot.records.uploads.categories).toEqual([1])
    expect(snapshot.records.uploads.described).toEqual([1])
    expect(snapshot.config.contexts[0]).toMatchObject({
      start: Date.parse('2026-10-01T00:00:00Z') / 1000,
      end: null,
      tags: [0],
    })
    expect(snapshot.config).toMatchObject({
      captionExamples: 2,
      imageSets: 1,
      imageSetImages: 2,
      stepsByType: [1],
      stepsByModel: [1],
      mix: [{ flavor: 0, captions: 2 }],
    })
  })

  it('never selects prompt, response, caption, description, or report text', async () => {
    const { client, selects } = fakeClient()
    await collectConsoleSnapshot(client, {
      asOf: '2026-10-19T23:59:59.999Z',
      label: 'Test data',
    })
    const columns = selects.flatMap(({ columns }) =>
      columns.split(',').map((column) => column.trim())
    )
    for (const forbidden of [
      'content',
      'llm_system_prompt',
      'llm_user_prompt',
      'llm_model_response',
      'message',
      'subject',
      'reason',
      'email',
      'caption',
      'description',
      'image_description',
      'error',
    ])
      expect(columns).not.toContain(forbidden)
  })

  it('refuses an incomplete export', async () => {
    const { client } = fakeClient(tables(), 'captions')
    await expect(
      collectConsoleSnapshot(client, {
        asOf: '2026-10-19T23:59:59.999Z',
        label: 'Test data',
      })
    ).rejects.toThrow(/Incomplete captions export/)
  })
})
