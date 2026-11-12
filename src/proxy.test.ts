import { describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { proxy } from './proxy'

describe('public read-only routing', () => {
  it.each(['/', '/overview', '/api/overview', '/icon', '/apple-icon'])(
    'serves %s without requiring a session',
    async (path) => {
      const response = await proxy(
        new NextRequest(`https://example.com${path}`)
      )
      expect(response.headers.get('x-middleware-next')).toBe('1')
      expect(response.headers.get('Location')).toBeNull()
    }
  )

  it.each([
    '/users',
    '/captions',
    '/users/bulk-permissions',
    '/study-quick',
    '/sign-in',
    '/auth/callback',
  ])('redirects the legacy %s page to the public overview', async (path) => {
    const response = await proxy(new NextRequest(`https://example.com${path}`))
    expect(response.headers.get('Location')).toBe(
      'https://example.com/overview'
    )
  })

  it.each(['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'])(
    'rejects %s requests even with an existing session and server-action header',
    async (method) => {
      for (const path of [
        '/',
        '/overview',
        '/api/overview',
        '/api/admin/users/role',
        '/api/study-quick/jobs',
        '/api/images/file-upload/complete',
        '/favicon.ico',
        '/_next/static/not-a-page',
      ]) {
        const response = await proxy(
          new NextRequest(`https://example.com${path}`, {
            method,
            headers: {
              cookie: 'existing-admin-session=token',
              'Next-Action': 'legacy-mutation',
            },
          })
        )
        expect(response.status).toBe(405)
        expect(response.headers.get('Allow')).toBe('GET, HEAD')
        expect(response.headers.get('x-middleware-next')).toBeNull()
      }
    }
  )

  it.each([
    '/api/admin/users/role',
    '/api/dedupe/bucket-names',
    '/api/external-image-replacement-jobs',
    '/api/study-quick/jobs',
  ])('does not expose the legacy %s API', async (path) => {
    const response = await proxy(new NextRequest(`https://example.com${path}`))
    expect(response.status).toBe(404)
    expect(response.headers.get('x-middleware-next')).toBeNull()
  })

  it('allows a read-only HEAD request', async () => {
    const response = await proxy(
      new NextRequest('https://example.com/overview', { method: 'HEAD' })
    )
    expect(response.headers.get('x-middleware-next')).toBe('1')
  })
})
