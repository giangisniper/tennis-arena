import type { BandSpec, LayoutSpec } from '@/domain/venue/layout-spec'
import { SEAT_CUSHION_HEIGHT_M } from './seat-world'

/**
 * Geometry of each seating band, derived from the layout spec the seats were generated from.
 * Heights are TREAD (floor) heights: a seat's cushion centre sits SEAT_CUSHION_HEIGHT_M above the
 * tread it stands on, so the architecture and the seats can never drift apart.
 */
export interface TierGeometry {
  readonly band: BandSpec
  readonly index: number
  /** Offset (from the reference curve) of the front edge of the first row. */
  readonly inner: number
  /** Offset of the back edge of the last row. */
  readonly outer: number
  readonly rows: number
  readonly depth: number
  /** Tread height of the first and last row. */
  readonly floorFirst: number
  readonly floorLast: number
  /** Offset of the front edge of a row (rows are `depth` metres deep). */
  rowFront(row: number): number
  rowBack(row: number): number
  /** Tread height of a row. */
  floor(row: number): number
}

export function tierGeometries(spec: LayoutSpec): TierGeometry[] {
  return spec.bands.map((band, index) => {
    const floor = (row: number): number =>
      band.baseElevationM + row * band.riserM - SEAT_CUSHION_HEIGHT_M
    const rowFront = (row: number): number =>
      band.firstRowOffsetM + row * band.rowDepthM - band.rowDepthM / 2
    const rowBack = (row: number): number => rowFront(row) + band.rowDepthM
    return {
      band,
      index,
      inner: rowFront(0),
      outer: rowBack(band.rows - 1),
      rows: band.rows,
      depth: band.rowDepthM,
      floorFirst: floor(0),
      floorLast: floor(band.rows - 1),
      rowFront,
      rowBack,
      floor,
    }
  })
}

/** Height of the court-level deck under the courtside seats (their tread). */
export function courtDeckHeight(spec: LayoutSpec): number {
  const first = spec.bands[0]
  return first ? first.baseElevationM - SEAT_CUSHION_HEIGHT_M : 0
}
