import { toHex } from '../shared/sha256.ts'
import {
  SEAT_STATUSES,
  inventoryFromCode,
  isSponsorInventory,
  statusFromCode,
  tierFromCode,
  type SeatStatus,
  type SeatTier,
} from './enums.ts'
import type { SeatLayoutBody, SeatLayoutRef } from './layout.ts'

/**
 * DYNAMIC OCCUPANCY: what state each seat is in right now.
 *
 * One status byte per seat, in layout index order, bound to ONE exact layout by its hash. It
 * carries no coordinates, no identity and no owner details; it can be regenerated or replaced at
 * any time without touching the layout, and it is rejected if applied to a different layout.
 *
 * Binary format "CCOS" v1 (little endian), 52-byte header then one status byte per seat:
 *   0 char[4] "CCOS" | 4 u16 major | 6 u16 minor | 8 u32 layout version | 12 u32 seat count
 *   16 u32 flags (bit 0 = DEMO DATA) | 20 u8[32] layout hash | 52.. status bytes
 */
export interface OccupancySnapshot {
  readonly layoutVersion: number
  readonly layoutHash: string
  /** True for fictional demo data. A demo snapshot must never be shown as real. */
  readonly isDemo: boolean
  /** Status code per seat (index into SEAT_STATUSES), layout index order. */
  readonly statuses: Uint8Array
}

export const OCCUPANCY_MAGIC = 'CCOS'
export const OCCUPANCY_FORMAT = { major: 1, minor: 0 } as const
const OCC_HEADER = 52
const FLAG_DEMO = 1

export type OccupancyErrorCode =
  | 'truncated'
  | 'bad_magic'
  | 'unsupported_major'
  | 'bad_length'
  | 'bad_status'
  | 'layout_mismatch'
  | 'inconsistent'

export class OccupancyError extends Error {
  readonly code: OccupancyErrorCode

  constructor(code: OccupancyErrorCode, message: string) {
    super(message)
    this.name = 'OccupancyError'
    this.code = code
  }
}

export function encodeOccupancy(snapshot: OccupancySnapshot): Uint8Array {
  if (!/^[0-9a-f]{64}$/.test(snapshot.layoutHash)) {
    throw new OccupancyError('layout_mismatch', 'layoutHash must be a 64-character hex SHA-256.')
  }
  const out = new Uint8Array(OCC_HEADER + snapshot.statuses.length)
  const view = new DataView(out.buffer)
  out.set(
    Uint8Array.from(OCCUPANCY_MAGIC, (c) => c.charCodeAt(0)),
    0,
  )
  view.setUint16(4, OCCUPANCY_FORMAT.major, true)
  view.setUint16(6, OCCUPANCY_FORMAT.minor, true)
  view.setUint32(8, snapshot.layoutVersion, true)
  view.setUint32(12, snapshot.statuses.length, true)
  view.setUint32(16, snapshot.isDemo ? FLAG_DEMO : 0, true)
  for (let i = 0; i < 32; i++)
    out[20 + i] = Number.parseInt(snapshot.layoutHash.slice(i * 2, i * 2 + 2), 16)
  out.set(snapshot.statuses, OCC_HEADER)
  return out
}

export function decodeOccupancy(bytes: Uint8Array): OccupancySnapshot {
  if (bytes.length < OCC_HEADER) throw new OccupancyError('truncated', 'Smaller than the header.')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const magic = String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!)
  if (magic !== OCCUPANCY_MAGIC) throw new OccupancyError('bad_magic', 'Not an occupancy snapshot.')
  if (view.getUint16(4, true) !== OCCUPANCY_FORMAT.major) {
    throw new OccupancyError('unsupported_major', 'Unsupported occupancy format major version.')
  }
  const seatCount = view.getUint32(12, true)
  if (bytes.length !== OCC_HEADER + seatCount)
    throw new OccupancyError('bad_length', 'Length does not match seat count.')
  const statuses = bytes.slice(OCC_HEADER)
  for (const code of statuses) {
    if (code >= SEAT_STATUSES.length)
      throw new OccupancyError('bad_status', `Unknown status code ${code}.`)
  }
  return {
    layoutVersion: view.getUint32(8, true),
    layoutHash: toHex(bytes.subarray(20, 52)),
    isDemo: (view.getUint32(16, true) & FLAG_DEMO) !== 0,
    statuses,
  }
}

/** Throws unless the snapshot was produced for exactly this layout. */
export function assertSnapshotMatchesLayout(
  snapshot: OccupancySnapshot,
  layout: SeatLayoutRef & { readonly seatCount: number },
): void {
  if (snapshot.layoutHash !== layout.hash || snapshot.layoutVersion !== layout.layoutVersion) {
    throw new OccupancyError(
      'layout_mismatch',
      `Snapshot is for layout v${snapshot.layoutVersion} (${snapshot.layoutHash.slice(0, 12)}), not v${layout.layoutVersion} (${layout.hash.slice(0, 12)}).`,
    )
  }
  if (snapshot.statuses.length !== layout.seatCount) {
    throw new OccupancyError(
      'layout_mismatch',
      'Snapshot length differs from the layout seat count.',
    )
  }
}

/**
 * Consistency of statuses with the static inventory:
 *  - sponsor inventory seats can only be 'sponsor' (never claimed by ordinary fans);
 *  - house and withheld inventory seats can only be 'withheld';
 *  - community seats can be locked, available, held or claimed, never 'sponsor' or 'withheld'.
 * Returns every violation (empty = consistent).
 */
export function validateOccupancy(layout: SeatLayoutBody, snapshot: OccupancySnapshot): string[] {
  const issues: string[] = []
  for (let i = 0; i < layout.seatCount; i++) {
    const status = statusFromCode(snapshot.statuses[i]!)
    const inventory = inventoryFromCode(layout.inventory[i]!)
    if (status === undefined || inventory === undefined) {
      issues.push(`seat ${i}: unknown status or inventory`)
      continue
    }
    const sponsor = isSponsorInventory(inventory)
    const closed = inventory === 'house' || inventory === 'withheld'
    if (sponsor && status !== 'sponsor')
      issues.push(`seat ${i}: ${inventory} seat has status ${status}`)
    else if (closed && status !== 'withheld')
      issues.push(`seat ${i}: ${inventory} seat has status ${status}`)
    else if (inventory === 'community' && (status === 'sponsor' || status === 'withheld')) {
      issues.push(`seat ${i}: community seat has status ${status}`)
    }
    if (issues.length >= 20) break
  }
  return issues
}

export interface OccupancySummary {
  readonly byStatus: Readonly<Record<SeatStatus, number>>
  readonly byTierAndStatus: Readonly<Record<SeatTier, Readonly<Record<SeatStatus, number>>>>
}

export function summarizeOccupancy(
  layout: SeatLayoutBody,
  snapshot: OccupancySnapshot,
): OccupancySummary {
  const zeroStatus = () =>
    Object.fromEntries(SEAT_STATUSES.map((s) => [s, 0])) as Record<SeatStatus, number>
  const byStatus = zeroStatus()
  const byTier = new Map<SeatTier, Record<SeatStatus, number>>()
  for (let i = 0; i < layout.seatCount; i++) {
    const status = statusFromCode(snapshot.statuses[i]!)!
    const tier = tierFromCode(layout.tier[i]!)!
    byStatus[status]++
    let row = byTier.get(tier)
    if (!row) {
      row = zeroStatus()
      byTier.set(tier, row)
    }
    row[status]++
  }
  return {
    byStatus,
    byTierAndStatus: Object.fromEntries(byTier) as OccupancySummary['byTierAndStatus'],
  }
}
