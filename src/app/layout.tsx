import type { Metadata } from 'next'
import { Toaster } from '@/components/ui/toaster'
import './globals.css'
import { ThemeProvider } from '@/components/button/ThemeProvider'
import { TimeZoneProvider } from '@/components/TimeZoneContext'

const siteTitle =
  process.env.NEXT_PUBLIC_SITE_TITLE?.trim() ||
  'Chucklesome | Community overview'
export const metadata: Metadata = {
  title: siteTitle,
  description:
    'Community statistics, reporting, and administration for Chucklesome.',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <title>{siteTitle}</title>
      </head>
      <body className="min-h-screen" suppressHydrationWarning>
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          <TimeZoneProvider>
            {children}
            <Toaster />
          </TimeZoneProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
