import type { ReactNode } from 'react'
import PublicDashboardShell from '@/components/overview/PublicDashboardShell'

export default function OverviewLayout({ children }: { children: ReactNode }) {
  return <PublicDashboardShell>{children}</PublicDashboardShell>
}
