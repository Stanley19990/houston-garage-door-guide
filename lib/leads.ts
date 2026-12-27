export type LeadStatus = 'new' | 'contacted' | 'quoted' | 'sold' | 'spam'

export interface Lead {
  id: string
  created_at: string
  name: string
  phone: string
  email: string | null
  zip: string
  job_type: string
  urgency: string
  message: string | null
  source_path: string | null
  status: LeadStatus
}
