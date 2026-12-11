import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/server'
import { authDestination } from '@/utils/auth-destination'

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const next = authDestination(params.get('next') ?? params.get('redirect_to'))
  const code = params.get('code')
  if (code) {
    const client = await createClient()
    const { error } = await client.auth.exchangeCodeForSession(code)
    if (!error) return NextResponse.redirect(new URL(next, request.url))
  }
  const retry = new URL('/sign-in', request.url)
  retry.searchParams.set('next', next)
  retry.searchParams.set(
    'error',
    'The sign-in link expired or was cancelled. Please try again.'
  )
  return NextResponse.redirect(retry)
}
