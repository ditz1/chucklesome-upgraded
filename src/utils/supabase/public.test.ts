import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(() => ({ from: vi.fn() })),
}))
vi.mock('@supabase/supabase-js', () => ({ createClient: mocks.createClient }))
import { createPublicClient } from './public'

const jwt = (role: string) =>
  `e30.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.signature`

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://public-project.supabase.co')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_example')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '')
  vi.stubEnv('VERCEL', '')
})
afterEach(() => vi.unstubAllEnvs())

describe('anonymous dashboard client', () => {
  it('has no session persistence, refresh or callback-token handling', () => {
    createPublicClient()
    expect(mocks.createClient).toHaveBeenCalledWith(
      'https://public-project.supabase.co',
      'sb_publishable_example',
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      }
    )
  })

  it('accepts the legacy anonymous JWT key', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', '')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', jwt('anon'))
    createPublicClient()
    expect(mocks.createClient).toHaveBeenCalled()
  })

  it.each([
    'sb_secret_example',
    jwt('service_role'),
    jwt('authenticated'),
    'not-a-key',
  ])('rejects a key that could bypass anonymous permissions', (key) => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', key)
    expect(() => createPublicClient()).toThrow('publishable key')
    expect(mocks.createClient).not.toHaveBeenCalled()
  })

  it.each([
    'http://localhost:54321',
    'http://127.0.0.1:54321',
    'http://[::1]:54321',
  ])('prevents Vercel from depending on the local database at %s', (url) => {
    vi.stubEnv('VERCEL', '1')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', url)
    expect(() => createPublicClient()).toThrow('hosted Supabase')
    expect(mocks.createClient).not.toHaveBeenCalled()
  })

  it('reports a missing connection instead of attempting to sign in', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '')
    expect(() => createPublicClient()).toThrow('not connected')
    expect(mocks.createClient).not.toHaveBeenCalled()
  })
})
