import { ImageResponse } from 'next/og'

export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ display: 'flex', width: '100%', height: '100%', padding: 72, flexDirection: 'column', justifyContent: 'space-between', background: '#0a0c10', color: '#f6f5f2' }}>
        <div style={{ display: 'flex', color: '#ffb347', fontSize: 24, letterSpacing: 5 }}>HOUSTON / HOMEOWNER GUIDE</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ display: 'flex', fontSize: 68, fontWeight: 700 }}>Garage door costs,</div>
          <div style={{ display: 'flex', fontSize: 68, fontWeight: 700, color: '#ffb347' }}>made easier to compare.</div>
          <div style={{ display: 'flex', marginTop: 18, color: '#b6b8bf', fontSize: 28 }}>Houston price references · Homeowner safety guides</div>
        </div>
        <div style={{ display: 'flex', fontSize: 24, color: '#a6a8af' }}>Houston Garage Door Guide</div>
      </div>
    ),
    { ...size },
  )
}
