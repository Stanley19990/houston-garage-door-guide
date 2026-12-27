import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { InboxLogin } from '@/components/inbox-login'
import { isInboxAuthed } from '@/lib/inbox-auth'

export const metadata: Metadata = {
  title: 'Lead Inbox Sign In',
  description: 'Private sign-in for the Houston Garage Door Guide lead inbox.',
  robots: { index: false, follow: false },
}

export const dynamic = 'force-dynamic'

export default async function LeadInboxLoginPage() {
  if (await isInboxAuthed()) redirect('/lead-inbox')
  return <InboxLogin />
}
