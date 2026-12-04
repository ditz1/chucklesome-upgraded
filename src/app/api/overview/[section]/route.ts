import { NextRequest, NextResponse } from 'next/server'
import {
  createPublicClient,
  PublicDatabaseConfigurationError,
} from '@/utils/supabase/public'
import { readSnapshotConsoleSection } from '@/services/console-sections.service'
import { readLiveConsoleSection } from '@/services/console-live.service'
import { isConsoleSection } from '@/utils/console-sections'
import {
  DashboardDateRangeError,
  parseDateSelection,
} from '@/utils/dashboard-date-range'

export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'no-store' }

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ section: string }> }
) {
  const { section } = await params
  if (!isConsoleSection(section))
    return NextResponse.json(
      { error: 'This dashboard section does not exist.' },
      { status: 404, headers: noStore }
    )
  const timeZone = request.nextUrl.searchParams.get('timeZone') ?? 'UTC'
  let selection
  try {
    selection = parseDateSelection(request.nextUrl.searchParams)
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'Choose a valid date range.',
      },
      { status: 400, headers: noStore }
    )
  }
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format()
  } catch {
    return NextResponse.json(
      { error: 'Choose a valid timezone.' },
      { status: 400, headers: noStore }
    )
  }

  try {
    const dataSource = process.env.DASHBOARD_DATA_SOURCE || 'snapshot'
    if (dataSource !== 'snapshot' && dataSource !== 'live') {
      return NextResponse.json(
        { error: 'The dashboard data source is not configured correctly.' },
        { status: 503, headers: noStore }
      )
    }
    const data =
      dataSource === 'snapshot'
        ? readSnapshotConsoleSection(section, selection, timeZone)
        : await readLiveConsoleSection(
            createPublicClient(),
            section,
            selection,
            timeZone
          )
    return NextResponse.json(data, {
      headers: {
        'Cache-Control':
          'public, max-age=0, s-maxage=60, stale-while-revalidate=120',
      },
    })
  } catch (error) {
    if (error instanceof DashboardDateRangeError)
      return NextResponse.json(
        { error: error.message },
        { status: 400, headers: noStore }
      )
    if (error instanceof PublicDatabaseConfigurationError)
      return NextResponse.json(
        {
          code: 'DATABASE_NOT_CONFIGURED',
          error:
            'Live data is not connected yet. Configure the hosted Supabase URL and publishable key in Vercel, then redeploy.',
        },
        { status: 503, headers: noStore }
      )
    console.error(`Public dashboard section ${section} failed:`, error)
    return NextResponse.json(
      { error: 'Public dashboard data is temporarily unavailable.' },
      { status: 503, headers: noStore }
    )
  }
}
