'use client'

import { useState } from 'react'
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart'
import type { ChartConfig } from '@/components/ui/chart'
import type { SectionSeries } from '@/types/console-dashboard'

const COLORS = [1, 2, 3, 4, 5].map((index) => `hsl(var(--chart-${index}))`)

const formatDate = (value: string) =>
  new Date(`${value}T12:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })

export default function DashboardSeriesChart({
  series,
}: {
  series: SectionSeries
}) {
  const [hidden, setHidden] = useState<string[]>([])
  const config = Object.fromEntries(
    series.keys.map(({ key, label }, index) => [
      key,
      { label, color: COLORS[index % COLORS.length] },
    ])
  ) satisfies ChartConfig
  const visible = series.keys.filter(({ key }) => !hidden.includes(key))

  return (
    <div className="space-y-4">
      <div
        className="flex flex-wrap gap-x-4 gap-y-2"
        role="group"
        aria-label={`${series.title} series`}
      >
        {series.keys.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            aria-pressed={!hidden.includes(key)}
            className="inline-flex items-center gap-1.5 rounded-sm text-xs text-muted-foreground transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            style={{ opacity: hidden.includes(key) ? 0.45 : 1 }}
            onClick={() =>
              setHidden((current) =>
                current.includes(key)
                  ? current.filter((item) => item !== key)
                  : [...current, key]
              )
            }
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: config[key].color }}
            />
            {label}
          </button>
        ))}
      </div>
      <ChartContainer config={config} className="aspect-auto h-[260px] w-full">
        <LineChart
          accessibilityLayer
          data={series.points}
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
          {visible.map(({ key }) => (
            <Line
              key={key}
              type="monotone"
              dataKey={key}
              stroke={config[key].color}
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
        <div className="mt-3 max-h-80 overflow-auto">
          <table className="table-base w-full">
            <caption className="sr-only">
              Daily counts for {series.title.toLowerCase()}
            </caption>
            <thead className="table-head">
              <tr>
                <th scope="col">Date</th>
                {series.keys.map(({ key, label }) => (
                  <th scope="col" key={key}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {series.points.map((point) => (
                <tr key={point.date}>
                  <th
                    scope="row"
                    className="whitespace-nowrap text-left font-normal"
                  >
                    {formatDate(point.date)}
                  </th>
                  {series.keys.map(({ key }) => (
                    <td key={key}>
                      {Number(point[key] ?? 0).toLocaleString('en-US')}
                    </td>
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
