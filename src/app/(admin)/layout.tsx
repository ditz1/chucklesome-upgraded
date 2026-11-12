import { redirect } from 'next/navigation'

// Administrative screens are unavailable in this public, read-only deployment.
export default function AdminLayout() {
  redirect('/overview')
}
