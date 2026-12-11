'use client'

import Link from 'next/link'
import { Button } from '@/components/ui/button'

import { useState } from 'react'
import {
  Activity,
  Camera,
  Heart,
  ImageIcon,
  MessageSquare,
  Share2,
  Trophy,
  Users,
} from 'lucide-react'
import OverviewCard from '@/components/card/OverviewCard'
import OverviewActivityChart from '@/components/chart/OverviewActivityChart'
import DashboardDateFilters from './DashboardDateFilters'
import {
  CaptionImage,
  DashboardPageHeader,
  DashboardStatus,
  PanelBody,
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useTimeZone } from '@/components/TimeZoneContext'
import type { MetricKind, PopularCaption } from '@/types/overview'
import type { DashboardDateSelection } from '@/utils/dashboard-date-range'
import type { PublicOverviewDashboard as DashboardData } from '@/types/public-overview'
import { ACTIVITY_KINDS, OVERVIEW_ACTIVITY_LIMIT } from '@/utils/overview'

const metrics = [
  { key: 'users', title: 'Active members', icon: Users, verb: 'active' },
  {
    key: 'captions',
    title: 'Public captions',
    icon: MessageSquare,
    verb: 'created',
  },
  { key: 'images', title: 'Public images', icon: ImageIcon, verb: 'uploaded' },
  { key: 'votes', title: 'Votes', icon: Heart, verb: 'cast' },
  { key: 'shares', title: 'Shares', icon: Share2, verb: 'shared' },
  { key: 'screenshots', title: 'Screenshots', icon: Camera, verb: 'taken' },
] satisfies {
  key: MetricKind
  title: string
  icon: typeof Users
  verb: string
}[]

export default function PublicOverviewDashboard() {
  const { timeZone } = useTimeZone()
  const { selection, setSelection } = useDashboardSelection()
  const { data, loading, error, refresh } =
    useDashboardResource<DashboardData>('/api/overview')
  const [selectedCaption, setSelectedCaption] = useState<PopularCaption | null>(
    null
  )

  const activity = data?.activity.data
  const snapshotDate =
    data?.source.kind === 'snapshot'
      ? new Date(data.source.asOf).toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          timeZone: 'UTC',
        })
      : null
  const periodLabel = 'selected date range'
  const changeDates = (value: DashboardDateSelection) => {
    setSelectedCaption(null)
    setSelection(value)
  }
  const totalActions = ACTIVITY_KINDS.reduce(
    (total, kind) => total + (data?.stats[kind].period ?? 0),
    0
  )
  const dateTime = (stamp: string) =>
    new Date(stamp).toLocaleString('en-US', {
      timeZone,
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    })

  return (
    <div className="page-shell animate-in fade-in slide-in-from-bottom-2 duration-500">
      <DashboardPageHeader
        title="Community overview"
        subtitle="Content, community, and activity at a glance."
        loading={loading}
        onRefresh={refresh}
        actions={
          <Button size="sm" asChild>
            <Link href="/admin">Open admin workspace</Link>
          </Button>
        }
      />
      <DashboardDateFilters
        range={data?.range}
        selection={selection}
        onChange={changeDates}
      />
      <DashboardStatus
        range={data?.range}
        source={data?.source}
        updatedAt={data?.updatedAt}
        loading={loading}
        error={error}
        timeZone={timeZone}
      />
      {snapshotDate && (
        <p className="rounded-lg border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          Showing the anonymized Supabase snapshot dated {snapshotDate}. Presets
          end on the latest date in this dataset.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
        {metrics.map(({ key, title, icon }) => (
          <OverviewCard
            key={key}
            title={title}
            content={
              key === 'users'
                ? (activity?.activeUsers ?? null)
                : (data?.stats[key].period ?? null)
            }
            contentTitle={
              key === 'users'
                ? `Members with public activity in the ${periodLabel}`
                : `Public ${title.toLowerCase()} in the ${periodLabel}`
            }
            icon={icon}
            isLoading={loading}
            footer={
              key === 'users'
                ? activity
                  ? `${activity.truncated ? 'At least this many observed' : 'Observed'} in the ${periodLabel}`
                  : 'Public count unavailable'
                : data?.stats[key].total != null
                  ? `All-time total: ${data.stats[key].total.toLocaleString()}`
                  : 'Public count unavailable'
            }
          />
        ))}
      </div>
      {!loading && activity?.truncated && (
        <p
          role="status"
          className="rounded-lg border bg-muted/50 p-3 text-xs text-muted-foreground"
        >
          The activity chart and rankings cover the latest{' '}
          {OVERVIEW_ACTIVITY_LIMIT.toLocaleString()} public records per activity
          type in this period. Active-member counts are a minimum; the summary
          totals above cover all publicly accessible records.
        </p>
      )}

      <div className="grid min-w-0 gap-4 xl:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Trophy
                aria-hidden="true"
                className="h-4 w-4 text-muted-foreground"
              />
              Popular captions
            </CardTitle>
            <CardDescription>
              Captions created in the selected range, ranked by total likes.
              Engagement counts reflect the latest available data.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <PanelBody
              loading={loading}
              error={data?.popular.error}
              empty={!data?.popular.data?.length}
              emptyText={
                data
                  ? 'No public captions with likes created in this range.'
                  : 'Public captions will appear when data is available.'
              }
            >
              <div className="overflow-x-auto">
                <table className="table-base w-full">
                  <caption className="sr-only">
                    Top five public captions ranked by likes
                  </caption>
                  <thead className="table-head">
                    <tr>
                      <th scope="col">Id</th>
                      <th scope="col">Caption</th>
                      <th scope="col" className="!text-right">
                        Likes
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data?.popular.data?.map((caption) => (
                      <tr
                        key={caption.id}
                        className="transition-colors hover:bg-muted/40"
                      >
                        <td className="!px-2 text-xs">
                          <button
                            type="button"
                            onClick={() => setSelectedCaption(caption)}
                            title={caption.id}
                            aria-label={`View caption ${caption.id}`}
                            className="rounded-sm text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            {caption.id.slice(0, 8)}
                          </button>
                        </td>
                        <td className="!px-2">
                          <div className="flex min-w-52 items-center gap-3">
                            <CaptionImage url={caption.imageUrl} />
                            <div className="min-w-0 space-y-1">
                              <button
                                type="button"
                                onClick={() => setSelectedCaption(caption)}
                                className="line-clamp-2 rounded-sm text-left text-sm font-medium hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                {caption.content?.trim() || 'Untitled caption'}
                              </button>
                              <p className="text-xs text-muted-foreground">
                                {caption.author}
                                {caption.is_featured && (
                                  <span className="ml-2 rounded-sm border px-1.5 py-0.5 text-[10px] font-medium text-foreground">
                                    Featured
                                  </span>
                                )}
                              </p>
                              <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                                <span>
                                  {caption.shares.toLocaleString()} shares
                                </span>
                                <span>
                                  {caption.screenshots.toLocaleString()}{' '}
                                  screenshots
                                </span>
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="!px-2 text-right font-semibold tabular-nums">
                          {caption.like_count.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </PanelBody>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity
                aria-hidden="true"
                className="h-4 w-4 text-muted-foreground"
              />
              High activity members
            </CardTitle>
            <CardDescription>
              Ranked by public captions, uploads, votes, shares, and screenshots
              in the {periodLabel}.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <PanelBody
              loading={loading}
              error={data?.activity.error}
              empty={!activity?.users.length}
              emptyText={
                data
                  ? 'No publicly visible member activity in this period.'
                  : 'Member activity will appear when data is available.'
              }
            >
              <p className="mb-3 text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">
                  {activity?.activeUsers.toLocaleString()}
                  {activity?.truncated ? '+' : ''}
                </span>{' '}
                active members in this period
              </p>
              <div className="overflow-x-auto">
                <table className="table-base w-full">
                  <caption className="sr-only">
                    Top five anonymous members ranked by recorded public actions
                  </caption>
                  <thead className="table-head">
                    <tr>
                      <th scope="col">Id</th>
                      <th scope="col">Member</th>
                      <th scope="col" className="!text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {activity?.users.map((user) => (
                      <tr
                        key={user.id}
                        className="transition-colors hover:bg-muted/40"
                      >
                        <td
                          className="!px-2 text-xs text-muted-foreground"
                          title={user.id}
                        >
                          {user.id.slice(0, 8)}
                        </td>
                        <td className="!px-2">
                          <div className="min-w-48 space-y-1">
                            <p className="text-sm font-medium">{user.name}</p>
                            <p className="flex flex-wrap gap-x-2 text-[11px] leading-relaxed text-muted-foreground">
                              <span>
                                {user.captions.toLocaleString()} captions
                              </span>
                              <span>
                                {user.images.toLocaleString()} uploads
                              </span>
                              <span>{user.votes.toLocaleString()} votes</span>
                              <span>{user.shares.toLocaleString()} shares</span>
                              <span>
                                {user.screenshots.toLocaleString()} screenshots
                              </span>
                            </p>
                          </div>
                        </td>
                        <td className="!px-2 text-right">
                          <p className="font-semibold tabular-nums">
                            {user.total.toLocaleString()}
                          </p>
                          <time
                            dateTime={user.lastActive}
                            className="mt-1 block whitespace-nowrap text-[10px] text-muted-foreground"
                            title={`Last public activity: ${dateTime(user.lastActive)} ${timeZone}`}
                          >
                            {dateTime(user.lastActive)}
                          </time>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </PanelBody>
          </CardContent>
        </Card>
      </div>

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Activity over time</CardTitle>
            <CardDescription>
              Daily public activity · {timeZone}. Select a legend item to show
              or hide it.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <PanelBody
              loading={loading}
              error={data?.activity.error}
              empty={
                !activity?.series.some(
                  (day) =>
                    day.captions +
                      day.images +
                      day.votes +
                      day.shares +
                      day.screenshots >
                    0
                )
              }
              emptyText={
                data
                  ? 'No public activity recorded in this period.'
                  : 'The activity chart will appear when data is available.'
              }
            >
              {activity && <OverviewActivityChart series={activity.series} />}
            </PanelBody>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Activity mix</CardTitle>
            <CardDescription>
              Available counts of public actions in the {periodLabel}.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <PanelBody
              loading={loading}
              empty={!data}
              emptyText="The activity breakdown will appear when data is available."
            >
              <div className="space-y-5">
                {metrics
                  .filter((metric) => metric.key !== 'users')
                  .map(({ key, title, icon: Icon }) => {
                    const count = data?.stats[key].period
                    return (
                      <div key={key} className="space-y-2">
                        <div className="flex items-center justify-between gap-3 text-sm">
                          <span className="inline-flex items-center gap-2 text-muted-foreground">
                            <Icon aria-hidden="true" className="h-4 w-4" />
                            {title}
                          </span>
                          <span className="font-medium tabular-nums">
                            {count == null
                              ? 'Unavailable'
                              : count.toLocaleString()}
                          </span>
                        </div>
                        <div
                          aria-hidden="true"
                          className="h-1.5 overflow-hidden rounded-sm bg-muted"
                        >
                          <div
                            className="h-full rounded-sm bg-primary transition-all duration-500"
                            style={{
                              width: `${totalActions && count != null ? (count / totalActions) * 100 : 0}%`,
                            }}
                          />
                        </div>
                      </div>
                    )
                  })}
              </div>
            </PanelBody>
          </CardContent>
        </Card>
      </div>

      <Dialog
        open={selectedCaption !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedCaption(null)
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Public caption</DialogTitle>
            <DialogDescription>Caption {selectedCaption?.id}</DialogDescription>
          </DialogHeader>
          {selectedCaption && (
            <div className="space-y-4">
              <CaptionImage
                key={selectedCaption.id}
                url={selectedCaption.imageUrl}
                alt="Image associated with this public caption"
                large
              />
              <p className="text-lg font-medium">
                {selectedCaption.content || 'Untitled caption'}
              </p>
              <p className="text-sm text-muted-foreground">
                {selectedCaption.author}
              </p>
              <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                <span>{selectedCaption.like_count.toLocaleString()} likes</span>
                <span>{selectedCaption.shares.toLocaleString()} shares</span>
                <span>
                  {selectedCaption.screenshots.toLocaleString()} screenshots
                </span>
              </div>
            </div>
          )}
          {selectedCaption && (
            <Link
              className="text-sm text-primary underline"
              href={'/report?type=caption&id=' + selectedCaption.id}
            >
              Report this caption
            </Link>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
