import { notFound } from 'next/navigation'
import ConsoleSectionDashboard from '@/components/overview/ConsoleSectionDashboard'
import {
  CONSOLE_SECTION_SLUGS,
  isConsoleSection,
} from '@/utils/console-sections'

type Props = { params: Promise<{ section: string }> }

export const dynamicParams = false

export function generateStaticParams() {
  return CONSOLE_SECTION_SLUGS.map((section) => ({ section }))
}

export default async function SectionPage({ params }: Props) {
  const { section } = await params
  if (!isConsoleSection(section)) notFound()
  return <ConsoleSectionDashboard key={section} section={section} />
}
