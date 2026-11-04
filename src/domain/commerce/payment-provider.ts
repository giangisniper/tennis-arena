import type { ProfileId } from '../shared/ids.ts'
import type { ProductId } from './ids.ts'
import type { Money } from './money.ts'

/**
 * Provider-neutral payment boundary. No real implementation exists, and none may be added until
 * the activation gate (docs/commerce/activation-checklist.md) is satisfied and the founder has
 * authorized it in writing. The only implementation in the repository is the dev-only
 * MockPaymentProvider (src/dev), which never touches the network.
 */
export interface CheckoutItem {
  readonly productId: ProductId
  readonly quantity: number
}

export interface CheckoutRequest {
  readonly profileId: ProfileId
  readonly items: readonly CheckoutItem[]
  /** Makes retries safe: the same key must never create two charges. */
  readonly idempotencyKey: string
}

export interface CheckoutSession {
  readonly provider: string
  readonly sessionRef: string
  readonly redirectUrl?: string
}

export type ProviderEventType =
  | 'payment_succeeded'
  | 'payment_failed'
  | 'refund_succeeded'
  | 'subscription_updated'
  | 'subscription_canceled'

export interface ProviderEvent {
  /** Provider event id; the idempotency key of the webhook inbox. */
  readonly eventId: string
  readonly type: ProviderEventType
  readonly paymentRef?: string
  readonly subscriptionRef?: string
  readonly occurredAt: string
}

export type RefundReason =
  'customer_request' | 'withdrawal_right' | 'duplicate' | 'fraud' | 'service_issue'

export interface RefundResult {
  readonly refundRef: string
  readonly amount: Money
  readonly status: 'succeeded' | 'pending' | 'failed'
}

export interface PaymentProvider {
  readonly id: string
  createCheckout(request: CheckoutRequest): Promise<CheckoutSession>
  /** Must verify the provider signature and reject anything unverifiable. */
  parseWebhook(rawBody: Uint8Array, headers: Headers): Promise<ProviderEvent>
  refund(paymentRef: string, amount: Money, reason: RefundReason): Promise<RefundResult>
  cancelSubscription(subscriptionRef: string, at: 'now' | 'period_end'): Promise<void>
}
