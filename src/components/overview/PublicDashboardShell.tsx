'use client'

import { useEffect, useState } from 'react'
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

// Styled after the original admin console sidebar: a thin accent bar marks the
// active page, and groups with several pages expand to an indented list.
function LeafLink({
  href,
  label,
  icon: Icon,
  active,
  onNavigate,
}: {
  href: string
  label: string
  icon: LucideIcon
  active: boolean
  onNavigate: () => void
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'relative flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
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
      <span className="truncate">{label}</span>
    </Link>
  )
}

function DashboardNav({
  pathname,
  onNavigate,
}: {
  pathname: string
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
              onNavigate={onNavigate}
            />
          )
        }
        const Icon = GROUP_ICONS[group.label] ?? MessageSquare
        const activeGroup = group.sections.some(
          (slug) => pathname === `/overview/${slug}`
        )
        const open = activeGroup || !closed.includes(group.label)
        const listId = `nav-group-${group.label.toLowerCase().replace(/\W+/g, '-')}`
        return (
          <div key={group.label}>
            <button
              type="button"
              aria-expanded={open}
              aria-controls={listId}
              onClick={() =>
                setClosed((current) =>
                  current.includes(group.label)
                    ? current.filter((label) => label !== group.label)
                    : [...current, group.label]
                )
              }
              className={cn(
                'relative flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                activeGroup
                  ? 'text-sidebar-accent-foreground'
                  : 'text-sidebar-foreground/75'
              )}
            >
              <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span className="flex-1 truncate text-left">{group.label}</span>
              <ChevronDown
                aria-hidden="true"
                className={cn(
                  'h-4 w-4 transition-transform',
                  open ? 'rotate-180' : ''
                )}
              />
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
  const [menuOpen, setMenuOpen] = useState(false)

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
              className="rounded-md p-2 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
              aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
              aria-expanded={menuOpen}
              aria-controls="dashboard-navigation"
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? (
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
            'fixed bottom-0 left-0 z-30 w-64 overflow-y-auto border-r border-sidebar-border bg-sidebar px-2 py-4 text-sidebar-foreground',
            HEADER_HEIGHT,
            menuOpen ? 'block' : 'hidden lg:block'
          )}
        >
          <DashboardNav
            pathname={pathname}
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

        <main className="min-w-0 px-4 pb-6 pt-20 sm:px-6 lg:ml-64 lg:px-8 lg:pb-8 lg:pt-[5.5rem]">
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
