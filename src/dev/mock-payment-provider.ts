import type {
  CheckoutRequest,
  CheckoutSession,
  PaymentProvider,
  ProviderEvent,
  ProviderEventType,
  RefundReason,
  RefundResult,
} from '../domain/commerce/payment-provider.ts'
import type { Money } from '../domain/commerce/money.ts'

/**
 * DEV/TEST-ONLY payment provider. It exists so entitlement and refund logic can be unit-tested
 * later without any payment service.
 *
 *  - In-memory and deterministic. All references are prefixed `mock_`.
 *  - Never opens a network connection and never produces a real URL.
 *  - Refuses to construct when NODE_ENV is 'production'.
 *  - Lives in src/dev; ESLint and tests forbid any shipped code from importing it.
 */
const EVENT_TYPES: readonly ProviderEventType[] = [
  'payment_succeeded',
  'payment_failed',
  'refund_succeeded',
  'subscription_updated',
  'subscription_canceled',
]

export class MockPaymentProvider implements PaymentProvider {
  readonly id = 'mock'
  #sequence = 0

  constructor() {
    if (typeof process !== 'undefined' && process.env.NODE_ENV === 'production') {
      throw new Error('MockPaymentProvider must never be constructed in production.')
    }
  }

  #next(prefix: string): string {
    this.#sequence += 1
    return `mock_${prefix}_${String(this.#sequence).padStart(4, '0')}`
  }

  async createCheckout(request: CheckoutRequest): Promise<CheckoutSession> {
    if (request.items.length === 0) throw new Error('Checkout requires at least one item.')
    return { provider: this.id, sessionRef: this.#next('cs') }
  }

  async parseWebhook(rawBody: Uint8Array, headers: Headers): Promise<ProviderEvent> {
    if (headers.get('x-mock-signature') !== 'valid') {
      throw new Error('Webhook rejected: missing or invalid mock signature.')
    }
    const parsed: unknown = JSON.parse(new TextDecoder().decode(rawBody))
    if (typeof parsed !== 'object' || parsed === null) throw new Error('Malformed webhook body.')
    const body = parsed as Record<string, unknown>
    const eventId = body.eventId
    const type = body.type
    if (typeof eventId !== 'string' || typeof type !== 'string') {
      throw new Error('Malformed webhook body.')
    }
    if (!EVENT_TYPES.includes(type as ProviderEventType)) {
      throw new Error(`Unknown mock event type: ${type}`)
    }
    return { eventId, type: type as ProviderEventType, occurredAt: '1970-01-01T00:00:00.000Z' }
  }

  async refund(paymentRef: string, amount: Money, reason: RefundReason): Promise<RefundResult> {
    if (!paymentRef.startsWith('mock_')) throw new Error('Not a mock payment reference.')
    void reason
    return { refundRef: this.#next('rf'), amount, status: 'succeeded' }
  }

  async cancelSubscription(subscriptionRef: string, at: 'now' | 'period_end'): Promise<void> {
    if (!subscriptionRef.startsWith('mock_')) throw new Error('Not a mock subscription reference.')
    void at
  }
}
