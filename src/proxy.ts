import { NextRequest, NextResponse } from 'next/server'
import { updateSession } from '@/utils/supabase/middleware'

const publicPages = new Set([
  '/',
  '/overview',
  '/report',
  '/sign-in',
  '/forgot-password',
  '/reset-password',
  '/auth/callback',
  '/icon',
  '/apple-icon',
  '/favicon.ico',
  '/file.svg',
  '/globe.svg',
  '/next.svg',
  '/vercel.svg',
  '/window.svg',
])

export const config = { matcher: ['/:path*'] }

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname
  const publicRoute =
    publicPages.has(path) ||
    path.startsWith('/_next/') ||
    path.startsWith('/overview/') ||
    path === '/api/overview' ||
    path.startsWith('/api/overview/')
  if (publicRoute) {
    if (request.method === 'GET' || request.method === 'HEAD')
      return NextResponse.next()
    return NextResponse.json(
      { error: 'Method not allowed.' },
      {
        status: 405,
        headers: { Allow: 'GET, HEAD' },
      }
    )
  }

  // These API handlers validate bearer or cookie sessions and forward the
  // verified user's JWT to the service that authorizes the operation.
  if (
    /^\/api\/(study-quick\/jobs|external-image-replacement-jobs)(\/|$)/.test(
      path
    ) ||
    path === '/api/images/file-upload/prepare' ||
    path === '/api/images/file-upload/complete'
  ) {
    return NextResponse.next()
  }
  return updateSession(request)
}
