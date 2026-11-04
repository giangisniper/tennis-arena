import type { SeatInventory, SeatStatus, SeatTier, SeatZone, Stand } from '@/domain/seats/enums'

/** Human-readable names. Statuses are demo-qualified wherever a person could mistake them for real. */
export const STATUS_LABELS: Readonly<Record<SeatStatus, string>> = {
  locked: 'Not open yet',
  available: 'Available',
  held: 'Held',
  claimed: 'Claimed (demo)',
  sponsor: 'Sponsor reserved',
  withheld: 'Withheld',
}

export const TIER_LABELS: Readonly<Record<SeatTier, string>> = {
  standard: 'Standard',
  premium: 'Premium',
  front_row: 'Front row',
  courtside: 'Courtside',
  vip_box: 'VIP box',
  sponsor_box: 'Sponsor box',
}

export const ZONE_LABELS: Readonly<Record<SeatZone, string>> = {
  courtside: 'Courtside',
  lower: 'Lower bowl',
  suite: 'Suite level',
  middle: 'Middle bowl',
  upper: 'Upper bowl',
}

export const INVENTORY_LABELS: Readonly<Record<SeatInventory, string>> = {
  community: 'Community',
  sponsor_reserved: 'Sponsor reserved',
  sponsor_prize_pool: 'Sponsor prize pool',
  house: 'House',
  withheld: 'Withheld',
}

export const STAND_LABELS: Readonly<Record<Stand, string>> = {
  N: 'North',
  NE: 'North-East',
  E: 'East',
  SE: 'South-East',
  S: 'South',
  SW: 'South-West',
  W: 'West',
  NW: 'North-West',
}
