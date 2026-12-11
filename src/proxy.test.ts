import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { proxy } from './proxy'
import { authDestination } from './utils/auth-destination'

const { getUser, maybeSingle } = vi.hoisted(() => ({
  getUser: vi.fn(),
  maybeSingle: vi.fn(),
}))
vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: { getUser },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }),
  }),
}))
vi.mock('@/utils/supabase/config', () => ({
  getSupabaseConfig: () => ({
    supabaseUrl: 'https://example.supabase.co',
    supabaseKey: 'public',
  }),
}))
const request = (path: string, method = 'GET') =>
  new NextRequest('https://example.com' + path, { method })

beforeEach(() => {
  getUser.mockReset().mockResolvedValue({ data: { user: null } })
  maybeSingle.mockReset()
})
describe('workspace and public routing', () => {
  it.each([
    '/',
    '/overview',
    '/overview/moderation',
    '/api/overview/studies',
    '/report',
    '/sign-in',
    '/reset-password',
    '/auth/callback',
  ])('serves %s without an account', async (path) => {
    expect((await proxy(request(path))).headers.get('x-middleware-next')).toBe(
      '1'
    )
    expect(getUser).not.toHaveBeenCalled()
  })
  it.each([
    '/overview',
    '/api/overview/captions',
    '/report',
    '/sign-in',
    '/auth/callback',
    '/_next/static/file',
  ])('blocks server action POSTs on %s', async (path) => {
    expect((await proxy(request(path, 'POST'))).status).toBe(405)
  })
  it.each([
    '/users',
    '/caption/abc',
    '/terms',
    '/bug-reports',
    '/study/wizard?step=2',
  ])('preserves the destination after sign-in for %s', async (path) => {
    const response = await proxy(request(path))
    const url = new URL(response.headers.get('location')!)
    expect(url.pathname).toBe('/sign-in')
    expect(url.searchParams.get('next')).toBe(path)
  })
  it('denies anonymous and regular account writes and allows superadmins', async () => {
    const path = '/api/admin/users/role'
    expect((await proxy(request(path, 'POST'))).status).toBe(401)
    getUser.mockResolvedValue({ data: { user: { id: 'user' } } })
    maybeSingle.mockResolvedValue({ data: { is_superadmin: false } })
    expect((await proxy(request(path, 'POST'))).status).toBe(403)
    maybeSingle.mockResolvedValue({ data: { is_superadmin: true } })
    expect(
      (await proxy(request(path, 'POST'))).headers.get('x-middleware-next')
    ).toBe('1')
    expect(
      (await proxy(request('/terms', 'POST'))).headers.get('x-middleware-next')
    ).toBe('1')
  })
  it('keeps protected data closed when the account service fails', async () => {
    getUser.mockRejectedValue(new Error('Unavailable'))
    expect((await proxy(request('/api/admin/users/role', 'POST'))).status).toBe(
      503
    )
  })
  it('lets authenticated-job handlers check bearer requests', async () => {
    expect(
      (await proxy(request('/api/study-quick/jobs', 'POST'))).headers.get(
        'x-middleware-next'
      )
    ).toBe('1')
  })
})
describe('account return links', () => {
  it.each([
    'https://elsewhere.test',
    '//elsewhere.test',
    '/..//elsewhere.test',
    '/\\elsewhere.test',
  ])('rejects an external destination', (value) =>
    expect(authDestination(value)).toBe('/admin')
  )
  it('keeps a selected report target', () => {
    expect(authDestination('/report?type=image&id=42')).toBe(
      '/report?type=image&id=42'
    )
  })
})
