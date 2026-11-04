import { sha256Hex } from '../shared/sha256.ts'
import type { SectionKind, SeatInventory, SeatTier, SeatZone, Stand } from './enums.ts'
import { inventoryFromCode, tierFromCode } from './enums.ts'
import {
  deriveSeatId,
  deriveSectionId,
  makeSeatCode,
  parseSeatCode,
  rowLabel,
  type SeatCode,
  type SeatId,
  type SectionId,
  type VenueId,
} from './ids.ts'
import type { Seat } from './seat.ts'
import { angleUnitsToRadians, mmToMetres, type SeatTransform } from './transform.ts'

/**
 * STATIC GEOMETRY AND LAYOUT of a venue: where every seat is.
 *
 * Columnar typed arrays ("structure of arrays") so a renderer can upload them directly. Seats are
 * stored contiguously per section, in section order, so each section is one index range. The array
 * index of a seat is a property of THIS layout version only. It is never an identifier: identity
 * is the seat code (see ids.ts), and nothing outside this module may persist an index.
 */
export const LAYOUT_FORMAT_VERSION = { major: 1, minor: 0 } as const
export const LAYOUT_GENERATOR = { name: 'court-crowd-layout', version: '1' } as const

export interface LayoutSection {
  readonly code: string
  readonly name: string
  readonly zone: SeatZone
  readonly stand: Stand
  readonly kind: SectionKind
  /** First seat index of this section (seats are contiguous). */
  readonly startIndex: number
  readonly seatCount: number
  /** Seats per row, row 0 (nearest the court) first. A row may have 0 seats. */
  readonly rowSeatCounts: readonly number[]
  /** Axis-aligned bounds of the section's seats: [minX, minY, minZ, maxX, maxY, maxZ], millimetres. */
  readonly boundsMm: readonly [number, number, number, number, number, number]
  /** Closed plan outline as flat [x, z, x, z, ...] millimetres (the last edge closes implicitly). */
  readonly outlineMm: readonly number[]
}

export interface SeatLayoutBody {
  readonly formatVersion: { readonly major: number; readonly minor: number }
  /** The venue's layout revision. Bumped whenever geometry or classification is republished. */
  readonly layoutVersion: number
  readonly venueId: VenueId
  readonly venueCode: string
  readonly venueSlug: string
  /** Hash of the seat identity set only (codes), unaffected by geometry. */
  readonly identityHash: string
  readonly seatCount: number
  readonly sections: readonly LayoutSection[]
  /** x, y, z per seat in millimetres (Int32, interleaved). */
  readonly positionsMm: Int32Array
  /** Yaw in 1/65536 turn. */
  readonly yaw: Uint16Array
  /** Terrace rake angle in 1/65536 turn, signed. */
  readonly pitch: Int16Array
  /** Row ordinal inside the section (0 = nearest the court). */
  readonly rowIndex: Uint16Array
  /** 1-based seat number inside the row, increasing clockwise seen from above. */
  readonly seatNumber: Uint16Array
  /** Tier code (index into SEAT_TIERS). */
  readonly tier: Uint8Array
  /** Inventory code (index into SEAT_INVENTORIES). */
  readonly inventory: Uint8Array
  /** Section ordinal of each seat. Derived, not serialized. */
  readonly sectionIndex: Uint16Array
}

export interface SeatLayout extends SeatLayoutBody {
  /** SHA-256 (hex) of the canonical binary file up to its HASH chunk. */
  readonly hash: string
}

/** Reference to one exact layout. Occupancy snapshots and seat records point at this. */
export interface SeatLayoutRef {
  readonly venueId: VenueId
  readonly layoutVersion: number
  readonly hash: string
}

export function layoutRef(layout: SeatLayout): SeatLayoutRef {
  return { venueId: layout.venueId, layoutVersion: layout.layoutVersion, hash: layout.hash }
}

/**
 * Hash of the identity set: venue id plus, per section (sorted by code), its row seat counts.
 * Seat codes are a pure function of this data, so the hash changes if and only if the set of seat
 * codes changes. Geometry, tiers and section order do not affect it.
 */
export function computeIdentityHash(
  venueId: string,
  sections: readonly { readonly code: string; readonly rowSeatCounts: readonly number[] }[],
): string {
  const ordered = [...sections].sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0))
  let text = `court-crowd/seat-identity/v1\n${venueId}\n`
  for (const section of ordered) text += `${section.code}:${section.rowSeatCounts.join(',')}\n`
  return sha256Hex(text)
}

/** Derives the per-seat section ordinal from the section table. */
export function deriveSectionIndex(
  sections: readonly LayoutSection[],
  seatCount: number,
): Uint16Array {
  const out = new Uint16Array(seatCount)
  sections.forEach((section, ordinal) => {
    out.fill(ordinal, section.startIndex, section.startIndex + section.seatCount)
  })
  return out
}

export function seatTransformAt(layout: SeatLayoutBody, index: number): SeatTransform {
  const p = layout.positionsMm
  const yawUnits = layout.yaw[index]!
  const pitchUnits = layout.pitch[index]!
  return {
    x: mmToMetres(p[index * 3]!),
    y: mmToMetres(p[index * 3 + 1]!),
    z: mmToMetres(p[index * 3 + 2]!),
    yaw: angleUnitsToRadians(yawUnits),
    pitch: angleUnitsToRadians(pitchUnits),
  }
}

export function seatCodeAt(layout: SeatLayoutBody, index: number): SeatCode {
  const section = layout.sections[layout.sectionIndex[index]!]!
  return makeSeatCode(
    layout.venueCode,
    section.code,
    layout.rowIndex[index]!,
    layout.seatNumber[index]!,
  )
}

export function seatTierAt(layout: SeatLayoutBody, index: number): SeatTier {
  return tierFromCode(layout.tier[index]!)!
}

export function seatInventoryAt(layout: SeatLayoutBody, index: number): SeatInventory {
  return inventoryFromCode(layout.inventory[index]!)!
}

/**
 * Lookup structures built once per layout: code -> index and per-section ids. The index it returns
 * is only valid for the layout it was built from.
 */
export interface SeatLayoutIndex {
  readonly layout: SeatLayoutBody
  readonly sectionOrdinalByCode: ReadonlyMap<string, number>
  readonly sectionIds: readonly SectionId[]
  /** Per section: prefix sums of rowSeatCounts (length rows + 1). */
  readonly rowStarts: readonly Uint32Array[]
}

export function createSeatLayoutIndex(layout: SeatLayoutBody): SeatLayoutIndex {
  const sectionOrdinalByCode = new Map<string, number>()
  const rowStarts: Uint32Array[] = []
  const sectionIds: SectionId[] = []
  layout.sections.forEach((section, ordinal) => {
    sectionOrdinalByCode.set(section.code, ordinal)
    sectionIds.push(deriveSectionId(layout.venueId, section.code))
    const starts = new Uint32Array(section.rowSeatCounts.length + 1)
    section.rowSeatCounts.forEach((count, row) => {
      starts[row + 1] = starts[row]! + count
    })
    rowStarts.push(starts)
  })
  return { layout, sectionOrdinalByCode, sectionIds, rowStarts }
}

/** Index of a seat code in this layout, or -1 if the code does not exist. */
export function indexOfSeatCode(index: SeatLayoutIndex, code: string): number {
  const parsed = parseSeatCode(code)
  if (!parsed || parsed.venueCode !== index.layout.venueCode) return -1
  const ordinal = index.sectionOrdinalByCode.get(parsed.sectionCode)
  if (ordinal === undefined) return -1
  const section = index.layout.sections[ordinal]!
  const starts = index.rowStarts[ordinal]!
  if (parsed.rowIndex >= section.rowSeatCounts.length) return -1
  const rowCount = section.rowSeatCounts[parsed.rowIndex]!
  if (parsed.seatNumber > rowCount) return -1
  return section.startIndex + starts[parsed.rowIndex]! + parsed.seatNumber - 1
}

/** Materializes the logical Seat record at an index (identity and classification, no geometry). */
export function seatAt(index: SeatLayoutIndex, seatIndex: number): Seat {
  const layout = index.layout
  const ordinal = layout.sectionIndex[seatIndex]!
  const section = layout.sections[ordinal]!
  const code = seatCodeAt(layout, seatIndex)
  return {
    id: deriveSeatId(layout.venueId, code) as SeatId,
    code,
    venueId: layout.venueId,
    sectionId: index.sectionIds[ordinal]!,
    sectionCode: section.code,
    tier: seatTierAt(layout, seatIndex),
    row: rowLabel(layout.rowIndex[seatIndex]!),
    seatNumber: layout.seatNumber[seatIndex]!,
    inventory: seatInventoryAt(layout, seatIndex),
    layoutVersion: layout.layoutVersion,
  }
}

export interface LayoutBounds {
  readonly minX: number
  readonly maxX: number
  readonly minY: number
  readonly maxY: number
  readonly minZ: number
  readonly maxZ: number
}

/** Seat-centre bounds in metres. */
export function layoutBounds(layout: SeatLayoutBody): LayoutBounds {
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  const p = layout.positionsMm
  for (let i = 0; i < layout.seatCount; i++) {
    const x = p[i * 3]!
    const y = p[i * 3 + 1]!
    const z = p[i * 3 + 2]!
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
    if (z < minZ) minZ = z
    if (z > maxZ) maxZ = z
  }
  return {
    minX: mmToMetres(minX),
    maxX: mmToMetres(maxX),
    minY: mmToMetres(minY),
    maxY: mmToMetres(maxY),
    minZ: mmToMetres(minZ),
    maxZ: mmToMetres(maxZ),
  }
}
