export type LeadStatus = 'new' | 'contacted' | 'quoted' | 'sold' | 'spam'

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
  image_paths: string[]
  photo_urls?: string[]
  source_path: string | null
  status: LeadStatus
  notes: string | null
}
