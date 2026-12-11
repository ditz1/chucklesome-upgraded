'use client'

import Link from 'next/link'
import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { supabase } from '@/utils/supabase/client'
import { isUUID } from '@/utils/utils'

type ReportKind = 'bug' | 'caption' | 'image'

export function ReportForm({
  initialKind,
  initialId,
}: {
  initialKind: ReportKind
  initialId: string
}) {
  const [kind, setKind] = useState(initialKind)
  const [target, setTarget] = useState(initialId)
  const [session, setSession] = useState<
    'loading' | 'guest' | 'signed-in' | 'unavailable'
  >('loading')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [receipt, setReceipt] = useState<number>()
  useEffect(() => {
    if (!supabase) {
      setSession('unavailable')
      return
    }
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setEmail(session?.user.email ?? '')
      setSession(session ? 'signed-in' : 'guest')
    })
    return () => data.subscription.unsubscribe()
  }, [])
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || busy) return
    const form = new FormData(event.currentTarget)
    const message = String(form.get('message') ?? '').trim()
    const subject = String(form.get('subject') ?? '').trim()
    const id = target.trim()
    setError('')
    if (!message || (kind === 'bug' && !subject)) {
      setError('Please complete each field before submitting.')
      return
    }
    if (kind !== 'bug' && !isUUID(id)) {
      setError('Enter the full ID of the ' + kind + ' you are reporting.')
      return
    }
    setBusy(true)
    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser()
      if (authError || !user)
        throw new Error(
          'Your session could not be verified. Sign in again to submit.'
        )
      const profile_id = user.id
      const insert =
        kind === 'bug'
          ? supabase
              .from('bug_reports')
              .insert({ subject, message, profile_id })
          : kind === 'caption'
            ? supabase
                .from('reported_captions')
                .insert({ caption_id: id, reason: message, profile_id })
            : supabase
                .from('reported_images')
                .insert({ image_id: id, reason: message, profile_id })
      const { data, error } = await insert.select('id').single()
      if (error || !data) {
        if (
          kind !== 'bug' &&
          (error?.code === '42501' ||
            error?.code === '23505' ||
            error?.code === '23503')
        )
          throw new Error(
            'Check that you can access this item and have not already reported it.'
          )
        throw new Error('Could not save your report. Please try again.')
      }
      setReceipt(data.id)
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : 'Could not submit the report.'
      )
    } finally {
      setBusy(false)
    }
  }

  const params = new URLSearchParams({ type: kind })
  if (kind !== 'bug' && target) params.set('id', target)
  const signIn =
    '/sign-in?next=' + encodeURIComponent('/report?' + params.toString())

  return (
    <section className="surface-card space-y-5">
      <h1 className="page-title">
        {receipt !== undefined ? 'Report submitted' : 'Submit a report'}
      </h1>
      {receipt !== undefined ? (
        <div className="space-y-5">
          <p role="status">
            Your report was saved. Reference <strong>#{receipt}</strong>.
          </p>
          <Button asChild>
            <Link href="/overview">Return to dashboard</Link>
          </Button>
        </div>
      ) : (
        <form className="grid gap-5" onSubmit={submit}>
          <div className="grid gap-2">
            <Label htmlFor="report-type">What are you reporting?</Label>
            <select
              id="report-type"
              value={kind}
              disabled={busy}
              onChange={(e) => {
                setKind(e.target.value as ReportKind)
                setTarget('')
                setError('')
              }}
              className="h-11 rounded-md border bg-background px-3 text-sm"
            >
              <option value="bug">Website bug</option>
              <option value="caption">Caption</option>
              <option value="image">Image</option>
            </select>
          </div>
          {kind !== 'bug' && (
            <div className="grid gap-2">
              <Label htmlFor="target">Full {kind} ID</Label>
              <Input
                id="target"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                required
                maxLength={36}
              />
            </div>
          )}
          {session === 'signed-in' && (
            <>
              {kind === 'bug' && (
                <div className="grid gap-2">
                  <Label htmlFor="subject">Subject</Label>
                  <Input id="subject" name="subject" required maxLength={200} />
                </div>
              )}
              <div className="grid gap-2">
                <Label htmlFor="message">
                  {kind === 'bug'
                    ? 'What happened?'
                    : 'Why are you reporting this item?'}
                </Label>
                <Textarea
                  id="message"
                  name="message"
                  required
                  maxLength={6000}
                  rows={5}
                />
              </div>
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <Button type="submit" disabled={busy}>
                {busy ? 'Submitting…' : 'Submit report'}
              </Button>
            </>
          )}
          {session === 'signed-in' && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
              <span className="break-all">{email}</span>
              <button
                className="text-primary underline"
                type="button"
                disabled={busy}
                onClick={async () => {
                  const result = await supabase?.auth.signOut({
                    scope: 'local',
                  })
                  if (result?.error)
                    setError('Could not sign out. Please try again.')
                }}
              >
                Sign out
              </button>
            </div>
          )}
          {session === 'guest' && (
            <Button asChild>
              <Link href={signIn}>Sign in to submit</Link>
            </Button>
          )}
          {session === 'loading' && <p role="status">Checking your session…</p>}
          {session === 'unavailable' && (
            <p>
              Report submission requires a connected workspace.{' '}
              <a
                className="text-primary underline"
                href="mailto:support@crackd.ai"
              >
                Contact Crackd support
              </a>
              .
            </p>
          )}
        </form>
      )}
    </section>
  )
}
