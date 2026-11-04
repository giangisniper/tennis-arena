import { mulberry32 } from '../shared/prng.ts'
import {
  statusCode,
  inventoryFromCode,
  isSponsorInventory,
  tierFromCode,
  type SeatStatus,
  type SeatTier,
  type SeatZone,
} from './enums.ts'
import { seatCodeAt, type SeatLayoutBody } from './layout.ts'
import type { OccupancySnapshot } from './occupancy.ts'

/**
 * DEMO DATA ONLY. Deterministic, clearly fictional occupancy for developing and reviewing the
 * product before any real data exists. Every holder is named "DemoFan-NNNNN" with a stock demo
 * avatar key; no real person, handle or account is represented, and the snapshot is flagged demo.
 */
export interface DemoOccupancyOptions {
  readonly seed?: number
  /** Whole zones that are not open yet. */
  readonly lockedZones?: readonly SeatZone[]
  /** Individual sections that are not open yet. */
  readonly lockedSectionCodes?: readonly string[]
  /** Probability that an open community seat is claimed, per tier. */
  readonly claimRate?: Partial<Record<SeatTier, number>>
  /** Probability that an open, unclaimed seat is temporarily held. */
  readonly holdRate?: number
}

export interface DemoHolder {
  readonly seatCode: string
  readonly nickname: string
  readonly avatarKey: string
  readonly isDemo: true
}

export interface DemoOccupancy {
  readonly snapshot: OccupancySnapshot
  readonly holders: readonly DemoHolder[]
}

export const DEFAULT_DEMO_SEED = 20261104

const DEFAULT_CLAIM_RATE: Readonly<Record<SeatTier, number>> = {
  courtside: 0.35,
  front_row: 0.45,
  premium: 0.3,
  standard: 0.18,
  vip_box: 0.25,
  sponsor_box: 0,
}

export function generateDemoOccupancy(
  layout: SeatLayoutBody & { readonly hash: string },
  options: DemoOccupancyOptions = {},
): DemoOccupancy {
  const random = mulberry32(options.seed ?? DEFAULT_DEMO_SEED)
  const lockedZones = new Set(options.lockedZones ?? [])
  const lockedSections = new Set(options.lockedSectionCodes ?? [])
  const claimRate = { ...DEFAULT_CLAIM_RATE, ...options.claimRate }
  const holdRate = options.holdRate ?? 0.01

  const statuses = new Uint8Array(layout.seatCount)
  const holders: DemoHolder[] = []
  const code = (status: SeatStatus) => statusCode(status)

  for (let i = 0; i < layout.seatCount; i++) {
    const inventory = inventoryFromCode(layout.inventory[i]!)!
    if (isSponsorInventory(inventory)) {
      statuses[i] = code('sponsor')
      continue
    }
    if (inventory !== 'community') {
      statuses[i] = code('withheld')
      continue
    }
    const section = layout.sections[layout.sectionIndex[i]!]!
    if (lockedZones.has(section.zone) || lockedSections.has(section.code)) {
      statuses[i] = code('locked')
      continue
    }
    // Exactly one draw per open community seat keeps the sequence stable.
    const draw = random()
    const tier = tierFromCode(layout.tier[i]!)!
    const rate = claimRate[tier]
    if (draw < rate) {
      statuses[i] = code('claimed')
      const n = holders.length + 1
      holders.push({
        seatCode: seatCodeAt(layout, i),
        nickname: `DemoFan-${String(n).padStart(5, '0')}`,
        avatarKey: `demo-avatar-${(n % 12) + 1}`,
        isDemo: true,
      })
    } else if (draw < rate + holdRate) {
      statuses[i] = code('held')
    } else {
      statuses[i] = code('available')
    }
  }

  return {
    snapshot: {
      layoutVersion: layout.layoutVersion,
      layoutHash: layout.hash,
      isDemo: true,
      statuses,
    },
    holders,
  }
}
