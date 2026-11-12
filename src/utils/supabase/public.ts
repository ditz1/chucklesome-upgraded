import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/types/supabase'
import { getSupabaseConfig } from '@/utils/supabase/config'

export class PublicDatabaseConfigurationError extends Error {}

// Deliberately independent of browser storage and request cookies. A visitor
// with an existing admin session must receive the same public data as anyone else.
export function createPublicClient() {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig()
  if (!supabaseUrl || !supabaseKey) {
    throw new PublicDatabaseConfigurationError(
      'The hosted database is not connected yet.'
    )
  }
  let url: URL
  try {
    url = new URL(supabaseUrl)
  } catch {
    throw new PublicDatabaseConfigurationError(
      'The hosted database URL is invalid.'
    )
  }
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password
  ) {
    throw new PublicDatabaseConfigurationError(
      'The hosted database URL is invalid.'
    )
  }
  if (
    process.env.VERCEL === '1' &&
    ['localhost', '127.0.0.1', '[::1]', '0.0.0.0'].includes(url.hostname)
  ) {
    throw new PublicDatabaseConfigurationError(
      'Configure a hosted Supabase project for this deployment.'
    )
  }

  let isPublicKey = supabaseKey.startsWith('sb_publishable_')
  if (!isPublicKey) {
    try {
      const payload = JSON.parse(
        Buffer.from(supabaseKey.split('.')[1], 'base64url').toString()
      )
      isPublicKey = payload.role === 'anon'
    } catch {
      isPublicKey = false
    }
  }
  if (!isPublicKey) {
    throw new PublicDatabaseConfigurationError(
      'Configure a Supabase publishable key for the public dashboard.'
    )
  }

  return createClient<Database>(supabaseUrl, supabaseKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })
}
