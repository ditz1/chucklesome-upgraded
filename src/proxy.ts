import { NextRequest, NextResponse } from 'next/server'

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

  if (
    pathname.startsWith('/_next/') ||
    [
      '/',
      '/overview',
      '/api/overview',
      '/icon',
      '/apple-icon',
      '/favicon.ico',
      '/file.svg',
      '/globe.svg',
      '/next.svg',
      '/vercel.svg',
      '/window.svg',
    ].includes(pathname)
  ) {
    return NextResponse.next()
  }

  if (pathname.startsWith('/api/')) {
    return NextResponse.json(
      { error: 'This endpoint is not available on the public dashboard.' },
      { status: 404 }
    )
  }

  // Legacy admin and authentication URLs lead back to the public overview.
  return NextResponse.redirect(new URL('/overview', request.url))
}
