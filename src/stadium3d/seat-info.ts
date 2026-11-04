import {
  statusFromCode,
  type SeatInventory,
  type SeatStatus,
  type SeatTier,
  type SeatZone,
  type Stand,
} from '@/domain/seats/enums'
import type { DemoHolder } from '@/domain/seats/demo-occupancy'
import {
  indexOfSeatCode,
  seatAt,
  seatTransformAt,
  type SeatLayout,
  type SeatLayoutIndex,
} from '@/domain/seats/layout'
import { parseSeatCode } from '@/domain/seats/ids'
import { INVENTORY_LABELS, STAND_LABELS, STATUS_LABELS, TIER_LABELS, ZONE_LABELS } from './labels'

/** Everything needed to describe a seat; built once per loaded venue. */
export interface SeatDataSource {
  readonly layout: SeatLayout
  readonly layoutIndex: SeatLayoutIndex
  /** Status code per seat in layout order. */
  readonly statuses: Uint8Array
  /** Fictional holders by seat code (demo data only). */
  readonly holders: ReadonlyMap<string, DemoHolder>
  readonly isDemo: boolean
}

export interface SeatInfo {
  /** Stable identity. */
  readonly code: string
  readonly id: string
  readonly sectionCode: string
  readonly sectionName: string
  readonly zone: SeatZone
  readonly zoneLabel: string
  readonly stand: Stand
  readonly standLabel: string
  readonly row: string
  readonly seatNumber: number
  readonly tier: SeatTier
  readonly tierLabel: string
  readonly inventory: SeatInventory
  readonly inventoryLabel: string
  readonly status: SeatStatus
  readonly statusLabel: string
  /** Fictional holder, only for claimed demo seats. */
  readonly holder: { readonly nickname: string; readonly avatarKey: string } | null
  /** Seat cushion centre, metres, venue coordinates (+Y up, origin court centre). */
  readonly position: { readonly x: number; readonly y: number; readonly z: number }
  readonly isDemo: boolean
}

export function describeSeat(source: SeatDataSource, index: number): SeatInfo {
  const { layout, layoutIndex } = source
  if (!Number.isInteger(index) || index < 0 || index >= layout.seatCount) {
    throw new RangeError(`Seat index ${index} is outside this layout.`)
  }
  const seat = seatAt(layoutIndex, index)
  const section = layout.sections[layout.sectionIndex[index]!]!
  const status = statusFromCode(source.statuses[index]!)!
  const holder = source.holders.get(seat.code)
  const t = seatTransformAt(layout, index)
  return {
    code: seat.code,
    id: seat.id,
    sectionCode: section.code,
    sectionName: section.name,
    zone: section.zone,
    zoneLabel: ZONE_LABELS[section.zone],
    stand: section.stand,
    standLabel: STAND_LABELS[section.stand],
    row: seat.row,
    seatNumber: seat.seatNumber,
    tier: seat.tier,
    tierLabel: TIER_LABELS[seat.tier],
    inventory: seat.inventory,
    inventoryLabel: INVENTORY_LABELS[seat.inventory],
    status,
    statusLabel: STATUS_LABELS[status],
    holder: holder ? { nickname: holder.nickname, avatarKey: holder.avatarKey } : null,
    position: { x: t.x, y: t.y, z: t.z },
    isDemo: source.isDemo,
  }
}

/** One-line description for a hover tooltip. */
export function tooltipText(info: SeatInfo): string {
  return `${info.code} · ${info.tierLabel} · ${info.statusLabel}`
}

/**
 * Index of a seat code in the loaded layout, or -1. Tolerates case and surrounding whitespace
 * (the code itself is always upper case) so a typed code can be used directly.
 */
export function findSeatIndexByCode(source: SeatDataSource, rawCode: string): number {
  const code = rawCode.trim().toUpperCase()
  if (!parseSeatCode(code)) return -1
  return indexOfSeatCode(source.layoutIndex, code)
}
