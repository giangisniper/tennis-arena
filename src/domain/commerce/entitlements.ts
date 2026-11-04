import type { ProfileId } from '../shared/ids.ts'
import type { ProductId } from './ids.ts'

/**
 * The ONLY things a paid product may ever grant (ADR 0006, docs/commerce/cosmetics-policy.md).
 * Every capability is cosmetic. None may touch points, ranking, seat eligibility, seat priority,
 * competition chances or discoverability.
 *
 * Voluntary support is deliberately NOT a product and grants nothing (founder decision 3).
 * `supporter_badge` is a paid cosmetic item, not recognition for a voluntary contribution.
 */
export const COSMETIC_CAPABILITIES = [
  'avatar_skin',
  'avatar_accessory',
  'profile_theme',
  'seat_skin',
  'seat_visual_effect',
  'supporter_badge',
  'self_stats_view',
] as const

export type CosmeticCapability = (typeof COSMETIC_CAPABILITIES)[number]

export type EntitlementSource = 'purchase' | 'subscription' | 'gift'

/** A cosmetic right held by one profile. Carries no reference to any community entity. */
export interface DigitalEntitlement {
  readonly id: string
  readonly profileId: ProfileId
  readonly capability: CosmeticCapability
  readonly productId: ProductId
  readonly source: EntitlementSource
  readonly validFrom: string
  readonly validTo?: string
  readonly revokedAt?: string
  readonly revokeReason?: string
}

/** Field list used by the wall tests (W8) to prove the entitlement type has no community links. */
export const DIGITAL_ENTITLEMENT_FIELDS = [
  'id',
  'profileId',
  'capability',
  'productId',
  'source',
  'validFrom',
  'validTo',
  'revokedAt',
  'revokeReason',
] as const satisfies readonly (keyof DigitalEntitlement)[]
