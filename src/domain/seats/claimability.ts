import type { SeatInventory, SeatStatus, SeatTier } from './enums.ts'

/**
 * Pure claim pre-check for ordinary community members. The database function (later milestone) is
 * the authority; this mirrors its rules so the UI and the mock adapter behave identically.
 *
 * Inventory is checked first: sponsor, house and withheld seats are never claimable by ordinary fans,
 * whatever their dynamic status says.
 */
export type ClaimRefusal =
  | 'sponsor_inventory'
  | 'house_inventory'
  | 'withheld_inventory'
  | 'locked'
  | 'held'
  | 'already_claimed'
  | 'not_available'

export interface ClaimInput {
  readonly tier: SeatTier
  readonly inventory: SeatInventory
  readonly status: SeatStatus
}

export type ClaimDecision =
  | { readonly ok: true; readonly requiresEligibility: boolean }
  | { readonly ok: false; readonly reason: ClaimRefusal }

/** Tiers whose seats need an explicit eligibility rule set before they can be claimed. */
export const ELIGIBILITY_GATED_TIERS: readonly SeatTier[] = ['vip_box']

export function evaluateClaim(input: ClaimInput): ClaimDecision {
  switch (input.inventory) {
    case 'sponsor_reserved':
    case 'sponsor_prize_pool':
      return { ok: false, reason: 'sponsor_inventory' }
    case 'house':
      return { ok: false, reason: 'house_inventory' }
    case 'withheld':
      return { ok: false, reason: 'withheld_inventory' }
    case 'community':
      break
  }
  switch (input.status) {
    case 'available':
      return { ok: true, requiresEligibility: ELIGIBILITY_GATED_TIERS.includes(input.tier) }
    case 'locked':
      return { ok: false, reason: 'locked' }
    case 'held':
      return { ok: false, reason: 'held' }
    case 'claimed':
      return { ok: false, reason: 'already_claimed' }
    case 'sponsor':
    case 'withheld':
      return { ok: false, reason: 'not_available' }
  }
}
