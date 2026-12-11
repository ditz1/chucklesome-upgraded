import OverviewCard from '@/components/card/OverviewCard'
import { OverviewChart } from '@/components/chart/OverviewChart'
import { createClient } from '@/utils/supabase/server'

const metrics = [
  ['profiles', 'Users'],
  ['captions', 'Captions'],
  ['shares', 'Shares'],
  ['screenshots', 'Screenshots'],
] as const

export default async function AdminOverview() {
  const client = await createClient()
  const totals = await Promise.all(
    metrics.map(async ([table, title]) => {
      const { count, error } = await client
        .from(table)
        .select('id', { head: true, count: 'exact' })
      return { title, count: error ? null : count }
    })
  )
  return (
    <div className="page-shell">
      <h1 className="page-title">Workspace overview</h1>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {totals.map(({ title, count }) => (
          <OverviewCard key={title} title={title} content={count} />
        ))}
      </div>
      <OverviewChart />
    </div>
  )
}
