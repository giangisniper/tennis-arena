/**
 * Sponsor inventory stubs (types only; fleshed out in M1). Sponsorship is modelled but NOT sold:
 * `docs/partners/` holds the design and `sponsorSalesEnabled` stays false (ADR 0006).
 *
 * Sponsor seats are a distinct inventory class and are never claimable through the ordinary
 * community path. Sponsors cannot buy points, ranking, winners or fan data.
 */
import type { SeatInventory } from '../seats/enums.ts'

/** The canonical inventory vocabulary lives in the seat domain (M1); this is an alias. */
export type SeatInventoryClass = SeatInventory

export type AdPlacementKind =
  'led_board' | 'courtside_board' | 'court_surface' | 'facade' | 'box_signage'

export interface AdPlacement {
  readonly id: string
  readonly venueSlug: string
  readonly code: string
  readonly kind: AdPlacementKind
  readonly widthMeters: number
  readonly heightMeters: number
}

export type AdBookingStatus = 'draft' | 'approved' | 'live' | 'ended' | 'cancelled'

export interface AdBooking {
  readonly id: string
  readonly placementId: string
  readonly sponsorId: string
  readonly creativeRef: string
  readonly startsAt: string
  readonly endsAt: string
  readonly status: AdBookingStatus
  /** Sponsored content is always labelled in the UI. */
  readonly disclosureLabel: 'Partner' | 'Sponsored'
}

export interface SponsorInventory {
  placements(venueSlug: string): readonly AdPlacement[]
  bookings(placementId: string): readonly AdBooking[]
}
