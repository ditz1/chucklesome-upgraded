import Link from 'next/link'

export function SupportLinks() {
  return (
    <nav
      aria-label="Help and policies"
      className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-muted-foreground [&_a:hover]:underline"
    >
      <Link href="/report">Submit a report</Link>
      <a href="https://www.crackd.ai/terms-of-service">Terms of Service</a>
      <a href="https://www.crackd.ai/privacy-policy">Privacy Policy</a>
    </nav>
  )
}
