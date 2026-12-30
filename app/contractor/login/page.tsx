import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { ContractorLogin } from '@/components/contractor-login'
import { getContractorIdentity } from '@/lib/contractor-auth'

export const metadata: Metadata = { title: 'Contractor Sign In', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

export default async function ContractorLoginPage() {
  if (await getContractorIdentity()) redirect('/contractor')
  return <ContractorLogin />
}
