import { createServerClient } from '@supabase/ssr'
import { type NextRequest, NextResponse } from 'next/server'
import { getSupabaseAuthCookieOptions } from './authCookies'
import { getSupabaseConfig } from './config'
import type { ProfileAdminFlag } from '@/types/profile'
import type { Database } from '@/types/supabase'

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next()
  const deny = (status: number, message: string) => {
    const url = new URL('/sign-in', request.url)
    url.searchParams.set(
      'next',
      request.nextUrl.pathname + request.nextUrl.search
    )
    if (status !== 401) url.searchParams.set('error', message)
    const denied =
      request.nextUrl.pathname.startsWith('/api/') || request.method !== 'GET'
        ? NextResponse.json({ error: message }, { status })
        : NextResponse.redirect(url)
    for (const cookie of response.cookies.getAll()) denied.cookies.set(cookie)
    denied.headers.set('Cache-Control', 'private, no-store')
    return denied
  }

  const { supabaseUrl, supabaseKey } = getSupabaseConfig()
  if (!supabaseUrl || !supabaseKey)
    return deny(503, 'Account access is unavailable on this installation.')
  const client = createServerClient<Database>(supabaseUrl, supabaseKey, {
    cookieOptions: getSupabaseAuthCookieOptions(supabaseUrl),
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values) {
        for (const { name, value } of values) request.cookies.set(name, value)
        response = NextResponse.next({ request })
        for (const { name, value, options } of values)
          response.cookies.set(name, value, options)
      },
    },
  })
  try {
    const {
      data: { user },
    } = await client.auth.getUser()
    if (!user) return deny(401, 'Sign in to continue.')
    const { data, error } = await client
      .from('profiles')
      .select('is_superadmin')
      .eq('id', user.id)
      .maybeSingle<ProfileAdminFlag>()
    if (error) return deny(503, 'Could not verify workspace access. Try again.')
    if (!data?.is_superadmin)
      return deny(403, 'The admin workspace requires a superadmin account.')
    response.headers.set('Cache-Control', 'private, no-store')
    return response
  } catch {
    return deny(503, 'Could not reach the account service. Try again.')
  }
}
