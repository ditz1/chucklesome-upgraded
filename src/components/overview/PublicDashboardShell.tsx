'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  ChevronDown,
  Cpu,
  FlaskConical,
  Home,
  ImageIcon,
  Inbox,
  Link2,
  Menu,
  MessageSquare,
  ShieldAlert,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ModeToggle } from '@/components/button/ModeToggle'
import { useTimeZone } from '@/components/TimeZoneContext'
import { cn } from '@/lib/utils'
import { DashboardSelectionProvider } from './DashboardSelectionContext'
import { CONSOLE_NAV_GROUPS, CONSOLE_SECTIONS } from '@/utils/console-sections'
import type { ConsoleSectionIcon } from '@/utils/console-sections'

const SECTION_ICONS: Record<ConsoleSectionIcon, LucideIcon> = {
  captions: MessageSquare,
  requests: Inbox,
  images: ImageIcon,
  communities: Users,
  studies: FlaskConical,
  humor: Sparkles,
  chains: Link2,
  models: Cpu,
  moderation: ShieldAlert,
}
const GROUP_ICONS: Record<string, LucideIcon> = {
  Captions: MessageSquare,
  LLM: Cpu,
}

const HEADER_HEIGHT = 'top-14'
const DESKTOP_QUERY = '(min-width: 1024px)'
// Same key as the original admin console, so the choice carries over.
const COLLAPSED_KEY = 'sidebar.collapsed'
const COLLAPSED_EVENT = 'dashboard:sidebar-collapsed'

function subscribeToDesktop(onChange: () => void) {
  const media = window.matchMedia(DESKTOP_QUERY)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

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

// Styled after the original admin console sidebar: a thin accent bar marks the
// active page, and groups with several pages expand to an indented list.
function LeafLink({
  href,
  label,
  icon: Icon,
  active,
  collapsed,
  onNavigate,
}: {
  href: string
  label: string
  icon: LucideIcon
  active: boolean
  collapsed: boolean
  onNavigate: () => void
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      aria-label={collapsed ? label : undefined}
      title={collapsed ? label : undefined}
      className={cn(
        'relative flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
        collapsed && 'justify-center',
        'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        active
          ? 'bg-primary/10 text-sidebar-accent-foreground'
          : 'text-sidebar-foreground/75'
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2',
          active ? 'bg-primary' : 'bg-transparent'
        )}
      />
      <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
      {!collapsed && <span className="truncate">{label}</span>}
    </Link>
  )
}

function DashboardNav({
  pathname,
  collapsed,
  onExpand,
  onNavigate,
}: {
  pathname: string
  collapsed: boolean
  onExpand: () => void
  onNavigate: () => void
}) {
  const [closed, setClosed] = useState<string[]>([])
  return (
    <nav aria-label="Dashboard pages" className="space-y-1">
      <LeafLink
        href="/overview"
        label="Overview"
        icon={Home}
        active={pathname === '/overview'}
        collapsed={collapsed}
        onNavigate={onNavigate}
      />
      {CONSOLE_NAV_GROUPS.map((group) => {
        if (group.sections.length === 1) {
          const section = CONSOLE_SECTIONS[group.sections[0]]
          const href = `/overview/${section.slug}`
          return (
            <LeafLink
              key={group.label}
              href={href}
              label={group.label}
              icon={SECTION_ICONS[section.icon]}
              active={pathname === href}
              collapsed={collapsed}
              onNavigate={onNavigate}
            />
          )
        }
        const Icon = GROUP_ICONS[group.label] ?? MessageSquare
        const activeGroup = group.sections.some(
          (slug) => pathname === `/overview/${slug}`
        )
        const open =
          !collapsed && (activeGroup || !closed.includes(group.label))
        const listId = `nav-group-${group.label.toLowerCase().replace(/\W+/g, '-')}`
        return (
          <div key={group.label}>
            <button
              type="button"
              aria-expanded={open}
              aria-controls={open ? listId : undefined}
              aria-label={collapsed ? group.label : undefined}
              title={collapsed ? group.label : undefined}
              onClick={() => {
                // Like the original console: a group icon in the collapsed
                // sidebar expands the sidebar with that group open.
                if (collapsed) {
                  onExpand()
                  setClosed((current) =>
                    current.filter((label) => label !== group.label)
                  )
                  return
                }
                setClosed((current) =>
                  current.includes(group.label)
                    ? current.filter((label) => label !== group.label)
                    : [...current, group.label]
                )
              }}
              className={cn(
                'relative flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                collapsed && 'justify-center',
                collapsed && activeGroup && 'bg-primary/10',
                activeGroup
                  ? 'text-sidebar-accent-foreground'
                  : 'text-sidebar-foreground/75'
              )}
            >
              {collapsed && (
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2',
                    activeGroup ? 'bg-primary' : 'bg-transparent'
                  )}
                />
              )}
              <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
              {!collapsed && (
                <>
                  <span className="flex-1 truncate text-left">
                    {group.label}
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      'h-4 w-4 transition-transform',
                      open ? 'rotate-180' : ''
                    )}
                  />
                </>
              )}
            </button>
            {open && (
              <div
                id={listId}
                className="ml-5 mt-1 space-y-0.5 border-l border-sidebar-border pl-3"
              >
                {group.sections.map((slug) => {
                  const href = `/overview/${slug}`
                  const active = pathname === href
                  return (
                    <Link
                      key={slug}
                      href={href}
                      onClick={onNavigate}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'block rounded-md px-2 py-1.5 text-sm transition-colors',
                        'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        active
                          ? 'bg-primary/10 font-medium text-sidebar-accent-foreground'
                          : 'text-sidebar-foreground/75'
                      )}
                    >
                      {CONSOLE_SECTIONS[slug].navLabel}
                    </Link>
                  )
                })}
              </div>
            )}
          </div>
        )
      })}
    </nav>
  )
}

export default function PublicDashboardShell({
  children,
}: {
  children: ReactNode
}) {
  const pathname = usePathname() ?? '/overview'
  const { timeZone, timeZoneOptions, setTimeZone } = useTimeZone()
  const isDesktop = useSyncExternalStore(
    subscribeToDesktop,
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => false
  )
  const collapsed = useSyncExternalStore(
    subscribeToCollapsed,
    () => localStorage.getItem(COLLAPSED_KEY) === 'true',
    () => false
  )
  // The slide-out menu only exists on small screens.
  const [mobileMenuOpen, setMenuOpen] = useState(false)
  const menuOpen = mobileMenuOpen && !isDesktop
  // Width transitions start only after the saved state is applied, so the
  // sidebar does not animate closed on every page load.
  const [animate, setAnimate] = useState(false)

  useEffect(() => {
    const frame = requestAnimationFrame(() => setAnimate(true))
    return () => cancelAnimationFrame(frame)
  }, [])

  const toggleNavigation = () => {
    if (isDesktop) {
      setSidebarCollapsed(!collapsed)
      setMenuOpen(false)
    } else setMenuOpen((open) => !open)
  }
  // The mobile menu always shows labels; collapsing applies on desktop only.
  const navCollapsed = collapsed && isDesktop

  useEffect(() => {
    if (!menuOpen) return
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('keydown', close)
    return () => document.removeEventListener('keydown', close)
  }, [menuOpen])

  return (
    <DashboardSelectionProvider>
      <div
        className="min-h-screen bg-background"
        style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
      >
        <header className="fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between gap-3 border-b bg-background px-4">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              className="rounded-md p-2 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={
                isDesktop
                  ? collapsed
                    ? 'Expand sidebar'
                    : 'Collapse sidebar'
                  : menuOpen
                    ? 'Close navigation'
                    : 'Open navigation'
              }
              aria-expanded={isDesktop ? !collapsed : menuOpen}
              aria-controls="dashboard-navigation"
              title={
                isDesktop
                  ? collapsed
                    ? 'Expand sidebar'
                    : 'Collapse sidebar'
                  : undefined
              }
              onClick={toggleNavigation}
            >
              {menuOpen && !isDesktop ? (
                <X aria-hidden="true" className="h-5 w-5" />
              ) : (
                <Menu aria-hidden="true" className="h-5 w-5" />
              )}
            </button>
            <Link
              href="/overview"
              className="flex items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                aria-hidden="true"
                className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-sm font-bold text-primary-foreground"
              >
                C
              </span>
              <span className="text-sm font-semibold leading-none">
                Chucklesome
              </span>
            </Link>
            <span className="hidden border-l pl-3 text-xs text-muted-foreground sm:inline">
              Public dashboard · Read only
            </span>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="dashboard-timezone" className="sr-only">
              Timezone
            </label>
            <select
              id="dashboard-timezone"
              value={timeZone}
              onChange={(event) => setTimeZone(event.target.value)}
              className="h-9 max-w-28 rounded-md border bg-background px-2 text-xs focus:outline-none focus:ring-2 focus:ring-ring sm:max-w-52"
            >
              {timeZoneOptions.map((zone) => (
                <option key={zone} value={zone}>
                  {zone.replaceAll('_', ' ')}
                </option>
              ))}
            </select>
            <ModeToggle />
          </div>
        </header>

        <aside
          id="dashboard-navigation"
          className={cn(
            'fixed bottom-0 left-0 z-30 w-64 overflow-y-auto overflow-x-hidden border-r border-sidebar-border bg-sidebar px-2 py-4 text-sidebar-foreground',
            HEADER_HEIGHT,
            collapsed && 'lg:w-16',
            animate && 'transition-[width] duration-200',
            menuOpen ? 'block' : 'hidden lg:block'
          )}
        >
          <DashboardNav
            pathname={pathname}
            collapsed={navCollapsed}
            onExpand={() => setSidebarCollapsed(false)}
            onNavigate={() => setMenuOpen(false)}
          />
        </aside>
        {menuOpen && (
          <button
            type="button"
            aria-label="Close navigation"
            tabIndex={-1}
            className={cn(
              'fixed inset-x-0 bottom-0 z-20 bg-black/40 lg:hidden',
              HEADER_HEIGHT
            )}
            onClick={() => setMenuOpen(false)}
          />
        )}

        <main
          className={cn(
            'min-w-0 px-4 pb-6 pt-20 sm:px-6 lg:px-8 lg:pb-8 lg:pt-[5.5rem]',
            collapsed ? 'lg:ml-16' : 'lg:ml-64',
            animate && 'transition-[margin-left] duration-200'
          )}
        >
          <div className="mx-auto max-w-screen-2xl">
            {children}
            <footer className="mt-8 border-t pt-4 text-center text-xs text-muted-foreground">
              A public view of Chucklesome · Filters and refresh only change
              this view
            </footer>
          </div>
        </main>
      </div>
    </DashboardSelectionProvider>
  )
}
