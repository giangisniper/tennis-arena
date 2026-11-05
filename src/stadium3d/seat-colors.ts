import {
  SEAT_STATUSES,
  SEAT_TIERS,
  type SeatStatus,
  type SeatTier,
  statusFromCode,
  tierFromCode,
} from '@/domain/seats/enums'
import { DIMMED_HEX, STATUS_HEX, TIER_HEX, hexToLinear, type ColorMode } from './palette'

/**
 * Per-seat colour buffer (linear RGB, three floats per seat, in layout index order).
 *
 * One flat Float32Array serves the whole venue; every instanced chunk wraps a `subarray` of it, so a
 * mode change is one pass over the array plus a re-upload flag per chunk. Colours depend only on the
 * seat's tier and status (and the active filter), never on geometry or identity.
 */
export type SeatCategory = SeatStatus | SeatTier

export interface SeatColorSource {
  readonly seatCount: number
  /** Tier code per seat (layout.tier). */
  readonly tier: Uint8Array
  /** Status code per seat (occupancy snapshot). */
  readonly statuses: Uint8Array
}

const STATUS_RGB = new Map(SEAT_STATUSES.map((s) => [s, hexToLinear(STATUS_HEX[s])] as const))
const TIER_RGB = new Map(SEAT_TIERS.map((t) => [t, hexToLinear(TIER_HEX[t])] as const))
const DIMMED_RGB = hexToLinear(DIMMED_HEX)

/** The category of one seat under a colour mode. */
export function seatCategory(
  source: SeatColorSource,
  index: number,
  mode: ColorMode,
): SeatCategory | undefined {
  return mode === 'status'
    ? statusFromCode(source.statuses[index]!)
    : tierFromCode(source.tier[index]!)
}

export function categoryHex(mode: ColorMode, category: SeatCategory): string {
  return mode === 'status' ? STATUS_HEX[category as SeatStatus] : TIER_HEX[category as SeatTier]
}

/**
 * Fills `out` (length seatCount * 3). With `isolate` set, only seats of that category keep their
 * colour; every other seat is dimmed, which is how the HUD legend filters.
 */
export function fillSeatColors(
  out: Float32Array,
  source: SeatColorSource,
  mode: ColorMode,
  isolate: SeatCategory | null = null,
): void {
  if (out.length !== source.seatCount * 3) {
    throw new RangeError('Colour buffer must hold three floats per seat.')
  }
  for (let i = 0; i < source.seatCount; i++) writeSeatColor(out, i, source, mode, isolate)
}

/** Writes one seat's base colour (no hover or selection) into `out` at index * 3. */
export function writeSeatColor(
  out: Float32Array,
  index: number,
  source: SeatColorSource,
  mode: ColorMode,
  isolate: SeatCategory | null = null,
): void {
  const table = (mode === 'status' ? STATUS_RGB : TIER_RGB) as ReadonlyMap<
    string,
    readonly [number, number, number]
  >
  const category = seatCategory(source, index, mode)
  const rgb =
    category === undefined || (isolate !== null && category !== isolate)
      ? DIMMED_RGB
      : table.get(category)!
  out[index * 3] = rgb[0]
  out[index * 3 + 1] = rgb[1]
  out[index * 3 + 2] = rgb[2]
}

export interface CategoryCount {
  readonly category: SeatCategory
  readonly count: number
}

/** Seats per category in display order (status or tier vocabulary order). Zero counts are kept. */
export function countCategories(source: SeatColorSource, mode: ColorMode): CategoryCount[] {
  const order: readonly SeatCategory[] = mode === 'status' ? SEAT_STATUSES : SEAT_TIERS
  const counts = new Map<SeatCategory, number>(order.map((c) => [c, 0]))
  for (let i = 0; i < source.seatCount; i++) {
    const category = seatCategory(source, i, mode)
    if (category !== undefined) counts.set(category, counts.get(category)! + 1)
  }
  return order.map((category) => ({ category, count: counts.get(category)! }))
}
