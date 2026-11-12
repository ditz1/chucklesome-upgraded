'use client'

import { useState } from 'react'
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart'
import type { ChartConfig } from '@/components/ui/chart'
import type { ActivityKind, ActivityPoint } from '@/types/overview'
import { ACTIVITY_KINDS } from '@/utils/overview'

const config = {
  captions: { label: 'Captions', color: 'hsl(var(--chart-1))' },
  images: { label: 'Uploads', color: 'hsl(var(--chart-5))' },
  votes: { label: 'Votes', color: 'hsl(var(--chart-2))' },
  shares: { label: 'Shares', color: 'hsl(var(--chart-3))' },
  screenshots: { label: 'Screenshots', color: 'hsl(var(--chart-4))' },
} satisfies ChartConfig

export default function OverviewActivityChart({
  series,
}: {
  series: ActivityPoint[]
}) {
  const [visible, setVisible] = useState<ActivityKind[]>([
    'captions',
    'votes',
    'shares',
  ])
  const formatDate = (value: string) =>
    new Date(`${value}T12:00:00Z`).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    })

  return (
    <div className="space-y-4">
      <div
        className="flex flex-wrap gap-x-4 gap-y-2"
        aria-label="Activity chart series"
      >
        {ACTIVITY_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            aria-pressed={visible.includes(kind)}
            className="inline-flex items-center gap-1.5 rounded-sm text-xs text-muted-foreground transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            style={{ opacity: visible.includes(kind) ? 1 : 0.45 }}
            onClick={() =>
              setVisible((current) =>
                current.includes(kind)
                  ? current.filter((item) => item !== kind)
                  : [...current, kind]
              )
            }
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: config[kind].color }}
            />
            {config[kind].label}
          </button>
        ))}
      </div>
      <ChartContainer config={config} className="h-[260px] w-full aspect-auto">
        <LineChart
          accessibilityLayer
          data={series}
          margin={{ left: -18, right: 12, top: 8, bottom: 0 }}
        >
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={formatDate}
            tickLine={false}
            axisLine={false}
            minTickGap={24}
            tickMargin={10}
          />
          <YAxis
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            width={54}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                labelFormatter={(label) => formatDate(String(label))}
              />
            }
          />
          {visible.map((kind) => (
            <Line
              key={kind}
              type="monotone"
              dataKey={kind}
              stroke={config[kind].color}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
              isAnimationActive
              animationDuration={600}
            />
          ))}
        </LineChart>
      </ChartContainer>
      <details className="text-xs text-muted-foreground">
        <summary className="w-fit cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          View daily counts
        </summary>
        <div className="mt-3 overflow-x-auto">
          <table className="table-base w-full">
            <caption className="sr-only">
              Daily activity counts for the selected period
            </caption>
            <thead className="table-head">
              <tr>
                <th scope="col">Date</th>
                {ACTIVITY_KINDS.map((kind) => (
                  <th scope="col" key={kind}>
                    {config[kind].label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {series.map((point) => (
                <tr key={point.date}>
                  <th
                    scope="row"
                    className="whitespace-nowrap text-left font-normal"
                  >
                    {formatDate(point.date)}
                  </th>
                  {ACTIVITY_KINDS.map((kind) => (
                    <td key={kind}>{point[kind].toLocaleString()}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}
