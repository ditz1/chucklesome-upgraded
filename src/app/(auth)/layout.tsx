import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { ModeToggle } from '@/components/button/ModeToggle'
import { SupportLinks } from '@/components/SupportLinks'

export default function AccountLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between gap-3 border-b bg-card px-4 py-3 sm:px-8">
        <Link
          className="inline-flex items-center gap-2 text-sm font-semibold"
          href="/overview"
        >
          <ArrowLeft size={16} /> Chucklesome dashboard
        </Link>
        <ModeToggle />
      </header>
      <main className="mx-auto w-full max-w-lg flex-1 px-4 py-8 sm:py-16">
        {children}
      </main>
      <footer className="border-t p-5">
        <SupportLinks />
      </footer>
    </div>
  )
}
