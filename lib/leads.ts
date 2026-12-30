export type LeadStatus = 'new' | 'contacted' | 'quoted' | 'sold' | 'spam' | 'qualifying' | 'qualified' | 'unassigned' | 'assigned' | 'in_progress' | 'scheduled' | 'serviced' | 'completed' | 'lost' | 'cancelled' | 'unqualified'

export interface Lead {
  id: string
  created_at: string
  name: string
  phone: string
  email: string | null
  zip: string
  city: string | null
  service_address: string | null
  job_type: string
  urgency: string
  message: string | null
  issue_answers: Record<string, string> | null
  additional_instructions: string | null
  preferred_date: string | null
  preferred_window: string | null
  appointment_status: 'pending' | 'confirmed' | 'declined'
  sharing_consent_at?: string | null
  homeowner_completion_status?: 'pending' | 'confirmed' | 'disputed' | null
  qualification_status?: 'pending' | 'qualified' | 'unqualified' | 'duplicate' | 'spam'
  qualification_reason?: string | null
  duplicate_of?: string | null
  lead_assignments?: {
    id: string
    contractor_id: string
    assignment_sequence: number
    status: string
    agreed_price_cents?: number
    agreed_currency?: string
    billing_trigger?: 'accepted_qualified_lead' | 'qualified_lead_delivered'
    expires_at: string | null
    contractors: { company_name: string }[] | null
  }[]
  activity?: { id: string; activity_type: string; description: string; created_at: string }[]
  image_paths: string[]
  photo_urls?: string[]
  source_path: string | null
  status: LeadStatus
  notes: string | null
}
