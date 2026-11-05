import type { BandSpec, LayoutSpec } from '@/domain/venue/layout-spec'
import { endLiftAt } from '@/domain/venue/lift'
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
  /** End-stand lift (metres) of a row at plan position x; 0 everywhere when the tier is not raised. */
  liftAt(row: number, x: number): number
  /** Tread height of a row at plan position x, including the end-stand lift. */
  floorAt(row: number, x: number): number
  /** True when this tier is raised behind the baselines. */
  readonly raised: boolean
}

export function tierGeometries(spec: LayoutSpec): TierGeometry[] {
  return spec.bands.map((band, index) => {
    const floor = (row: number): number =>
      band.baseElevationM + row * band.riserM - SEAT_CUSHION_HEIGHT_M
    const rowFront = (row: number): number =>
      band.firstRowOffsetM + row * band.rowDepthM - band.rowDepthM / 2
    const rowBack = (row: number): number => rowFront(row) + band.rowDepthM
    const startAbsX = spec.endLiftStartAbsXM ?? spec.curve.halfLengthM - 3.5
    const endAbsX = spec.endLiftEndAbsXM ?? spec.curve.halfLengthM + 0.8
    const liftAt = (_row: number, x: number): number => endLiftAt(band, startAbsX, endAbsX, x)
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
      liftAt,
      floorAt: (row: number, x: number): number => floor(row) + liftAt(row, x),
      raised: band.endLiftM > 0 || band.baseLiftM > 0,
    }
  })
}

/** Height of the court-level deck under the courtside seats (their tread). */
export function courtDeckHeight(spec: LayoutSpec): number {
  const first = spec.bands[0]
  return first ? first.baseElevationM - SEAT_CUSHION_HEIGHT_M : 0
}
