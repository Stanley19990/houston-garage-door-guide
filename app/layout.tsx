import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'Houston Garage Door Guide | 2026 Repair Costs', template: '%s | Houston Garage Door Guide' },
  description: 'Houston garage door repair planning guide with published price references, cost factors, and homeowner safety information.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000')),
  alternates: { canonical: '/' },
  openGraph: { title: 'Houston Garage Door Guide', description: 'Compare published Houston garage door planning references and homeowner safety guidance.', type: 'website' },
  twitter: { card: 'summary_large_image', title: 'Houston Garage Door Guide', description: 'Know the price before you call.' },
}
export const viewport: Viewport = { themeColor: '#0a0c10', colorScheme: 'dark' }
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className="bg-background"><body>{children}</body></html>
}
