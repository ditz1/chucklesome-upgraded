'use client'

import Link from 'next/link'
import { Button } from '@/components/ui/button'
import {
  Activity,
  Bug,
  Clock,
  Cpu,
  FlaskConical,
  Heart,
  ImageIcon,
  Inbox,
  Info,
  Layers,
  Link2,
  MessageSquare,
  Percent,
  Sparkles,
  Tag,
  TriangleAlert,
  Users,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import OverviewCard from '@/components/card/OverviewCard'
import DashboardSeriesChart from '@/components/chart/DashboardSeriesChart'
import DashboardDateFilters from './DashboardDateFilters'
import {
  BreakdownChart,
  DashboardPageHeader,
  DashboardStatus,
  formatValue,
  PanelBody,
  SectionDataTable,
} from './DashboardPanels'
import {
  useDashboardResource,
  useDashboardSelection,
} from './DashboardSelectionContext'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useTimeZone } from '@/components/TimeZoneContext'
import { CONSOLE_SECTIONS } from '@/utils/console-sections'
import type { ConsoleSectionSlug } from '@/utils/console-sections'
import type {
  ConsoleSectionDashboard as SectionData,
  SectionBreakdown,
  SectionMetricIcon,
  SectionTable,
} from '@/types/console-dashboard'

const METRIC_ICONS: Record<SectionMetricIcon, LucideIcon> = {
  activity: Activity,
  captions: MessageSquare,
  requests: Inbox,
  images: ImageIcon,
  users: Users,
  heart: Heart,
  percent: Percent,
  clock: Clock,
  layers: Layers,
  cpu: Cpu,
  tag: Tag,
  alert: TriangleAlert,
  flask: FlaskConical,
  sparkles: Sparkles,
  link: Link2,
  bug: Bug,
}

type Panel =
  | { kind: 'breakdown'; breakdown: SectionBreakdown }
  | { kind: 'table'; table: SectionTable }

function PanelCard({
  panel,
  loading,
  timeZone,
  wide,
}: {
  panel: Panel
  loading: boolean
  timeZone: string
  wide: boolean
}) {
  const item = panel.kind === 'breakdown' ? panel.breakdown : panel.table
  const empty =
    panel.kind === 'breakdown'
      ? !panel.breakdown.items.some((entry) => entry.value > 0)
      : panel.table.rows.length === 0
  return (
    <Card className={`min-w-0 ${wide ? 'xl:col-span-2' : ''}`}>
      <CardHeader>
        <CardTitle>{item.title}</CardTitle>
        <CardDescription>{item.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <PanelBody loading={loading} empty={empty} emptyText={item.empty}>
          {panel.kind === 'breakdown' ? (
            <BreakdownChart breakdown={panel.breakdown} />
          ) : (
            <SectionDataTable table={panel.table} timeZone={timeZone} />
          )}
        </PanelBody>
      </CardContent>
    </Card>
  )
}

function LoadingPanels() {
  return (
    <div className="grid min-w-0 gap-4 xl:grid-cols-2">
      {[0, 1].map((index) => (
        <Card key={index} className="min-w-0">
          <CardHeader>
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-64" />
          </CardHeader>
          <CardContent>
            <PanelBody loading empty={false} emptyText="">
              {null}
            </PanelBody>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

export default function ConsoleSectionDashboard({
  section,
}: {
  section: ConsoleSectionSlug
}) {
  const info = CONSOLE_SECTIONS[section]
  const { timeZone } = useTimeZone()
  const { selection, setSelection } = useDashboardSelection()
  const { data, loading, error, refresh } = useDashboardResource<SectionData>(
    `/api/overview/${section}`
  )

  // The first breakdown sits beside the chart. Remaining panels pair up in two
  // columns; wide tables take a full row, and an unpaired panel stretches.
  const [lead, ...restBreakdowns] = data?.breakdowns ?? []
  const allPanels: Panel[] = [
    ...(data?.series ? restBreakdowns : (data?.breakdowns ?? [])).map(
      (breakdown) => ({ kind: 'breakdown' as const, breakdown })
    ),
    ...(data?.tables ?? []).map((table) => ({ kind: 'table' as const, table })),
  ]
  const isWide = (panel: Panel) =>
    panel.kind === 'table' && panel.table.columns.length > 5
  const compact = allPanels.filter((panel) => !isWide(panel))
  const panels = [
    ...compact.map((panel, index) => ({
      panel,
      wide: compact.length % 2 === 1 && index === compact.length - 1,
    })),
    ...allPanels.filter(isWide).map((panel) => ({ panel, wide: true })),
  ]
  const seriesEmpty = !data?.series?.points.some((point) =>
    data.series!.keys.some(({ key }) => Number(point[key]) > 0)
  )

  return (
    <div className="page-shell animate-in fade-in slide-in-from-bottom-2 duration-500">
      <DashboardPageHeader
        title={info.title}
        subtitle={info.subtitle}
        loading={loading}
        onRefresh={refresh}
        actions={
          <>
            {section === 'moderation' && (
              <Button size="sm" asChild>
                <Link href="/report">Submit a report</Link>
              </Button>
            )}
            <Button size="sm" variant="outline" asChild>
              <Link href={info.workspacePath}>Open in workspace</Link>
            </Button>
          </>
        }
      />
      <DashboardDateFilters
        range={data?.range}
        selection={selection}
        onChange={setSelection}
      />
      <DashboardStatus
        range={data?.range}
        source={data?.source}
        updatedAt={data?.updatedAt}
        loading={loading}
        error={error}
        timeZone={timeZone}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
        {(data?.metrics ?? Array.from({ length: 6 }, () => null)).map(
          (metric, index) => (
            <OverviewCard
              key={metric?.key ?? index}
              title={metric?.label ?? 'Loading'}
              content={
                metric && metric.format === 'number' ? metric.value : null
              }
              display={
                metric && metric.format !== 'number'
                  ? formatValue(metric.value, metric.format, timeZone)
                  : undefined
              }
              contentTitle={metric?.footer}
              icon={metric ? METRIC_ICONS[metric.icon] : undefined}
              isLoading={loading || !metric}
              footer={metric?.footer}
            />
          )
        )}
      </div>

      {!data && loading ? (
        <LoadingPanels />
      ) : (
        data && (
          <>
            {data.series && (
              <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
                <Card className="min-w-0">
                  <CardHeader>
                    <CardTitle>{data.series.title}</CardTitle>
                    <CardDescription>
                      {data.series.description} · {timeZone}. Select a legend
                      item to show or hide it.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <PanelBody
                      loading={loading}
                      empty={seriesEmpty}
                      emptyText="No activity recorded in this period."
                    >
                      <DashboardSeriesChart
                        key={data.series.keys.map(({ key }) => key).join()}
                        series={data.series}
                      />
                    </PanelBody>
                  </CardContent>
                </Card>
                {lead && (
                  <PanelCard
                    panel={{ kind: 'breakdown', breakdown: lead }}
                    loading={loading}
                    timeZone={timeZone}
                    wide={false}
                  />
                )}
              </div>
            )}
            {panels.length > 0 && (
              <div className="grid min-w-0 gap-4 xl:grid-cols-2">
                {panels.map(({ panel, wide }, index) => (
                  <PanelCard
                    key={`${panel.kind}-${index}`}
                    panel={panel}
                    loading={loading}
                    timeZone={timeZone}
                    wide={wide}
                  />
                ))}
              </div>
            )}
            {data.notes.length > 0 && (
              <ul className="space-y-1.5 rounded-lg border bg-muted/40 p-4 text-xs text-muted-foreground">
                {data.notes.map((note) => (
                  <li key={note} className="flex gap-2">
                    <Info
                      aria-hidden="true"
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                    />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )
      )}
    </div>
  )
}
