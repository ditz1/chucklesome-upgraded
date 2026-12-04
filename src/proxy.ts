import { NextRequest, NextResponse } from 'next/server'
import {
  CONSOLE_SECTION_SLUGS,
  dashboardPathForLegacy,
} from '@/utils/console-sections'

const PUBLIC_PATHS = new Set([
  '/',
  '/overview',
  '/api/overview',
  ...CONSOLE_SECTION_SLUGS.flatMap((section) => [
    `/overview/${section}`,
    `/api/overview/${section}`,
  ]),
  '/icon',
  '/apple-icon',
  '/favicon.ico',
  '/file.svg',
  '/globe.svg',
  '/next.svg',
  '/vercel.svg',
  '/window.svg',
])

export const config = {
  matcher: ['/:path*'],
}

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname

  // This deployment is public and read-only. Block server-action POSTs as well
  // as legacy mutation APIs before Next.js can invoke their handlers.
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return NextResponse.json(
      { error: 'This dashboard is read-only.' },
      {
        status: 405,
        headers: { Allow: 'GET, HEAD' },
      }
    )
  }

  if (pathname.startsWith('/_next/') || PUBLIC_PATHS.has(pathname)) {
    return NextResponse.next()
  }

  if (pathname.startsWith('/api/')) {
    return NextResponse.json(
      { error: 'This endpoint is not available on the public dashboard.' },
      { status: 404 }
    )
  }

  // Legacy admin URLs lead to the matching public dashboard page; sign-in and
  // any other URL lead to the overview.
  return NextResponse.redirect(
    new URL(dashboardPathForLegacy(pathname), request.url)
  )
}
