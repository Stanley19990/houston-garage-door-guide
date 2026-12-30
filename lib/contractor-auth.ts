import { cookies } from 'next/headers'
import { supabaseAuth } from '@/lib/supabase-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'

export const CONTRACTOR_COOKIE = 'hgd_contractor_access'
export const CONTRACTOR_REFRESH_COOKIE = 'hgd_contractor_refresh'
export const CONTRACTOR_COOKIE_MAX_AGE = 60 * 60

export type ContractorIdentity = {
  userId: string
  contractorId: string
  companyName: string
  role: 'owner' | 'manager' | 'staff'
  accessToken: string
}

export async function getContractorIdentity(): Promise<ContractorIdentity | null> {
  const store = await cookies()
  const accessToken = store.get(CONTRACTOR_COOKIE)?.value
  if (!accessToken) return null
  try {
    const { data: { user }, error } = await supabaseAuth().auth.getUser(accessToken)
    if (error || !user) return null
    const { data: membership, error: membershipError } = await supabaseAdmin()
      .from('contractor_users').select('contractor_id, role, status, contractors(company_name, status)')
      .eq('auth_user_id', user.id).maybeSingle()
    if (membershipError || !membership || membership.status !== 'active') return null
    const company = Array.isArray(membership.contractors) ? membership.contractors[0] : membership.contractors
    if (!company?.company_name || company.status !== 'active') return null
    return {
      userId: user.id,
      contractorId: membership.contractor_id,
      companyName: company.company_name,
      role: membership.role,
      accessToken,
    }
  } catch {
    return null
  }
}
