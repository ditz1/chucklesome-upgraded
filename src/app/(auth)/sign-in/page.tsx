import AccountForm from '@/components/AccountForm'
import { authDestination } from '@/utils/auth-destination'

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>
}) {
  const { next, error } = await searchParams
  return (
    <AccountForm
      mode="sign-in"
      next={authDestination(next)}
      initialError={error}
    />
  )
}
