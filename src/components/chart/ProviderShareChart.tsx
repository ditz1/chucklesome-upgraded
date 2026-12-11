'use client'

import { Cell, Pie, PieChart } from 'recharts'
import type { SectionBreakdown } from '@/types/console-dashboard'

export default function ProviderShareChart({
  items,
}: {
  items: SectionBreakdown['items']
}) {
  const total = items.reduce((sum, item) => sum + item.value, 0)
  const providers = items.map((item, index) => ({
    ...item,
    fill: `hsl(var(--chart-${((item.seriesIndex ?? index) % 5) + 1}))`,
  }))

  return (
    <figure
      aria-label="Responses by provider"
      className="flex flex-wrap items-center justify-center gap-x-6 gap-y-4"
    >
      <div className="relative grid h-40 w-40 shrink-0 place-items-center">
        <div aria-hidden="true" className="absolute inset-0">
          <PieChart width={160} height={160}>
            <Pie
              data={providers}
              dataKey="value"
              nameKey="label"
              innerRadius={57}
              outerRadius={76}
              startAngle={90}
              endAngle={-270}
              stroke="none"
              animationDuration={500}
              rootTabIndex={-1}
            >
              {providers.map(({ label, fill }) => (
                <Cell key={label} fill={fill} />
              ))}
            </Pie>
          </PieChart>
        </div>
        <div className="pointer-events-none text-center">
          <strong className="block text-xl font-semibold tabular-nums">
            {total.toLocaleString('en-US')}
          </strong>
          <span className="text-xs text-muted-foreground">
            {total === 1 ? 'response' : 'responses'}
          </span>
        </div>
      </div>
      <ul
        className="min-w-0 flex-1 basis-44 divide-y text-sm"
        aria-label="Provider counts and percentages"
      >
        {providers.map(({ label, value, detail, fill }) => (
          <li
            key={label}
            className="grid grid-cols-[0.625rem_minmax(0,1fr)_auto_6ch] items-center gap-2 py-2"
          >
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: fill }}
            />
            <span className="break-words">{label}</span>
            <span className="text-right font-medium tabular-nums">
              {value.toLocaleString('en-US')}
            </span>
            <span className="text-right text-xs tabular-nums text-muted-foreground">
              {detail}
            </span>
          </li>
        ))}
      </ul>
    </figure>
  )
}
