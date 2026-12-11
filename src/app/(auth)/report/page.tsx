import { ReportForm } from '@/components/ReportForm'
import { isUUID } from '@/utils/utils'

export default async function ReportPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; id?: string }>
}) {
  const { type, id } = await searchParams
  const kind = type === 'caption' || type === 'image' ? type : 'bug'
  return (
    <ReportForm
      initialKind={kind}
      initialId={typeof id === 'string' && isUUID(id) ? id : ''}
    />
  )
}
