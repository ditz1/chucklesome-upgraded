'use client'

import { useSyncExternalStore } from 'react'

// Same key as the original admin console, so the choice carries over.
const COLLAPSED_KEY = 'sidebar.collapsed'
const COLLAPSED_EVENT = 'dashboard:sidebar-collapsed'

// Also follows changes made in other tabs (the storage event).
function subscribeToCollapsed(onChange: () => void) {
  window.addEventListener(COLLAPSED_EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(COLLAPSED_EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

function setSidebarCollapsed(collapsed: boolean) {
  localStorage.setItem(COLLAPSED_KEY, String(collapsed))
  window.dispatchEvent(new Event(COLLAPSED_EVENT))
}

export function useSidebarPreference() {
  const collapsed = useSyncExternalStore(
    subscribeToCollapsed,
    () => localStorage.getItem(COLLAPSED_KEY) === 'true',
    () => false
  )
  return [collapsed, setSidebarCollapsed] as const
}
