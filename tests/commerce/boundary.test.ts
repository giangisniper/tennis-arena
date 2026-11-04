import { afterEach, describe, expect, it, vi } from 'vitest'
import { createEmptyCatalog, money } from '@/domain/commerce'
import type { ProductId } from '@/domain/commerce'
import type { ProfileId } from '@/domain/shared/ids'
import {
  DEFAULT_UNOFFICIAL_LEGAL,
  isCommercialUseAllowed,
  type VenueLegal,
} from '@/domain/venue/commercial-use'
import { MockPaymentProvider } from '../../src/dev/mock-payment-provider.ts'

const profile = 'profile-1' as ProfileId
const product = 'product-1' as ProductId

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('MockPaymentProvider (dev-only, no network)', () => {
  it('never touches the network', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('network is forbidden'))
    const provider = new MockPaymentProvider()

    const session = await provider.createCheckout({
      profileId: profile,
      items: [{ productId: product, quantity: 1 }],
      idempotencyKey: 'k1',
    })
    const event = await provider.parseWebhook(
      new TextEncoder().encode(JSON.stringify({ eventId: 'e1', type: 'payment_succeeded' })),
      new Headers({ 'x-mock-signature': 'valid' }),
    )
    const refund = await provider.refund('mock_pay_1', money(500), 'customer_request')
    await provider.cancelSubscription('mock_sub_1', 'period_end')

    expect(fetchSpy).not.toHaveBeenCalled()
    expect(session.sessionRef).toMatch(/^mock_cs_\d{4}$/)
    expect(session.redirectUrl).toBeUndefined()
    expect(event.eventId).toBe('e1')
    expect(refund.status).toBe('succeeded')
    expect(Object.keys(refund).sort()).toEqual(['amount', 'refundRef', 'status'])
  })

  it('refuses to be constructed in production', () => {
    vi.stubEnv('NODE_ENV', 'production')
    expect(() => new MockPaymentProvider()).toThrow(/production/)
  })

  it('rejects empty checkouts, unsigned webhooks, unknown events and non-mock references', async () => {
    const provider = new MockPaymentProvider()
    await expect(
      provider.createCheckout({ profileId: profile, items: [], idempotencyKey: 'k' }),
    ).rejects.toThrow()
    await expect(
      provider.parseWebhook(
        new TextEncoder().encode('{"eventId":"e","type":"payment_succeeded"}'),
        new Headers(),
      ),
    ).rejects.toThrow(/signature/)
    await expect(
      provider.parseWebhook(
        new TextEncoder().encode('{"eventId":"e","type":"unknown"}'),
        new Headers({ 'x-mock-signature': 'valid' }),
      ),
    ).rejects.toThrow(/Unknown/)
    await expect(provider.refund('pi_real_123', money(100), 'duplicate')).rejects.toThrow()
    await expect(provider.cancelSubscription('sub_real_123', 'now')).rejects.toThrow()
  })
})

describe('commerce primitives', () => {
  it('money is integer minor units and never negative', () => {
    expect(money(1250)).toEqual({ amountMinor: 1250, currency: 'EUR' })
    expect(() => money(12.5)).toThrow(RangeError)
    expect(() => money(-1)).toThrow(RangeError)
    expect(() => money(Number.NaN)).toThrow(RangeError)
  })

  it('the catalog is empty in M0', () => {
    const catalog = createEmptyCatalog()
    expect(catalog.list()).toEqual([])
    expect(catalog.get(product)).toBeUndefined()
  })
})

describe('venue commercial-use posture', () => {
  it('the default unofficial posture is blocked', () => {
    expect(DEFAULT_UNOFFICIAL_LEGAL.brandMode).toBe('unofficial')
    expect(DEFAULT_UNOFFICIAL_LEGAL.commercialUse).toBe('blocked')
    expect(isCommercialUseAllowed(DEFAULT_UNOFFICIAL_LEGAL)).toBe(false)
  })

  it('an unofficial venue marked allowed is still treated as blocked', () => {
    const legal: VenueLegal = { ...DEFAULT_UNOFFICIAL_LEGAL, commercialUse: 'allowed' }
    expect(isCommercialUseAllowed(legal)).toBe(false)
  })

  it('only a non-unofficial venue that is explicitly allowed may carry commercial surfaces', () => {
    const base = { disclaimer: 'x' }
    expect(
      isCommercialUseAllowed({ ...base, brandMode: 'neutral', commercialUse: 'allowed' }),
    ).toBe(true)
    expect(
      isCommercialUseAllowed({ ...base, brandMode: 'licensed', commercialUse: 'allowed' }),
    ).toBe(true)
    expect(
      isCommercialUseAllowed({ ...base, brandMode: 'neutral', commercialUse: 'blocked' }),
    ).toBe(false)
  })
})
