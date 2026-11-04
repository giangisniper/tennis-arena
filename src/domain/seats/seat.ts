import type { SeatCode, SeatId, SectionId, VenueId } from './ids.ts'
import type { SeatInventory, SeatTier } from './enums.ts'

/**
 * The LOGICAL seat: identity and classification only.
 *
 * It deliberately contains no coordinates (those live in the layout, addressed by seat code), no
 * occupancy (dynamic, separate) and no owner (ownership is an append-only event history,
 * see assignment.ts). `layoutVersion` records which layout version this record was derived from.
 */
export interface Seat {
  readonly id: SeatId
  readonly code: SeatCode
  readonly venueId: VenueId
  readonly sectionId: SectionId
  readonly sectionCode: string
  readonly tier: SeatTier
  /** Row label, A = nearest the court. */
  readonly row: string
  readonly seatNumber: number
  readonly inventory: SeatInventory
  readonly layoutVersion: number
}
