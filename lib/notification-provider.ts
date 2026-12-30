export type NotificationChannel = 'email' | 'sms'

export interface NotificationMessage {
  to: string
  subject?: string
  text: string
  idempotencyKey: string
  attachments?: { filename: string; content: string; contentType: string }[]
}

export interface NotificationProvider {
  readonly name: string
  send(channel: NotificationChannel, message: NotificationMessage): Promise<{ providerMessageId?: string }>
}

export function notificationProviderStatus() {
  const requested = 'resend'
  const configured = Boolean(process.env.RESEND_API_KEY?.trim() && process.env.LEAD_EMAIL_FROM?.trim())
  return {
    configured,
    provider: requested,
    reason: configured ? 'Resend is configured for email delivery.' : 'Create a Resend account, add an API key, and verify the sender domain/address. Queued email remains unsent until then.',
  }
}

export function getNotificationProvider(): NotificationProvider | null {
  const apiKey = process.env.RESEND_API_KEY?.trim()
  const from = process.env.LEAD_EMAIL_FROM?.trim()
  if (!apiKey || !from) return null
  return {
    name: 'resend',
    async send(channel, message) {
      if (channel !== 'email') throw new Error('Resend email adapter only supports email.')
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': message.idempotencyKey },
        body: JSON.stringify({
          from,
          to: [message.to],
          subject: message.subject || 'New service request',
          text: message.text,
          attachments: message.attachments?.map(({ filename, content, contentType }) => ({ filename, content, content_type: contentType })),
        }),
        signal: AbortSignal.timeout(15000),
      })
      const result = await response.json().catch(() => ({})) as { id?: string; message?: string }
      if (!response.ok) throw new Error(result.message || `Resend returned HTTP ${response.status}.`)
      return { providerMessageId: result.id }
    },
  }
}
