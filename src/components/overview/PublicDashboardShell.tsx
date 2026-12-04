'use client'

import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Eye,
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
  Cpu,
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

function NavLink({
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
        'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        active
          ? 'bg-primary/10 font-semibold text-primary'
          : 'text-muted-foreground hover:bg-muted hover:text-foreground'
      )}
    >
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
  return (
    <nav aria-label="Dashboard pages" className="space-y-5">
      <NavLink
        href="/overview"
        label="Overview"
        icon={Home}
        active={pathname === '/overview'}
        onNavigate={onNavigate}
      />
      {CONSOLE_NAV_GROUPS.map((group) => (
        <div key={group.label} className="space-y-1">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">
            {group.label}
          </p>
          {group.sections.map((slug) => {
            const section = CONSOLE_SECTIONS[slug]
            const href = `/overview/${slug}`
            return (
              <NavLink
                key={slug}
                href={href}
                label={section.navLabel}
                icon={SECTION_ICONS[section.icon]}
                active={pathname === href}
                onNavigate={onNavigate}
              />
            )
          })}
        </div>
      ))}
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
        className="min-h-screen"
        style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
      >
        <header className="sticky top-0 z-30 border-b border-border/70 bg-card/80 backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="rounded-lg p-2 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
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
                className="flex items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-lg font-bold text-primary-foreground"
                >
                  c.
                </span>
                <span className="text-lg font-semibold tracking-tight">
                  Chucklesome
                </span>
              </Link>
              <span className="hidden items-center gap-1.5 rounded-full border bg-background/70 px-2.5 py-1 text-xs text-muted-foreground sm:inline-flex">
                <Eye aria-hidden="true" className="h-3.5 w-3.5" />
                Public · Read only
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
                className="h-9 max-w-52 rounded-md border bg-background px-2 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
              >
                {timeZoneOptions.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone.replaceAll('_', ' ')}
                  </option>
                ))}
              </select>
              <ModeToggle />
            </div>
          </div>
        </header>

        <div className="flex">
          <aside
            id="dashboard-navigation"
            className={cn(
              'z-20 w-64 shrink-0 border-r border-border/70 bg-card/95 px-3 py-6 backdrop-blur',
              'lg:sticky lg:top-[65px] lg:block lg:h-[calc(100vh-65px)] lg:overflow-y-auto lg:bg-card/60',
              menuOpen
                ? 'fixed inset-y-0 left-0 top-[65px] block overflow-y-auto shadow-xl animate-in slide-in-from-left duration-200'
                : 'hidden'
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
              className="fixed inset-0 top-[65px] z-10 bg-background/60 backdrop-blur-sm lg:hidden"
              onClick={() => setMenuOpen(false)}
            />
          )}
          <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            <div className="mx-auto max-w-screen-2xl">
              {children}
              <footer className="pt-8 text-center text-xs text-muted-foreground">
                A public view of Chucklesome · Filters and refresh only change
                this view
              </footer>
            </div>
          </main>
        </div>
      </div>
    </DashboardSelectionProvider>
  )
}
