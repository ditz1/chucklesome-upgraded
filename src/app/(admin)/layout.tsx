import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import Menu from './(menu)'

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const client = await createClient()
  const {
    data: { user },
  } = await client.auth.getUser()
  if (!user) redirect('/sign-in')
  const { data } = await client
    .from('profiles')
    .select('is_superadmin')
    .eq('id', user.id)
    .maybeSingle()
  if (!data?.is_superadmin)
    redirect('/sign-in?error=Superadmin%20access%20required.')
  return <Menu email={user.email}>{children}</Menu>
}
