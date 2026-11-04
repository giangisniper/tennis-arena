/**
 * Closed vocabularies of the seat domain.
 *
 * IMPORTANT: the position of each value in these arrays is its numeric code in the binary layout
 * and occupancy formats (docs/seat-layout-format.md). The arrays are APPEND-ONLY. Never reorder or
 * remove a value; adding one at the end is a backwards-compatible (minor) format change.
 */
export const SEAT_TIERS = [
  'standard',
  'premium',
  'front_row',
  'courtside',
  'vip_box',
  'sponsor_box',
] as const
export type SeatTier = (typeof SEAT_TIERS)[number]

/** Who may ever hold the seat. Orthogonal to the tier and to the dynamic status. */
export const SEAT_INVENTORIES = [
  'community',
  'sponsor_reserved',
  'sponsor_prize_pool',
  'house',
  'withheld',
] as const
export type SeatInventory = (typeof SEAT_INVENTORIES)[number]

/** Dynamic occupancy state of a seat. The dynamic layer never touches identity or geometry. */
export const SEAT_STATUSES = [
  'locked',
  'available',
  'held',
  'claimed',
  'sponsor',
  'withheld',
] as const
export type SeatStatus = (typeof SEAT_STATUSES)[number]

export const SEAT_ZONES = ['courtside', 'lower', 'suite', 'middle', 'upper'] as const
export type SeatZone = (typeof SEAT_ZONES)[number]

/** Compass stands. North is -Z in the venue coordinate system (docs/venue-data-model.md). */
export const STANDS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const
export type Stand = (typeof STANDS)[number]

export const SECTION_KINDS = ['seating', 'box'] as const
export type SectionKind = (typeof SECTION_KINDS)[number]

function codeOf<T extends string>(values: readonly T[], value: T): number {
  const index = values.indexOf(value)
  if (index < 0) throw new RangeError(`Unknown value: ${value}`)
  return index
}

export const tierCode = (tier: SeatTier): number => codeOf(SEAT_TIERS, tier)
export const inventoryCode = (inventory: SeatInventory): number =>
  codeOf(SEAT_INVENTORIES, inventory)
export const statusCode = (status: SeatStatus): number => codeOf(SEAT_STATUSES, status)

export function tierFromCode(code: number): SeatTier | undefined {
  return SEAT_TIERS[code]
}
export function inventoryFromCode(code: number): SeatInventory | undefined {
  return SEAT_INVENTORIES[code]
}
export function statusFromCode(code: number): SeatStatus | undefined {
  return SEAT_STATUSES[code]
}

export function isSponsorInventory(inventory: SeatInventory): boolean {
  return inventory === 'sponsor_reserved' || inventory === 'sponsor_prize_pool'
}

/**
 * Sponsor inventory classes exist only in the sponsor_box tier, and the sponsor_box tier holds
 * nothing ordinary fans can claim. Sponsor seats are therefore structurally separate from
 * community seats (ADR 0006, founder decisions 2 and 9).
 */
export function isTierInventoryCompatible(tier: SeatTier, inventory: SeatInventory): boolean {
  if (tier === 'sponsor_box') return inventory !== 'community'
  return !isSponsorInventory(inventory)
}
