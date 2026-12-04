'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useTimeZone } from '@/components/TimeZoneContext'
import type { DashboardDateSelection } from '@/utils/dashboard-date-range'

type SelectionContextValue = {
  selection: DashboardDateSelection
  setSelection: (selection: DashboardDateSelection) => void
}

export const DEFAULT_DASHBOARD_SELECTION: DashboardDateSelection = { days: 30 }
const SelectionContext = createContext<SelectionContextValue | null>(null)

// Lives in the dashboard layout, so the chosen dates carry across pages.
export function DashboardSelectionProvider({
  children,
}: {
  children: ReactNode
}) {
  const [selection, setSelection] = useState<DashboardDateSelection>(
    DEFAULT_DASHBOARD_SELECTION
  )
  return (
    <SelectionContext.Provider value={{ selection, setSelection }}>
      {children}
    </SelectionContext.Provider>
  )
}

export function useDashboardSelection() {
  const value = useContext(SelectionContext)
  if (!value)
    throw new Error(
      'useDashboardSelection must be used inside DashboardSelectionProvider.'
    )
  return value
}

export function selectionParams(
  selection: DashboardDateSelection,
  timeZone: string
) {
  const params = new URLSearchParams({ timeZone })
  if ('days' in selection) params.set('days', String(selection.days))
  else if ('all' in selection) params.set('range', 'all')
  else {
    params.set('startDate', selection.startDate)
    params.set('endDate', selection.endDate)
  }
  return params
}

/** Load a public dashboard endpoint for the shared date selection and timezone. */
export function useDashboardResource<T>(path: string) {
  const { selection } = useDashboardSelection()
  const { timeZone } = useTimeZone()
  const [refreshCount, setRefreshCount] = useState(0)
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    const load = async () => {
      try {
        const response = await fetch(
          `${path}?${selectionParams(selection, timeZone)}`,
          { signal: controller.signal, cache: 'no-store' }
        )
        if (!response.ok) {
          const failure = (await response.json().catch(() => null)) as {
            error?: string
          } | null
          throw new Error(
            failure?.error ||
              'Public dashboard data is temporarily unavailable.'
          )
        }
        const result = (await response.json()) as T
        if (!controller.signal.aborted) setData(result)
      } catch (cause) {
        if (!controller.signal.aborted) {
          setData(null)
          setError(
            cause instanceof Error
              ? cause.message
              : 'Public dashboard data is temporarily unavailable.'
          )
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    void load()
    return () => controller.abort()
  }, [path, selection, timeZone, refreshCount])

  return {
    data,
    loading,
    error,
    refresh: () => setRefreshCount((value) => value + 1),
  }
}
