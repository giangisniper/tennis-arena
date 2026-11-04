import type { Brand } from '../shared/ids.ts'
import { deriveUuid } from '../shared/uuid.ts'

/**
 * Identity of venues, sections and seats.
 *
 * A seat's identity is the pair (venue id, seat code) and nothing else. The code is a logical
 * address (section, row, number). It is NOT derived from coordinates, from the generator's output
 * order, or from any rendering index, so changing or regenerating geometry cannot change it.
 */
export type VenueId = Brand<string, 'VenueId'>
export type SectionId = Brand<string, 'SectionId'>
export type SeatId = Brand<string, 'SeatId'>
export type SeatCode = Brand<string, 'SeatCode'>

/** Fixed forever. Changing it would change every seat id. */
export const SEAT_ID_NAMESPACE = '2a98872d-e64c-4c09-a276-4b192f2d5b35'

export const VENUE_CODE_PATTERN = /^[A-Z]{2,5}$/
export const SECTION_CODE_PATTERN = /^[A-Z0-9]{1,8}$/

export function deriveSeatId(venueId: string, seatCode: string): SeatId {
  return deriveUuid(SEAT_ID_NAMESPACE, `${venueId}|seat|${seatCode}`) as SeatId
}

export function deriveSectionId(venueId: string, sectionCode: string): SectionId {
  return deriveUuid(SEAT_ID_NAMESPACE, `${venueId}|section|${sectionCode}`) as SectionId
}

const A = 65
/** Row 0 is the row nearest the court: A, B, ... Z, AA, AB, ... (up to ZZ). */
export const MAX_ROWS = 26 + 26 * 26

export function rowLabel(rowIndex: number): string {
  if (!Number.isInteger(rowIndex) || rowIndex < 0 || rowIndex >= MAX_ROWS) {
    throw new RangeError(`Row index out of range: ${rowIndex}`)
  }
  if (rowIndex < 26) return String.fromCharCode(A + rowIndex)
  const first = Math.floor((rowIndex - 26) / 26)
  const second = (rowIndex - 26) % 26
  return String.fromCharCode(A + first) + String.fromCharCode(A + second)
}

export function rowIndexFromLabel(label: string): number | null {
  if (!/^[A-Z]{1,2}$/.test(label)) return null
  if (label.length === 1) return label.charCodeAt(0) - A
  return 26 + (label.charCodeAt(0) - A) * 26 + (label.charCodeAt(1) - A)
}

/** Fixed minimum width of 2; never depends on how many seats the row has. */
export function formatSeatNumber(seatNumber: number): string {
  if (!Number.isInteger(seatNumber) || seatNumber < 1) {
    throw new RangeError(`Seat number must be a positive integer: ${seatNumber}`)
  }
  return String(seatNumber).padStart(2, '0')
}

export function makeSeatCode(
  venueCode: string,
  sectionCode: string,
  rowIndex: number,
  seatNumber: number,
): SeatCode {
  return `${venueCode}-${sectionCode}-${rowLabel(rowIndex)}-${formatSeatNumber(seatNumber)}` as SeatCode
}

export interface ParsedSeatCode {
  readonly venueCode: string
  readonly sectionCode: string
  readonly rowIndex: number
  readonly seatNumber: number
}

export function parseSeatCode(code: string): ParsedSeatCode | null {
  const match = /^([A-Z]{2,5})-([A-Z0-9]{1,8})-([A-Z]{1,2})-(\d{2,})$/.exec(code)
  if (!match) return null
  const rowIndex = rowIndexFromLabel(match[3]!)
  const seatNumber = Number(match[4])
  if (rowIndex === null || seatNumber < 1) return null
  return { venueCode: match[1]!, sectionCode: match[2]!, rowIndex, seatNumber }
}
