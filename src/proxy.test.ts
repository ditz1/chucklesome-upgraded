import { describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { proxy } from './proxy'

describe('public read-only routing', () => {
  it.each([
    '/',
    '/overview',
    '/api/overview',
    '/overview/captions',
    '/overview/caption-requests',
    '/overview/llm-prompt-chains',
    '/api/overview/studies',
    '/api/overview/moderation',
    '/icon',
    '/apple-icon',
  ])('serves %s without requiring a session', async (path) => {
    const response = await proxy(new NextRequest(`https://example.com${path}`))
    expect(response.headers.get('x-middleware-next')).toBe('1')
    expect(response.headers.get('Location')).toBeNull()
  })

  it.each([
    '/users',
    '/users/bulk-permissions',
    '/demographics',
    '/sign-in',
    '/auth/callback',
    '/overview/not-a-section',
  ])('redirects the legacy %s page to the public overview', async (path) => {
    const response = await proxy(new NextRequest(`https://example.com${path}`))
    expect(response.headers.get('Location')).toBe(
      'https://example.com/overview'
    )
  })

  it.each([
    ['/captions', '/overview/captions'],
    ['/caption-request/12', '/overview/caption-requests'],
    ['/study-quick', '/overview/studies'],
    ['/humor-flavor/3/steps/new', '/overview/humor-flavors'],
    ['/llm-prompt-chains', '/overview/llm-prompt-chains'],
    ['/llm-providers', '/overview/llm-responses'],
    ['/reported-images', '/overview/moderation'],
  ])(
    'redirects the legacy %s page to its dashboard page',
    async (path, destination) => {
      const response = await proxy(
        new NextRequest(`https://example.com${path}?tab=1`)
      )
      expect(response.headers.get('Location')).toBe(
        `https://example.com${destination}`
      )
    }
  )

  it.each(['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'])(
    'rejects %s requests even with an existing session and server-action header',
    async (method) => {
      for (const path of [
        '/',
        '/overview',
        '/api/overview',
        '/api/overview/captions',
        '/overview/studies',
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
    '/api/overview/users',
    '/api/overview/captions/extra',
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
