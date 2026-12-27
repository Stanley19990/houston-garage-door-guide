import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'Houston Garage Door Guide | 2026 Repair Costs', template: '%s | Houston Garage Door Guide' },
  description: 'Independent Houston garage door repair cost guide. Compare verified 2026 estimates for springs, openers, new doors and emergency repairs.',
  metadataBase: new URL('https://houston-garage-door-costs.vercel.app'),
  openGraph: { title: 'Houston Garage Door Guide', description: 'Know the price before you call. Independent 2026 Houston garage door cost estimates.', type: 'website' },
  twitter: { card: 'summary_large_image', title: 'Houston Garage Door Guide', description: 'Know the price before you call.' },
}
export const viewport: Viewport = { themeColor: '#0a0c10', colorScheme: 'dark' }
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className="bg-background"><body>{children}</body></html>
}
