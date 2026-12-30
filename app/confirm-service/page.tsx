import type { Metadata } from 'next'
import { HomeownerConfirmation } from '@/components/homeowner-confirmation'

export const metadata: Metadata = { title: 'Confirm Garage Door Service', robots: { index: false, follow: false } }
export default function ConfirmServicePage() { return <HomeownerConfirmation /> }
