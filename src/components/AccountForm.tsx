'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { supabase } from '@/utils/supabase/client'
import { getSupabaseConfig } from '@/utils/supabase/config'

type Mode = 'sign-in' | 'forgot-password' | 'reset-password'
const titles = {
  'sign-in': 'Sign in',
  'forgot-password': 'Recover your account',
  'reset-password': 'Set a new password',
}

export default function AccountForm({
  mode,
  next,
  initialError,
}: {
  mode: Mode
  next: string
  initialError?: string
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(initialError)
  const [message, setMessage] = useState('')
  const config = getSupabaseConfig()
  const configured = Boolean(config.supabaseUrl && config.supabaseKey)
  const query = '?next=' + encodeURIComponent(next)
  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || busy) return
    const form = new FormData(event.currentTarget)
    const google =
      (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') ===
      'google'
    const email = String(form.get('email') ?? '').trim()
    const password = String(form.get('password') ?? '')
    const callback = new URL('/auth/callback', location.origin)
    callback.searchParams.set('next', next)
    setBusy(true)
    setError(undefined)
    setMessage('')
    try {
      if (google) {
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: callback.href },
        })
        if (error) throw error
        return
      }
      if (mode === 'forgot-password') {
        callback.searchParams.set('next', '/reset-password' + query)
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: callback.href,
        })
        if (error) throw error
        setMessage('Check your email for a password reset link.')
      } else if (mode === 'reset-password') {
        if (password !== form.get('confirm'))
          throw new Error('The passwords must match.')
        const { error } = await supabase.auth.updateUser({ password })
        if (error) throw error
        location.assign(next)
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        })
        if (error) throw error
        location.assign(next)
      }
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : 'Could not reach the account service. Try again.'
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="surface-card space-y-5">
      <h1 className="page-title">{titles[mode]}</h1>
      {mode === 'sign-in' && (
        <p className="text-sm text-muted-foreground">
          {next.startsWith('/report')
            ? 'Sign in to submit your report.'
            : 'Use your workspace account to continue.'}
        </p>
      )}
      {configured ? (
        <form className="grid gap-4" onSubmit={authenticate}>
          {mode !== 'reset-password' && (
            <div className="grid gap-2">
              <Label htmlFor="email">Email address</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
              />
            </div>
          )}
          {mode !== 'forgot-password' && (
            <div className="grid gap-2">
              <Label htmlFor="password">
                {mode === 'reset-password' ? 'New password' : 'Password'}
              </Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete={
                  mode === 'reset-password'
                    ? 'new-password'
                    : 'current-password'
                }
                required
              />
            </div>
          )}
          {mode === 'reset-password' && (
            <div className="grid gap-2">
              <Label htmlFor="confirm">Confirm password</Label>
              <Input
                id="confirm"
                name="confirm"
                type="password"
                autoComplete="new-password"
                required
              />
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {message && (
            <p role="status" className="text-sm">
              {message}
            </p>
          )}
          <Button disabled={busy}>
            {busy
              ? 'Please wait…'
              : mode === 'forgot-password'
                ? 'Send reset link'
                : titles[mode]}
          </Button>
          {mode === 'sign-in' && (
            <Button
              type="submit"
              value="google"
              formNoValidate
              variant="outline"
              disabled={busy}
            >
              Continue with Google
            </Button>
          )}
        </form>
      ) : (
        <p role="status">
          Account access requires a connected Supabase project. You can still
          browse the public dashboard.
        </p>
      )}
      <Link
        className="inline-block text-sm text-primary underline"
        href={(mode === 'sign-in' ? '/forgot-password' : '/sign-in') + query}
      >
        {mode === 'sign-in' ? 'Forgot your password?' : 'Back to sign in'}
      </Link>
    </section>
  )
}
