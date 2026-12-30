export type NotificationChannel = 'email' | 'sms'

export interface NotificationMessage {
  to: string
  subject?: string
  text: string
  idempotencyKey: string
}

export interface NotificationProvider {
  readonly name: string
  send(channel: NotificationChannel, message: NotificationMessage): Promise<{ providerMessageId?: string }>
}

export function notificationProviderStatus() {
  const requested = process.env.NOTIFICATION_PROVIDER?.trim() || 'unconfigured'
  return {
    configured: false,
    provider: requested,
    reason: 'No email or SMS provider adapter and credentials are configured. Queued jobs remain unsent.',
  }
}

export function getNotificationProvider(): NotificationProvider | null {
  // Deliberately return no sender until a real provider adapter is configured.
  return null
}
