import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import type { LucideIcon } from 'lucide-react'

interface IOverviewCard {
  title: string
  description?: string | undefined
  content: number | null
  contentTitle?: string
  footer?: string | undefined
  icon?: LucideIcon | undefined
  isLoading?: boolean
}

export default function OverviewCard({
  title,
  description,
  content,
  contentTitle = 'All-time total',
  footer,
  icon: Icon,
  isLoading = false,
}: IOverviewCard) {
  const formattedContent = content === null ? '—' : content.toLocaleString()

  return (
    <Card
      className="h-full min-w-0 transition-colors hover:border-primary/40"
      aria-busy={isLoading}
    >
      <CardHeader className="p-4 pb-2">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            {title}
          </CardTitle>
          {Icon && <Icon aria-hidden="true" className="h-4 w-4 text-primary" />}
        </div>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="px-4 pb-3 pt-2">
        {isLoading ? (
          <Skeleton className="h-9 w-24" />
        ) : (
          <p
            className="text-3xl font-semibold tabular-nums tracking-tight text-foreground"
            title={content === null ? "Couldn't load this total" : contentTitle}
          >
            {formattedContent}
          </p>
        )}
      </CardContent>
      <CardFooter className="px-4 pb-4 text-xs tracking-normal">
        {isLoading ? <Skeleton className="h-3 w-32" /> : <p>{footer}</p>}
      </CardFooter>
    </Card>
  )
}
