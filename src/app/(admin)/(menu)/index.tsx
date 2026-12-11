'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Bell, Menu as MenuIcon, Search, User } from 'lucide-react'
import { useSidebarPreference } from '@/hooks/useSidebarPreference'
import Sidebar, { NAV } from '@/components/ui/sidebar'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { DialogTitle } from '@/components/ui/dialog'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { AppSwitcher } from '@/components/AppSwitcher'
import { ModeToggle } from '@/components/button/ModeToggle'
import { SupportLinks } from '@/components/SupportLinks'
import ExternalImageReplacementAlerts from '@/components/external-image-replacement-jobs/ExternalImageReplacementAlerts'
import { signOutAction } from '@/app/actions'
import { cn } from '@/lib/utils'

export default function Menu({
  children,
  email,
}: {
  children: ReactNode
  email?: string
}) {
  const router = useRouter()
  const [collapsed, resize] = useSidebarPreference()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'k') {
        event.preventDefault()
        setSearchOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 flex h-14 items-center gap-1 border-b bg-card px-2 sm:gap-3 sm:px-4">
        <Button
          className="hidden lg:inline-flex"
          size="icon"
          variant="ghost"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={() => resize(!collapsed)}
        >
          <MenuIcon />
        </Button>
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger asChild>
            <Button
              className="lg:hidden"
              size="icon"
              variant="ghost"
              aria-label="Open navigation"
            >
              <MenuIcon />
            </Button>
          </SheetTrigger>
          <SheetContent
            side="left"
            className="flex w-72 flex-col gap-0 bg-sidebar p-0"
          >
            <SheetTitle className="p-4">Workspace navigation</SheetTitle>
            <div className="min-h-0 flex-1">
              <Sidebar
                collapsed={false}
                onExpand={() => {}}
                onNavigate={() => setMobileOpen(false)}
              />
            </div>
          </SheetContent>
        </Sheet>
        <Link href="/admin" className="mr-auto min-w-0 truncate font-semibold">
          Chucklesome{' '}
          <span className="hidden text-muted-foreground sm:inline">Admin</span>
        </Link>
        <Button
          size="sm"
          variant="outline"
          aria-label="Search workspace"
          onClick={() => setSearchOpen(true)}
        >
          <Search size={16} />
          <span className="hidden sm:inline">Search workspace</span>
        </Button>
        <ModeToggle />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon" variant="ghost" aria-label="Notifications">
              <Bell />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Job activity</DropdownMenuLabel>
            <DropdownMenuItem asChild>
              <Link href="/external-image-replacement-jobs?status=failed&mine=true">
                My failed image jobs
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/caption-jobs">Caption jobs</Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <AppSwitcher />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon" variant="ghost" aria-label="Account">
              <User />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>{email || 'Account'}</DropdownMenuLabel>
            <DropdownMenuItem asChild>
              <Link href="/overview">Public dashboard</Link>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void signOutAction()}>
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>
      <CommandDialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogTitle className="sr-only">Search workspace</DialogTitle>
        <CommandInput placeholder="Find a page…" />
        <CommandList>
          <CommandEmpty>No matching pages.</CommandEmpty>
          {NAV.map((group) => (
            <CommandGroup
              key={group.label}
              heading={group.children ? group.label : undefined}
            >
              {(group.children ?? [group]).map((item) => (
                <CommandItem
                  key={item.href}
                  value={group.label + ' ' + item.label}
                  onSelect={() => {
                    setSearchOpen(false)
                    router.push(item.href!)
                  }}
                >
                  {item.label}
                </CommandItem>
              ))}
            </CommandGroup>
          ))}
        </CommandList>
      </CommandDialog>
      <div
        className={cn(
          'fixed inset-y-0 left-0 top-14 hidden border-r lg:block',
          collapsed ? 'w-16' : 'w-64'
        )}
      >
        <Sidebar collapsed={collapsed} onExpand={() => resize(false)} />
      </div>
      <main
        className={cn(
          'min-w-0 px-4 py-6 sm:px-6',
          collapsed ? 'lg:ml-16' : 'lg:ml-64'
        )}
      >
        <div className="mx-auto max-w-screen-2xl">
          <ExternalImageReplacementAlerts />
          <div className="min-w-0 overflow-x-auto">{children}</div>
          <footer className="mt-10 border-t pt-5">
            <SupportLinks />
          </footer>
        </div>
      </main>
    </div>
  )
}
